"""
Video metadata pipeline for MemoryWeaver.

Builds on metadata_pipeline.py: samples frames from a video (same idea
as the old vdo_to_frames.py, now a function instead of a hardcoded
script), runs the same extractor set on each sampled frame, and folds
the results into ONE video-level MongoDB document - while still keeping
enough frame-level detail (each face/object tagged with its frame number
and timestamp) for the later face-clustering and event-clustering steps
to work with.

Design choice: frames are embedded as an array inside the video's own
document rather than becoming one Mongo document each. Your Person/Place
schemas are built around "one memory per video", and a doc-per-frame
approach would explode a single video into dozens of Mongo records for
no benefit. Each frame's CLIP embedding is still stored individually in
Milvus (so frame-level semantic search works), plus the video's single
"representative" embedding (from its best frame) is stored under the
video's own media_id, so a video also behaves like one searchable item.

Usage:
    python video_pipeline.py --input uploads/video1.mp4
    python video_pipeline.py --input uploads/ --frame-interval 60
"""

import argparse
import hashlib
import os
import struct
import sys
import traceback
from datetime import datetime, timezone

# Ensure parent and sibling packages are on sys.path
PIPELINES_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(PIPELINES_DIR)
for d in [AI_DIR, os.path.join(AI_DIR, "core"), os.path.join(AI_DIR, "extractors"), os.path.join(AI_DIR, "pipelines"), os.path.join(AI_DIR, "models"), os.path.join(AI_DIR, "standalone")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

import cv2

def compute_media_id(file_path):
    hasher = hashlib.sha256()
    with open(file_path, "rb") as f:
        for chunk in iter(lambda: f.read(8192), b""):
            hasher.update(chunk)
    digest = hasher.digest()
    media_id = digest.hex()
    milvus_id = struct.unpack(">q", digest[:8])[0] & 0x7FFFFFFFFFFFFFFF
    return media_id, milvus_id

def _run_module(name, fn, *args):
    try:
        return fn(*args), "ok"
    except Exception as e:
        print(f"[{name}] failed: {e}")
        return {}, f"error: {e}"

try:
    from extractors.embed import generate_embedding
    from extractors.yolo import detect_objects
    from extractors.facedemo import detect_faces
    from extractors.deepFace import detect_emotions
    from extractors.ocr import extract_text
    from extractors.aesthetic import calculate_aesthetic_score
    from extractors.caption import generate_caption
except ImportError:
    from embed import generate_embedding
    from yolo import detect_objects
    from facedemo import detect_faces
    from deepFace import detect_emotions
    from ocr import extract_text
    from aesthetic import calculate_aesthetic_score
    from caption import generate_caption


SUPPORTED_VIDEO_EXTENSIONS = (".mp4", ".mov", ".avi", ".mkv")
DEFAULT_FRAME_INTERVAL = 60  # matches the original vdo_to_frames.py


# =====================================================
# STEP A: frame sampling (refactored from vdo_to_frames.py)
# =====================================================

def extract_frames(video_path, output_dir, frame_interval=DEFAULT_FRAME_INTERVAL):
    """
    Sample every `frame_interval`-th frame from a video and save it to
    disk. Returns the sampled frame paths plus basic video technical info.
    """

    os.makedirs(output_dir, exist_ok=True)

    video = cv2.VideoCapture(video_path)

    if not video.isOpened():
        raise IOError(f"Could not open video: {video_path}")

    fps = video.get(cv2.CAP_PROP_FPS) or 0
    total_frames = int(video.get(cv2.CAP_PROP_FRAME_COUNT))
    width = int(video.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(video.get(cv2.CAP_PROP_FRAME_HEIGHT))
    duration_seconds = (total_frames / fps) if fps else None

    frame_no = 0
    saved = 0
    sampled_frames = []

    while True:
        ret, frame = video.read()

        if not ret:
            break

        if frame_no % frame_interval == 0:
            filename = os.path.join(output_dir, f"frame_{saved}.jpg")
            cv2.imwrite(filename, frame)

            timestamp_seconds = (frame_no / fps) if fps else None

            sampled_frames.append({
                "frame_path": filename,
                "frame_number": frame_no,
                "timestamp_seconds": round(timestamp_seconds, 2) if timestamp_seconds is not None else None,
            })

            saved += 1

        frame_no += 1

    video.release()

    video_info = {
        "fps": fps,
        "total_frames": total_frames,
        "resolution": f"{width} x {height}",
        "duration_seconds": round(duration_seconds, 2) if duration_seconds is not None else None,
    }

    print(f"  Sampled {saved} frame(s) from {total_frames} total frames (every {frame_interval}).")

    return sampled_frames, video_info


# =====================================================
# STEP B: run the extractor set on one sampled frame
# =====================================================

def _process_frame(frame_info, media_id):

    frame_path = frame_info["frame_path"]

    embedding_result, emb_status = _run_module("CLIP", generate_embedding, frame_path)
    caption_result, cap_status = _run_module("Caption", generate_caption, frame_path)
    objects_result, obj_status = _run_module("YOLO", detect_objects, frame_path)
    faces_result, face_status = _run_module("InsightFace", detect_faces, frame_path)
    emotions_result, emo_status = _run_module("DeepFace", detect_emotions, frame_path)
    ocr_result, ocr_status = _run_module("OCR", extract_text, frame_path)
    aesthetic_result, aes_status = _run_module("Aesthetic", calculate_aesthetic_score, frame_path)

    faces_list = []
    if face_status == "ok":
        for face in faces_result.get("faces", []):
            face_copy = dict(face)
            face_copy["person_id"] = None
            face_copy["frame_number"] = frame_info["frame_number"]
            face_copy["timestamp_seconds"] = frame_info["timestamp_seconds"]
            # Stable id so face_clustering.py can update this exact face later.
            face_copy["global_face_id"] = f"{media_id}_frame{frame_info['frame_number']}_face_{face['face_id']}"
            faces_list.append(face_copy)

    objects_list = []
    if obj_status == "ok":
        for obj in objects_result.get("objects", []):
            obj_copy = dict(obj)
            obj_copy["frame_number"] = frame_info["frame_number"]
            objects_list.append(obj_copy)

    emotions_list = []
    if emo_status == "ok":
        for emo in emotions_result.get("emotions", []):
            emo_copy = dict(emo)
            emo_copy["frame_number"] = frame_info["frame_number"]
            emotions_list.append(emo_copy)

    return {
        "frame_number": frame_info["frame_number"],
        "timestamp_seconds": frame_info["timestamp_seconds"],
        "caption": caption_result.get("caption", "") if cap_status == "ok" else "",
        "objects": objects_list,
        "faces": faces_list,
        "emotions": emotions_list,
        "ocr_text": [t["text"] for t in ocr_result.get("text", [])] if ocr_status == "ok" else [],
        "aesthetic_score": aesthetic_result.get("score") if aes_status == "ok" else None,
        "embedding": embedding_result.get("embedding") if emb_status == "ok" else None,
        "processing_status": {
            "embedding": emb_status, "caption": cap_status, "objects": obj_status,
            "faces": face_status, "emotions": emo_status, "ocr": ocr_status, "aesthetic": aes_status,
        },
    }


# =====================================================
# STEP C: aggregate frame-level results to one video document
# =====================================================

def _aggregate_objects(frame_analyses):
    """Dedupe by object name, keep max confidence, count frames it appeared in."""

    by_name = {}

    for frame in frame_analyses:
        for obj in frame["objects"]:
            name = obj["name"]
            entry = by_name.setdefault(name, {"name": name, "confidence": 0.0, "frame_count": 0})
            entry["confidence"] = max(entry["confidence"], obj["confidence"])
            entry["frame_count"] += 1

    return sorted(by_name.values(), key=lambda o: o["confidence"], reverse=True)


def _pick_representative_frame(frame_analyses):
    """Highest aesthetic score wins; falls back to the first frame with a caption."""

    scored = [f for f in frame_analyses if f["aesthetic_score"] is not None]

    if scored:
        return max(scored, key=lambda f: f["aesthetic_score"])

    captioned = [f for f in frame_analyses if f["caption"]]

    return captioned[0] if captioned else (frame_analyses[0] if frame_analyses else None)


def aggregate_video_metadata(video_path, frame_analyses, video_info, uploaded_by, source):

    all_faces = [face for frame in frame_analyses for face in frame["faces"]]
    all_emotions = [emo for frame in frame_analyses for emo in frame["emotions"]]

    ocr_seen = []
    for frame in frame_analyses:
        for text in frame["ocr_text"]:
            if text not in ocr_seen:
                ocr_seen.append(text)

    aesthetic_scores = [f["aesthetic_score"] for f in frame_analyses if f["aesthetic_score"] is not None]
    avg_aesthetic = round(sum(aesthetic_scores) / len(aesthetic_scores), 2) if aesthetic_scores else None

    representative_frame = _pick_representative_frame(frame_analyses)

    now = datetime.now(timezone.utc).isoformat()

    document = {
        "file_name": os.path.basename(video_path),
        "file_path": os.path.abspath(video_path),
        "file_size": os.path.getsize(video_path),
        "media_type": "Video",
        # No reliable embedded creation-date parsing wired up yet (would need
        # ffprobe/mediainfo for that) - file mtime is a reasonable stand-in
        # for now so videos can still be placed on the event timeline.
        "captured_at": datetime.fromtimestamp(
            os.path.getmtime(video_path), tz=timezone.utc
        ).isoformat(),
        "resolution": video_info["resolution"],
        "fps": video_info["fps"],
        "duration_seconds": video_info["duration_seconds"],
        "total_frames": video_info["total_frames"],
        "sampled_frame_count": len(frame_analyses),
        "uploaded_by": uploaded_by,
        "owner": uploaded_by,
        "source": source,
        "caption": representative_frame["caption"] if representative_frame else "",
        "representative_frame_number": representative_frame["frame_number"] if representative_frame else None,
        "objects": _aggregate_objects(frame_analyses),
        "faces": all_faces,
        "face_count": len(all_faces),
        "emotions": all_emotions,
        "ocr_text": ocr_seen,
        "aesthetic_score": avg_aesthetic,
        "embedding_stored": any(f["embedding"] is not None for f in frame_analyses),
        "frames": [
            {
                "frame_number": f["frame_number"],
                "timestamp_seconds": f["timestamp_seconds"],
                "caption": f["caption"],
                "object_names": [o["name"] for o in f["objects"]],
                "face_count": len(f["faces"]),
                "aesthetic_score": f["aesthetic_score"],
                "processing_status": f["processing_status"],
            }
            for f in frame_analyses
        ],
        # Filled in by later pipeline steps:
        "event_id": None,
        "updated_at": now,
    }

    return document, representative_frame


# =====================================================
# STEP D: orchestrate one video end-to-end
# =====================================================

def process_video(video_path, uploaded_by="Spoorthy", source="Local Upload",
                   frame_interval=DEFAULT_FRAME_INTERVAL, frames_output_dir=None, keep_frames=False):

    print(f"\n=== Processing video {video_path} ===")

    media_id, milvus_id = compute_media_id(video_path)

    output_dir = frames_output_dir or os.path.join(
        "frames", os.path.splitext(os.path.basename(video_path))[0]
    )

    sampled_frames, video_info = extract_frames(video_path, output_dir, frame_interval)

    if not sampled_frames:
        print("  No frames could be sampled from this video, skipping.")
        return None

    frame_analyses = []

    for frame_info in sampled_frames:
        print(f"  Analyzing frame {frame_info['frame_number']} "
              f"(t={frame_info['timestamp_seconds']}s)...")
        frame_analyses.append(_process_frame(frame_info, media_id))

    document, representative_frame = aggregate_video_metadata(
        video_path, frame_analyses, video_info, uploaded_by, source
    )
    document["media_id"] = media_id

    existing = media_collection.find_one({"media_id": media_id}, {"created_at": 1})
    document["created_at"] = existing["created_at"] if existing else document["updated_at"]

    media_collection.update_one(
        {"media_id": media_id},
        {"$set": document},
        upsert=True
    )
    print(f"  Stored Mongo doc for {document['file_name']} "
          f"(media_id={media_id[:12]}..., {len(frame_analyses)} frames)")

    # Per-frame embeddings, keyed off the video's media_id + frame number,
    # so frame-level semantic search is possible later.
    for frame in frame_analyses:
        if frame["embedding"] is None:
            continue

        # Derive a distinct int64 id per frame from media_id + frame_number,
        # the same way compute_media_id() derives one from file bytes.
        frame_digest = hashlib.sha256(f"{media_id}_frame_{frame['frame_number']}".encode()).digest()
        frame_milvus_id = struct.unpack(">q", frame_digest[:8])[0] & 0x7FFFFFFFFFFFFFFF

        try:
            milvus_client.upsert(
                collection_name=MILVUS_COLLECTION_NAME,
                data=[{
                    "id": frame_milvus_id,
                    "vector": frame["embedding"],
                    "media_id": media_id,
                    "file_name": f"{document['file_name']}#frame{frame['frame_number']}",
                }]
            )
        except Exception as e:
            print(f"  Milvus write failed for frame {frame['frame_number']}: {e}")

    # One representative embedding under the video's own id, so the video
    # itself is directly searchable like an image would be.
    if representative_frame and representative_frame["embedding"] is not None:
        try:
            milvus_client.upsert(
                collection_name=MILVUS_COLLECTION_NAME,
                data=[{
                    "id": milvus_id,
                    "vector": representative_frame["embedding"],
                    "media_id": media_id,
                    "file_name": document["file_name"],
                }]
            )
            print(f"  Stored representative embedding in Milvus (id={milvus_id})")
        except Exception as e:
            print(f"  Milvus write failed for representative frame: {e}")

    if not keep_frames:
        for frame_info in sampled_frames:
            try:
                os.remove(frame_info["frame_path"])
            except OSError:
                pass

    return document


# =====================================================
# BATCH DRIVER + CLI
# =====================================================

def process_path(input_path, uploaded_by="Spoorthy", frame_interval=DEFAULT_FRAME_INTERVAL, keep_frames=False):

    results = []

    if os.path.isdir(input_path):
        files = sorted(os.listdir(input_path))

        for file_name in files:
            if not file_name.lower().endswith(SUPPORTED_VIDEO_EXTENSIONS):
                continue

            full_path = os.path.join(input_path, file_name)

            try:
                doc = process_video(
                    full_path, uploaded_by=uploaded_by,
                    frame_interval=frame_interval, keep_frames=keep_frames
                )
                if doc:
                    results.append(doc)

            except Exception:
                print(f"Skipping {full_path} due to unexpected error:")
                traceback.print_exc()

    elif os.path.isfile(input_path):
        doc = process_video(
            input_path, uploaded_by=uploaded_by,
            frame_interval=frame_interval, keep_frames=keep_frames
        )
        if doc:
            results.append(doc)

    else:
        raise FileNotFoundError(f"No such file or directory: {input_path}")

    return results


if __name__ == "__main__":

    parser = argparse.ArgumentParser(
        description="Run the video metadata pipeline on a video or a folder of videos."
    )
    parser.add_argument("--input", required=True, help="Path to a video file or a folder of videos")
    parser.add_argument("--uploaded-by", default="Spoorthy", help="Value to store in uploaded_by / owner")
    parser.add_argument("--frame-interval", type=int, default=DEFAULT_FRAME_INTERVAL,
                         help="Sample every Nth frame (default: 60)")
    parser.add_argument("--keep-frames", action="store_true",
                         help="Don't delete sampled frame images after processing")

    args = parser.parse_args()

    docs = process_path(
        args.input, uploaded_by=args.uploaded_by,
        frame_interval=args.frame_interval, keep_frames=args.keep_frames
    )

    print(f"\nDone. Processed {len(docs)} video(s).")