"""
Celery task for video metadata processing using the new video_metadata_pipeline.

Triggered when a video media item is uploaded to a Memory.
Processes the video through the full AI metadata pipeline and persists results to:
  - VideoFrames + FrameMetadata MongoDB collections (direct PyMongo)
  - Legacy MediaMetadata collection (backward compat)
  - Milvus (per-frame CLIP embeddings + scene-averaged embedding)
  - Neo4j Knowledge Graph (sync_memory_graph_task dispatch)
"""

import os
import sys
import tempfile
import traceback

import requests

_HERE = os.path.dirname(os.path.abspath(__file__))
_AI_DIR = os.path.dirname(_HERE)
for _p in [_HERE, _AI_DIR, os.path.join(_AI_DIR, "core"), os.path.join(_AI_DIR, "pipelines")]:
    if os.path.isdir(_p) and _p not in sys.path:
        sys.path.insert(0, _p)

from celery_app import celery_app
from core.mongo_client import save_image_metadata, update_memory_status


def _download_cloudinary_frames(video_url, frames_dir, sample_interval=0.5, max_duration=60.0):
    """
    Attempts to fetch keyframe images directly from Cloudinary URL transformations.
    Returns (sampled_frames, video_info) or (None, None) if not a Cloudinary URL.
    """
    if "res.cloudinary.com" not in video_url and "/upload/" not in video_url:
        return None, None

    os.makedirs(frames_dir, exist_ok=True)
    sampled_frames = []
    timestamps = [round(t * sample_interval, 2) for t in range(int(max_duration / sample_interval))]
    saved = 0

    for idx, ts in enumerate(timestamps):
        if "/video/upload/" in video_url:
            frame_url = video_url.replace("/video/upload/", f"/video/upload/so_{ts},f_jpg,q_auto/")
        elif "/upload/" in video_url:
            frame_url = video_url.replace("/upload/", f"/upload/so_{ts},f_jpg,q_auto/")
        else:
            break

        if frame_url.lower().endswith(".mp4"):
            frame_url = frame_url[:-4] + ".jpg"

        frame_path = os.path.join(frames_dir, f"frame_{saved}.jpg")
        try:
            res = requests.get(frame_url, timeout=15)
            if res.status_code == 200 and len(res.content) > 1000:
                with open(frame_path, "wb") as f:
                    f.write(res.content)
                sampled_frames.append({
                    "frame_path": frame_path,
                    "frame_number": int(ts * 30),
                    "timestamp_seconds": ts,
                })
                saved += 1
            else:
                if idx > 2:
                    break
        except Exception as err:
            print(f"  [Cloudinary] Error at {ts}s: {err}")
            break

    if sampled_frames:
        video_info = {
            "fps": 30.0,
            "total_frames": len(sampled_frames) * 30,
            "resolution": "Cloudinary Stream",
            "duration_seconds": timestamps[-1] if timestamps else 0.0,
        }
        print(f"  [Cloudinary] Direct-fetched {len(sampled_frames)} frame images.")
        return sampled_frames, video_info

    return None, None


