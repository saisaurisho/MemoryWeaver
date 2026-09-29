import os
import sys
import tempfile
import requests
import traceback

PIPELINES_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(PIPELINES_DIR)
for d in [AI_DIR, os.path.join(AI_DIR, "core"), os.path.join(AI_DIR, "extractors"), os.path.join(AI_DIR, "pipelines"), os.path.join(AI_DIR, "models")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

try:
    from pipelines.video_pipeline import extract_frames, deduplicate_candidate_frames, _process_frame, aggregate_video_metadata
    from core.mongo_client import save_image_metadata
except ImportError:
    from video_pipeline import extract_frames, deduplicate_candidate_frames, _process_frame, aggregate_video_metadata
    from mongo_client import save_image_metadata


def _download_cloudinary_frames(video_url, frames_dir, sample_interval=0.5, max_duration=60.0):
    """
    Attempts to download keyframe images directly from Cloudinary using URL transformations
    so we don't need to download the full video binary.
    """
    if "res.cloudinary.com" not in video_url and "/upload/" not in video_url:
        return None, None

    os.makedirs(frames_dir, exist_ok=True)
    sampled_frames = []
    
    # Generate timestamp sequence at 0.5s intervals (0.0, 0.5, 1.0, 1.5, ...)
    timestamps = [round(t * 0.5, 2) for t in range(int(max_duration * 2))]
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
                    "timestamp_seconds": ts
                })
                saved += 1
            else:
                if idx > 2:
                    break
        except Exception as err:
            print(f"  [Cloudinary Smart Extract] Error fetching frame at {ts}s: {err}")
            break

    if sampled_frames:
        video_info = {
            "fps": 30.0,
            "total_frames": len(sampled_frames) * 30,
            "resolution": "Cloudinary Stream",
            "duration_seconds": timestamps[-1] if timestamps else 0.0,
        }
        print(f"  [Cloudinary Smart Extract] Direct-fetched {len(sampled_frames)} frame images without downloading full video.")
        return sampled_frames, video_info

    return None, None


def process_video_from_url(video_item, memory_id, user_id):
    """
    Processes video memory item:
    1. Direct-fetches frame images via Cloudinary transformations if available.
    2. Fallbacks to downloading video stream to temp file.
    3. Runs candidate pre-deduplication to pick keyframes.
    4. Executes vision extractors on keyframes.
    5. Aggregates and persists metadata to Mongo.
    """
    video_id = video_item["id"]
    video_url = video_item["url"]
    
    print(f"\n[video_tasks] Processing video {video_id} from {video_url}")
    
    with tempfile.TemporaryDirectory(prefix="mw_video_") as temp_dir:
        temp_video_path = os.path.join(temp_dir, f"{video_id}.mp4")
        frames_dir = os.path.join(temp_dir, "frames")
        
        sampled_frames = None
        video_info = None

        try:
            sampled_frames, video_info = _download_cloudinary_frames(video_url, frames_dir, sample_interval=0.5)
        except Exception as e:
            print(f"[video_tasks] Cloudinary frame extraction fallback: {e}")

        if not sampled_frames:
            print(f"[video_tasks] Downloading video stream for {video_id}...")
            with requests.get(video_url, stream=True, timeout=90) as r:
                r.raise_for_status()
                with open(temp_video_path, "wb") as f:
                    for chunk in r.iter_content(chunk_size=65536):
                        f.write(chunk)

            sampled_frames, video_info = extract_frames(temp_video_path, frames_dir, sample_interval_seconds=0.5)

        if not sampled_frames:
            print(f"[video_tasks] No frames could be sampled for {video_id}")
            return None

        keyframes = deduplicate_candidate_frames(sampled_frames)

        frame_analyses = []
        for kf in keyframes:
            print(f"  [video_tasks] Analyzing keyframe #{kf['frame_number']} (t={kf['timestamp_seconds']}s)...")
            frame_analyses.append(_process_frame(kf, video_id))
            
        document, representative_frame, scene_averaged_embedding = aggregate_video_metadata(
            temp_video_path,
            frame_analyses,
            video_info,
            uploaded_by=user_id,
            source=video_item.get("source", "Video Upload")
        )
        
        metadata_payload = {
            "caption": {"caption": document.get("caption", "")},
            "objects": {"objects": document.get("objects", []), "count": len(document.get("objects", []))},
            "faces": {"faces": document.get("faces", []), "face_count": document.get("face_count", 0)},
            "trackedPersons": document.get("tracked_persons", []),
            "spatialMovements": document.get("spatial_movements", []),
            "spatialRelationships": document.get("spatial_relationships", []),
            "emotions": {"emotions": document.get("emotions", [])},
            "ocr": {"text": [{"text": t, "confidence": 1.0} for t in document.get("ocr_text", [])], "text_count": len(document.get("ocr_text", []))},
            "aesthetic": {"score": document.get("aesthetic_score")},
            "clip": scene_averaged_embedding or (representative_frame.get("embedding") if representative_frame else None),
            "videoInfo": video_info,
            "sampledFrameCount": len(frame_analyses),
            "frames": document.get("frames", []),
        }
        
        save_image_metadata(user_id, memory_id, video_id, video_url, metadata_payload)
        print(f"[video_tasks] Video metadata successfully persisted for {video_id}")
        return metadata_payload