@celery_app.task(name="tasks.video_metadata_tasks.process_video_metadata", bind=True)
def process_video_metadata(self, video_item, memory_id, user_id, mem_space_id=None, album_title=""):
    """
    Celery task: process a video media item from a Memory upload.

    Parameters
    ----------
    video_item : dict
        Must contain at minimum: { "id": str, "url": str }
        Optional: { "source": str }
    memory_id  : str   — Memory._id (= album_id for VideoFrames linkage)
    user_id    : str   — User._id
    mem_space_id : str — MemSpace._id
    album_title  : str — Memory title for display
    """
    video_id = video_item["id"]
    video_url = video_item["url"]

    print(f"[VideoMetadata Task] Starting processing for video {video_id} (memory={memory_id})")
    self.update_state(state="PROGRESS", meta={"stage": "downloading_frames", "progress": 10})

    try:
        from pipelines.video_metadata_pipeline import (
            extract_frames,
            deduplicate_candidate_frames,
            _process_frame,
            track_video_faces,
            compute_spatial_relationships,
            generate_inter_frame_scenario,
            process_video,
            compute_media_id,
            _aggregate_objects,
            _pick_representative_frame,
            upsert_milvus_safe,
        )
    except ImportError:
        from video_metadata_pipeline import (
            extract_frames,
            deduplicate_candidate_frames,
            _process_frame,
            track_video_faces,
            compute_spatial_relationships,
            generate_inter_frame_scenario,
            process_video,
            compute_media_id,
            _aggregate_objects,
            _pick_representative_frame,
            upsert_milvus_safe,
        )

    try:
        with tempfile.TemporaryDirectory(prefix="mw_video_") as temp_dir:
            temp_video_path = os.path.join(temp_dir, f"{video_id}.mp4")
            frames_dir = os.path.join(temp_dir, "frames")

            sampled_frames = None
            video_info = None

            # ── Try Cloudinary smart frame extraction first ───────────────────
            try:
                sampled_frames, video_info = _download_cloudinary_frames(video_url, frames_dir)
            except Exception as e:
                print(f"[VideoMetadata Task] Cloudinary extract fallback: {e}")

            # ── Fall back to downloading the full video stream ────────────────
            if not sampled_frames:
                print(f"[VideoMetadata Task] Downloading video stream for {video_id}...")
                self.update_state(state="PROGRESS", meta={"stage": "downloading_video", "progress": 20})
                try:
                    with requests.get(video_url, stream=True, timeout=120) as r:
                        r.raise_for_status()
                        with open(temp_video_path, "wb") as f:
                            for chunk in r.iter_content(chunk_size=65536):
                                f.write(chunk)
                    sampled_frames, video_info = extract_frames(temp_video_path, frames_dir, sample_interval_seconds=0.5)
                except Exception as download_err:
                    print(f"[VideoMetadata Task] Download failed for {video_id}: {download_err}")
                    traceback.print_exc()
                    update_memory_status(memory_id, "error", error_message=str(download_err))
                    return {"status": "failed", "video_id": video_id, "error": str(download_err)}

            if not sampled_frames:
                print(f"[VideoMetadata Task] No frames sampled for {video_id}. Skipping.")
                return {"status": "skipped", "video_id": video_id, "reason": "no_frames"}

            self.update_state(state="PROGRESS", meta={"stage": "deduplicating_keyframes", "progress": 30})
            keyframes = deduplicate_candidate_frames(sampled_frames)

            # ── Per-frame extraction ──────────────────────────────────────────
            self.update_state(state="PROGRESS", meta={"stage": "extracting_frame_metadata", "progress": 40})
            media_id, _ = compute_media_id(video_url)
            frame_analyses = []
            for kf in keyframes:
                print(f"  [VideoMetadata Task] Frame #{kf['frame_number']} (t={kf['timestamp_seconds']}s)...")
                frame_analyses.append(_process_frame(kf, media_id))

            # ── Face tracking ─────────────────────────────────────────────────
            raw_faces = [face for frame in frame_analyses for face in frame["faces"]]
            tracked_faces, tracked_persons = track_video_faces(raw_faces)
            movements, relationships = compute_spatial_relationships(frame_analyses, tracked_faces)

            tracked_by_gid = {f["global_face_id"]: f for f in tracked_faces if "global_face_id" in f}
            for frame in frame_analyses:
                for face in frame["faces"]:
                    gid = face.get("global_face_id")
                    if gid and gid in tracked_by_gid:
                        face["local_person_id"] = tracked_by_gid[gid].get("local_person_id", "Person_Unknown")
                        face["person_label"] = tracked_by_gid[gid].get("person_label", "Person_Unknown")

            # ── Inter-frame scenario generation ───────────────────────────────
            self.update_state(state="PROGRESS", meta={"stage": "generating_scenarios", "progress": 60})
            for i, frame in enumerate(frame_analyses):
                prev = frame_analyses[i - 1] if i > 0 else None
                frame["inter_frame_scenario"] = generate_inter_frame_scenario(prev, frame)

            # ── Audio ─────────────────────────────────────────────────────────
            self.update_state(state="PROGRESS", meta={"stage": "processing_audio", "progress": 70})
            audio_data = {}
            video_file = temp_video_path if os.path.exists(temp_video_path) else None
            if video_file:
                try:
                    from extractors.audio import process_audio_file
                    audio_data = process_audio_file(video_file)
                except Exception as audio_err:
                    print(f"[VideoMetadata Task] Audio processing failed: {audio_err}")

            # ── Persist to VideoFrames + FrameMetadata + Milvus + legacy Mongo ───
            self.update_state(state="PROGRESS", meta={"stage": "persisting_metadata", "progress": 85})

            video_source = video_item.get("source", "Video Upload")

            doc = process_video(
                video_path=temp_video_path if os.path.exists(temp_video_path) else "",
                uploaded_by=user_id,
                source=video_source,
                sample_interval_seconds=0.5,
                frames_output_dir=frames_dir,
                keep_frames=False,
                album_id=memory_id,
                album_title=album_title,
                mem_space_id=mem_space_id,
                video_id=video_id,
                video_url=video_url,
            )

            if doc is None:
                return {"status": "failed", "video_id": video_id, "reason": "pipeline_returned_none"}

            # ── Also save via legacy image-metadata API for downstream RAG ────
            representative_frame = _pick_representative_frame(frame_analyses)
            import numpy as np
            valid_emb = [f["embedding"] for f in frame_analyses if f.get("embedding") is not None]
            scene_avg_emb = None
            if valid_emb:
                avg = np.mean(valid_emb, axis=0)
                norm = np.linalg.norm(avg)
                scene_avg_emb = (avg / norm if norm > 0 else avg).tolist()
            elif representative_frame:
                scene_avg_emb = representative_frame.get("embedding")

            metadata_payload = {
                "caption": {"caption": doc.get("caption", "")},
                "objects": {"objects": doc.get("objects", []), "count": len(doc.get("objects", []))},
                "faces": {"faces": doc.get("faces", []), "face_count": doc.get("face_count", 0)},
                "trackedPersons": doc.get("tracked_persons", []),
                "spatialMovements": doc.get("spatial_movements", []),
                "spatialRelationships": doc.get("spatial_relationships", []),
                "emotions": {"emotions": doc.get("emotions", [])},
                "ocr": {
                    "text": [{"text": t, "confidence": 1.0} for t in doc.get("ocr_text", [])],
                    "text_count": len(doc.get("ocr_text", [])),
                },
                "aesthetic": {"score": doc.get("aesthetic_score")},
                "clip": scene_avg_emb,
                "videoInfo": video_info,
                "sampledFrameCount": len(frame_analyses),
                "frames": doc.get("frames", []),
                "audioTranscript": audio_data.get("transcript", ""),
                "mediaType": "Video",
            }

            save_image_metadata(user_id, memory_id, video_id, video_url, metadata_payload,
                                mem_space_id=mem_space_id)

            self.update_state(state="PROGRESS", meta={"stage": "completed", "progress": 100})

            # ── Knowledge Graph Sync (Neo4j & Event Detection) ───────────────
            try:
                from tasks.graph_tasks import sync_memory_graph_task
                sync_memory_graph_task.delay(memory_id, user_id, mem_space_id)
                print(f"[VideoMetadata Task] Enqueued Knowledge Graph sync for memory {memory_id}")
            except Exception as graph_err:
                print(f"[VideoMetadata Task] Warning: Failed to enqueue Knowledge Graph sync ({graph_err})")

            print(f"[VideoMetadata Task] Completed for video {video_id}. Frames processed: {len(frame_analyses)}")
            return {
                "status": "completed",
                "video_id": video_id,
                "memory_id": memory_id,
                "frame_count": len(frame_analyses),
                "caption": doc.get("caption", ""),
                "duration_seconds": video_info.get("duration_seconds"),
            }

    except Exception as err:
        print(f"[VideoMetadata Task] Unhandled error for {video_id}: {err}")
        traceback.print_exc()
        try:
            update_memory_status(memory_id, "error", error_message=str(err))
        except Exception:
            pass
        return {"status": "failed", "video_id": video_id, "error": str(err)}
