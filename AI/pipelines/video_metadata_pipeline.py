"""
Video Metadata Pipeline v2 — with Inter-Frame Scenario Inference

Pipeline steps per video:
  A. Frame sampling at 0.5-second intervals
  B. Candidate deduplication via CLIP similarity (keeps best keyframe per scene)
  C. Per-keyframe multimodal extraction:
       - CLIP embedding  → Milvus (frame-level + scene-averaged)
       - Florence-2 caption
       - YOLO object detection
       - InsightFace face detection + cross-frame identity tracking
       - DeepFace emotion recognition
       - EasyOCR text extraction
       - Aesthetic score
  D. Inter-frame scenario generation:
       Compares consecutive frame captions + object/face diffs to produce a
       human-readable narrative of what changed between frames.
  E. Audio extraction & speech transcription from video track
  F. Persistence via POST /api/video-frames/internal/save (new VideoFrames + FrameMetadata schemas)
     + legacy MediaMetadata upsert for backward compatibility
"""

import hashlib
import os
import re
import struct
import sys
import tempfile
import time
import traceback
from datetime import datetime, timezone

import numpy as np

if not hasattr(np, "long"):
    np.long = np.int64
if not hasattr(np, "ulong"):
    np.ulong = np.uint64

import cv2

# bson — bundled with pymongo, gives us ObjectId for direct Mongo writes
from bson import ObjectId
from pymongo import UpdateOne

# ─── Path setup ───────────────────────────────────────────────────────────────
PIPELINES_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(PIPELINES_DIR)
for _d in [
    AI_DIR,
    os.path.join(AI_DIR, "core"),
    os.path.join(AI_DIR, "extractors"),
    os.path.join(AI_DIR, "pipelines"),
    os.path.join(AI_DIR, "models"),
    os.path.join(AI_DIR, "standalone"),
]:
    if _d not in sys.path and os.path.isdir(_d):
        sys.path.insert(0, _d)

try:
    from core.db import (
        media_collection,
        milvus_client,
        MILVUS_COLLECTION_NAME,
        video_frames_collection,
        frame_metadata_collection,
    )
except ImportError:
    from db import (
        media_collection,
        milvus_client,
        MILVUS_COLLECTION_NAME,
        video_frames_collection,
        frame_metadata_collection,
    )

# ─── Constants ────────────────────────────────────────────────────────────────
SUPPORTED_VIDEO_EXTENSIONS = (".mp4", ".mov", ".avi", ".mkv", ".webm")
DEFAULT_SAMPLE_INTERVAL_SECONDS = 0.5
DEDUP_SIMILARITY_THRESHOLD = 0.88
FACE_SIMILARITY_THRESHOLD = 0.60


# ─── Fault-tolerant extractor imports ─────────────────────────────────────────
def _dummy(*args, **kwargs):
    return {}


try:
    from extractors.embed import generate_embedding
except Exception:
    try:
        from embed import generate_embedding
    except Exception:
        generate_embedding = _dummy

try:
    from extractors.yolo import detect_objects
except Exception:
    try:
        from yolo import detect_objects
    except Exception:
        detect_objects = _dummy

try:
    from extractors.facedemo import detect_faces
except Exception:
    try:
        from facedemo import detect_faces
    except Exception:
        detect_faces = _dummy

try:
    from extractors.deepFace import detect_emotions
except Exception:
    try:
        from deepFace import detect_emotions
    except Exception:
        detect_emotions = _dummy

try:
    from extractors.ocr import extract_text
except Exception:
    try:
        from ocr import extract_text
    except Exception:
        extract_text = _dummy

try:
    from extractors.aesthetic import calculate_aesthetic_score
except Exception:
    try:
        from aesthetic import calculate_aesthetic_score
    except Exception:
        calculate_aesthetic_score = _dummy

try:
    from extractors.caption import generate_caption
except Exception:
    try:
        from caption import generate_caption
    except Exception:
        generate_caption = _dummy


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _run(name, fn, *args):
    try:
        return fn(*args), "ok"
    except Exception as e:
        print(f"  [{name}] failed: {e}")
        return {}, f"error: {e}"


def compute_media_id(file_path):
    hasher = hashlib.sha256()
    if os.path.isfile(file_path):
        with open(file_path, "rb") as f:
            for chunk in iter(lambda: f.read(8192), b""):
                hasher.update(chunk)
    else:
        hasher.update(str(file_path).encode("utf-8"))
    digest = hasher.digest()
    return digest.hex(), struct.unpack("<q", digest[:8])[0] & 0x7FFFFFFFFFFFFFFF


def upsert_milvus_safe(data, max_retries=5):
    for attempt in range(max_retries):
        try:
            milvus_client.upsert(collection_name=MILVUS_COLLECTION_NAME, data=data)
            return True
        except Exception as e:
            if attempt == max_retries - 1:
                print(f"  [Milvus] Upsert failed after {max_retries} retries: {e}")
                return False
            time.sleep(0.3 * (2 ** attempt))


# ─── STEP A: Frame sampling ────────────────────────────────────────────────────

def extract_frames(video_path, output_dir, sample_interval_seconds=DEFAULT_SAMPLE_INTERVAL_SECONDS):
    """
    Samples frames from a video at fixed time intervals (default 0.5s).
    Returns (sampled_frames, video_info).
    """
    os.makedirs(output_dir, exist_ok=True)
    video = cv2.VideoCapture(video_path)

    if not video.isOpened():
        raise IOError(f"Could not open video: {video_path}")

    fps = video.get(cv2.CAP_PROP_FPS) or 30.0
    total_frames = int(video.get(cv2.CAP_PROP_FRAME_COUNT))
    width = int(video.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(video.get(cv2.CAP_PROP_FRAME_HEIGHT))
    duration_seconds = (total_frames / fps) if fps else None

    frame_step = max(1, int(round(fps * sample_interval_seconds)))
    frame_no = 0
    saved = 0
    sampled_frames = []

    while True:
        ret, frame = video.read()
        if not ret:
            break

        if frame_no % frame_step == 0:
            filename = os.path.join(output_dir, f"frame_{saved}.jpg")
            cv2.imwrite(filename, frame)
            timestamp_seconds = (frame_no / fps) if fps else 0.0
            sampled_frames.append({
                "frame_path": filename,
                "frame_number": frame_no,
                "timestamp_seconds": round(timestamp_seconds, 2),
            })
            saved += 1

        frame_no += 1

    video.release()

    video_info = {
        "fps": round(fps, 2),
        "total_frames": total_frames,
        "resolution": f"{width} x {height}",
        "duration_seconds": round(duration_seconds, 2) if duration_seconds is not None else None,
    }

    print(f"  Sampled {saved} candidate frame(s) from {total_frames} total frames (every {sample_interval_seconds}s).")
    return sampled_frames, video_info


# ─── STEP B: Pre-extraction deduplication ──────────────────────────────────────

def deduplicate_candidate_frames(sampled_frames, dedup_threshold=DEDUP_SIMILARITY_THRESHOLD):
    """
    Generates CLIP embeddings for candidate frames, clusters near-duplicates,
    and picks the highest-aesthetic keyframe per visual scene cluster.
    """
    if not sampled_frames:
        return []

    print(f"  [Dedup] Scoring & embedding {len(sampled_frames)} candidate frames...")

    embeddings, scores, valid_indices = [], [], []

    for i, fi in enumerate(sampled_frames):
        emb_res, emb_ok = _run("CLIP", generate_embedding, fi["frame_path"])
        aes_res, aes_ok = _run("Aesthetic", calculate_aesthetic_score, fi["frame_path"])

        emb = emb_res.get("embedding") if emb_ok == "ok" else None
        score = aes_res.get("score") if aes_ok == "ok" else 0.0

        if emb is not None:
            embeddings.append(np.array(emb))
            scores.append(score if score is not None else 0.0)
            valid_indices.append(i)
            fi["_candidate_embedding"] = emb
            fi["_candidate_aesthetic_score"] = score
        else:
            fi["_candidate_embedding"] = None
            fi["_candidate_aesthetic_score"] = 0.0

    if not embeddings or len(embeddings) == 1:
        for f in sampled_frames:
            f["scene_cluster_size"] = 1
            f["start_time"] = f["timestamp_seconds"]
            f["end_time"] = round(f["timestamp_seconds"] + DEFAULT_SAMPLE_INTERVAL_SECONDS, 2)
            f["duration_seconds"] = DEFAULT_SAMPLE_INTERVAL_SECONDS
            f["is_keyframe"] = True
        return sampled_frames

    embeddings_matrix = np.array(embeddings)
    norms = np.linalg.norm(embeddings_matrix, axis=1, keepdims=True)
    norms[norms == 0] = 1e-10
    sim_matrix = (embeddings_matrix / norms) @ (embeddings_matrix / norms).T

    n = len(valid_indices)

    # ── Temporal Contiguity Constraint ───────────────────────────────────────
    # A scene shot must be both visually similar (cosine sim >= threshold) AND
    # contiguous in real time (gap between adjacent sampled frames <= max_gap).
    # Frames from different moments (e.g. 2 minutes apart) will NEVER be grouped.
    max_temporal_gap = 1.0  # seconds

    clusters = []
    current_cluster = [0]
    for curr_i in range(1, n):
        prev_i = curr_i - 1
        curr_ts = sampled_frames[valid_indices[curr_i]]["timestamp_seconds"]
        prev_ts = sampled_frames[valid_indices[prev_i]]["timestamp_seconds"]
        time_gap = curr_ts - prev_ts
        similarity = float(sim_matrix[prev_i, curr_i])
        anchor_sim = float(sim_matrix[current_cluster[0], curr_i])

        if time_gap <= max_temporal_gap and similarity >= dedup_threshold and anchor_sim >= (dedup_threshold - 0.05):
            current_cluster.append(curr_i)
        else:
            clusters.append(current_cluster)
            current_cluster = [curr_i]
    if current_cluster:
        clusters.append(current_cluster)

    keyframes = []
    for indices in clusters:
        # Pick the keyframe with the highest aesthetic quality within this contiguous shot
        best_local_idx = max(indices, key=lambda idx: scores[idx])
        kf = sampled_frames[valid_indices[best_local_idx]]

        cluster_timestamps = [sampled_frames[valid_indices[idx]]["timestamp_seconds"] for idx in indices]
        start_t = min(cluster_timestamps)
        end_t = max(cluster_timestamps)
        duration_t = round(end_t - start_t + DEFAULT_SAMPLE_INTERVAL_SECONDS, 2)

        kf["scene_cluster_size"] = len(indices)
        kf["start_time"] = start_t
        kf["end_time"] = round(end_t + DEFAULT_SAMPLE_INTERVAL_SECONDS, 2)
        kf["duration_seconds"] = duration_t
        kf["is_keyframe"] = True
        keyframes.append(kf)

    keyframes.sort(key=lambda k: k["frame_number"])
    print(f"  [Dedup] Segmented {len(sampled_frames)} frames into {len(keyframes)} contiguous shot keyframe(s).")
    return keyframes


# ─── STEP C: Cross-frame face identity tracking ────────────────────────────────

def track_video_faces(all_faces, face_sim_threshold=FACE_SIMILARITY_THRESHOLD):
    """
    Clusters face embeddings across keyframes to establish local person identities.
    """
    if not all_faces:
        return all_faces, []

    valid_faces = [f for f in all_faces if f.get("embedding") is not None]
    if not valid_faces:
        for idx, f in enumerate(all_faces, start=1):
            f["local_person_id"] = f"Person_{idx}"
            f["person_label"] = f"Person_{idx}"
        return all_faces, []

    embeddings = np.array([f["embedding"] for f in valid_faces])
    norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
    norms[norms == 0] = 1e-10
    sim_matrix = (embeddings / norms) @ (embeddings / norms).T

    n = len(valid_faces)
    parent = list(range(n))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    def union(i, j):
        ri, rj = find(i), find(j)
        if ri != rj:
            parent[rj] = ri

    for i in range(n):
        for j in range(i + 1, n):
            if sim_matrix[i, j] >= face_sim_threshold:
                union(i, j)

    clusters = {}
    for i in range(n):
        clusters.setdefault(find(i), []).append(i)

    tracked_persons = []
    for person_idx, (_, indices) in enumerate(clusters.items(), start=1):
        pid = f"Person_{person_idx}"
        timestamps = sorted({valid_faces[idx]["timestamp_seconds"] for idx in indices})
        for idx in indices:
            valid_faces[idx]["local_person_id"] = pid
            valid_faces[idx]["person_label"] = pid
        tracked_persons.append({
            "local_person_id": pid,
            "detection_count": len(indices),
            "timestamps": timestamps,
        })

    for f in all_faces:
        if "local_person_id" not in f:
            f["local_person_id"] = "Person_Unknown"
            f["person_label"] = "Person_Unknown"

    print(f"  [Face Tracking] {len(all_faces)} face instances → {len(tracked_persons)} persons.")
    return all_faces, tracked_persons


# ─── STEP D: Inter-frame scenario generation ───────────────────────────────────

def _extract_objects_set(objects_list):
    return {obj["name"] for obj in objects_list if isinstance(obj, dict) and obj.get("name")}


def _extract_persons_set(faces_list):
    return {f.get("local_person_id", "Person_?") for f in faces_list if isinstance(f, dict)}


def _extract_dominant_emotion(emotions_list):
    if not emotions_list:
        return None
    dominant_counts = {}
    for emo in emotions_list:
        d = emo.get("dominant") or (emo.get("emotions") or {})
        if isinstance(d, str):
            dominant_counts[d] = dominant_counts.get(d, 0) + 1
    if dominant_counts:
        return max(dominant_counts, key=dominant_counts.get)
    return None


def generate_inter_frame_scenario(prev_frame_analysis, curr_frame_analysis):
    """
    Generates a human-readable narrative describing what changed between
    the previous frame and the current frame.

    Uses:
    - Caption diff: what's described in the current scene vs the previous
    - Object diff: what objects appeared / disappeared
    - Face/person diff: who appeared / left
    - Emotion shift: if the dominant emotion changed

    Returns a short scenario string, or empty string if there's no previous frame.
    """
    if prev_frame_analysis is None:
        return ""  # First frame — no inter-frame scenario

    prev_caption = (prev_frame_analysis.get("caption") or "").strip()
    curr_caption = (curr_frame_analysis.get("caption") or "").strip()

    prev_objects = _extract_objects_set(prev_frame_analysis.get("objects", []))
    curr_objects = _extract_objects_set(curr_frame_analysis.get("objects", []))

    prev_persons = _extract_persons_set(prev_frame_analysis.get("faces", []))
    curr_persons = _extract_persons_set(curr_frame_analysis.get("faces", []))

    prev_emotion = _extract_dominant_emotion(prev_frame_analysis.get("emotions", []))
    curr_emotion = _extract_dominant_emotion(curr_frame_analysis.get("emotions", []))

    parts = []

    # --- Object changes ---
    appeared_objects = curr_objects - prev_objects - {"person"}
    disappeared_objects = prev_objects - curr_objects - {"person"}

    if appeared_objects:
        obj_list = ", ".join(sorted(appeared_objects)[:3])
        parts.append(f"{obj_list} appeared in the scene.")
    if disappeared_objects:
        obj_list = ", ".join(sorted(disappeared_objects)[:3])
        parts.append(f"{obj_list} left the scene.")

    # --- Person changes ---
    appeared_persons = {p for p in (curr_persons - prev_persons) if p != "Person_Unknown"}
    left_persons = {p for p in (prev_persons - curr_persons) if p != "Person_Unknown"}

    if appeared_persons:
        parts.append(f"{', '.join(sorted(appeared_persons))} entered the frame.")
    if left_persons:
        parts.append(f"{', '.join(sorted(left_persons))} left the frame.")

    # --- Emotion shift ---
    if curr_emotion and prev_emotion and curr_emotion != prev_emotion:
        parts.append(f"Mood shifted from {prev_emotion} to {curr_emotion}.")
    elif curr_emotion and not prev_emotion:
        parts.append(f"Emotion detected: {curr_emotion}.")

    # --- Caption-based scene change (simplified diff) ---
    # Only add caption insight if no structural changes were found
    if not parts and curr_caption and prev_caption:
        # Use key nouns from captions as a lightweight diff signal
        prev_words = set(re.findall(r"\b[a-z]{4,}\b", prev_caption.lower()))
        curr_words = set(re.findall(r"\b[a-z]{4,}\b", curr_caption.lower()))
        new_words = curr_words - prev_words
        if new_words:
            notable = sorted(new_words)[:4]
            parts.append(f"Scene context: {', '.join(notable)}.")

    scenario = " ".join(parts).strip()
    return scenario


# ─── STEP E: Per-keyframe analysis ────────────────────────────────────────────

def _process_frame(frame_info, media_id):
    frame_path = frame_info["frame_path"]

    # Reuse embeddings + aesthetic scores computed during dedup pass
    if frame_info.get("_candidate_embedding") is not None:
        embedding_result = {"embedding": frame_info["_candidate_embedding"]}
        emb_status = "ok"
    else:
        embedding_result, emb_status = _run("CLIP", generate_embedding, frame_path)

    if frame_info.get("_candidate_aesthetic_score") is not None:
        aesthetic_result = {"score": frame_info["_candidate_aesthetic_score"]}
        aes_status = "ok"
    else:
        aesthetic_result, aes_status = _run("Aesthetic", calculate_aesthetic_score, frame_path)

    caption_result, cap_status = _run("Caption", generate_caption, frame_path)
    objects_result, obj_status = _run("YOLO", detect_objects, frame_path)
    faces_result, face_status = _run("InsightFace", detect_faces, frame_path)
    emotions_result, emo_status = _run("DeepFace", detect_emotions, frame_path)
    ocr_result, ocr_status = _run("OCR", extract_text, frame_path)

    faces_list = []
    if face_status == "ok":
        for face in faces_result.get("faces", []):
            fc = dict(face)
            fc["person_id"] = None
            fc["frame_number"] = frame_info["frame_number"]
            fc["timestamp_seconds"] = frame_info["timestamp_seconds"]
            fc["global_face_id"] = f"{media_id}_frame{frame_info['frame_number']}_face_{face['face_id']}"
            faces_list.append(fc)

    objects_list = []
    if obj_status == "ok":
        for obj in objects_result.get("objects", []):
            oc = dict(obj)
            oc["frame_number"] = frame_info["frame_number"]
            objects_list.append(oc)

    emotions_list = []
    if emo_status == "ok":
        for emo in emotions_result.get("emotions", []):
            ec = dict(emo)
            ec["frame_number"] = frame_info["frame_number"]
            emotions_list.append(ec)

    return {
        "frame_number": frame_info["frame_number"],
        "timestamp_seconds": frame_info["timestamp_seconds"],
        "start_time": frame_info.get("start_time", frame_info["timestamp_seconds"]),
        "end_time": frame_info.get("end_time", round(frame_info["timestamp_seconds"] + DEFAULT_SAMPLE_INTERVAL_SECONDS, 2)),
        "duration_seconds": frame_info.get("duration_seconds", DEFAULT_SAMPLE_INTERVAL_SECONDS),
        "scene_cluster_size": frame_info.get("scene_cluster_size", 1),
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


# ─── STEP F: Aggregation ──────────────────────────────────────────────────────

def _aggregate_objects(frame_analyses):
    by_name = {}
    for frame in frame_analyses:
        for obj in frame["objects"]:
            name = obj["name"]
            entry = by_name.setdefault(name, {"name": name, "confidence": 0.0, "frame_count": 0})
            entry["confidence"] = max(entry["confidence"], obj.get("confidence", 0.0))
            entry["frame_count"] += 1
    return sorted(by_name.values(), key=lambda o: o["confidence"], reverse=True)


def _pick_representative_frame(frame_analyses):
    scored = [f for f in frame_analyses if f["aesthetic_score"] is not None]
    if scored:
        return max(scored, key=lambda f: f["aesthetic_score"])
    captioned = [f for f in frame_analyses if f["caption"]]
    return captioned[0] if captioned else (frame_analyses[0] if frame_analyses else None)


def compute_spatial_relationships(frame_analyses, tracked_faces):
    """
    Compute person movement trajectories and spatial relationships per frame.
    """
    movements, relationships = [], []

    person_frames = {}
    for face in tracked_faces:
        pid = face.get("local_person_id", "Person_Unknown")
        bbox = face.get("bounding_box")
        ts = face.get("timestamp_seconds", 0.0)
        if pid != "Person_Unknown" and bbox:
            person_frames.setdefault(pid, []).append((ts, bbox))

    for pid, instances in person_frames.items():
        if len(instances) < 2:
            movements.append({"entity": pid, "type": "Person", "trajectory": "Stationary / Brief Appearance",
                               "timestamps": [i[0] for i in instances]})
            continue

        instances.sort(key=lambda x: x[0])
        (first_ts, first_bbox), (last_ts, last_bbox) = instances[0], instances[-1]

        cx1, cy1 = (first_bbox[0] + first_bbox[2]) / 2.0, (first_bbox[1] + first_bbox[3]) / 2.0
        cx2, cy2 = (last_bbox[0] + last_bbox[2]) / 2.0, (last_bbox[1] + last_bbox[3]) / 2.0
        dx, dy = cx2 - cx1, cy2 - cy1

        area1 = max(1.0, (first_bbox[2] - first_bbox[0]) * (first_bbox[3] - first_bbox[1]))
        area2 = max(1.0, (last_bbox[2] - last_bbox[0]) * (last_bbox[3] - last_bbox[1]))
        area_ratio = area2 / area1

        dir_parts = []
        if dx > 40:   dir_parts.append("Right")
        elif dx < -40: dir_parts.append("Left")
        if dy > 40:   dir_parts.append("Down")
        elif dy < -40: dir_parts.append("Up")
        if area_ratio > 1.25:  dir_parts.append("Approaching Camera")
        elif area_ratio < 0.75: dir_parts.append("Moving Away From Camera")

        movements.append({
            "entity": pid, "type": "Person",
            "trajectory": f"Moving {' '.join(dir_parts)}" if dir_parts else "Stationary / In-Place",
            "start_time": first_ts, "end_time": last_ts, "detection_count": len(instances),
        })

    for frame in frame_analyses:
        ts = frame["timestamp_seconds"]
        for face in frame.get("faces", []):
            pid = face.get("local_person_id", "Person")
            fb = face.get("bounding_box")
            if not fb:
                continue
            expanded = [fb[0] - 60, fb[1] - 30, fb[2] + 60, fb[3] + 220]
            for obj in frame.get("objects", []):
                oname = obj.get("name")
                ob = obj.get("bbox")
                if not ob or oname == "person":
                    continue
                if max(expanded[0], ob[0]) < min(expanded[2], ob[2]) and max(expanded[1], ob[1]) < min(expanded[3], ob[3]):
                    relationships.append({"subject": pid, "relation": "interacting_with", "object": oname, "timestamp_seconds": ts})

        faces = frame.get("faces", [])
        for i in range(len(faces)):
            for j in range(i + 1, len(faces)):
                p1, p2 = faces[i].get("local_person_id", f"Person_{i+1}"), faces[j].get("local_person_id", f"Person_{j+1}")
                if p1 != p2:
                    relationships.append({"subject": p1, "relation": "near", "object": p2, "timestamp_seconds": ts})

    return movements, relationships


# ─── STEP G: Persist directly to MongoDB (VideoFrames + FrameMetadata) ────────
#
# Writing directly via PyMongo — no HTTP round-trip through the Node server.
# This is intentional:
#   • If Node is down, the task still completes and data is saved.
#   • RabbitMQ retries on failure replay this function, which is safe because
#     the VideoFrames upsert is idempotent (albumId+videoId unique index) and
#     FrameMetadata rows are deleted+re-inserted on each run.

def _save_video_frames_direct(vf_data, frames):
    """
    Writes one VideoFrames document + N FrameMetadata documents directly to
    MongoDB using PyMongo. No HTTP calls.

    Parameters
    ----------
    vf_data : dict  — fields for the VideoFrames document
    frames  : list  — per-keyframe dicts for FrameMetadata documents

    Returns
    -------
    ObjectId of the VideoFrames document, or None on failure.
    """
    now = datetime.now(timezone.utc)

    # ── Coerce string IDs to ObjectId where schema expects one ───────────────
    def _oid(val):
        if val is None:
            return None
        try:
            return val if isinstance(val, ObjectId) else ObjectId(str(val))
        except Exception:
            return None

    album_oid    = _oid(vf_data.get("albumId"))
    memspace_oid = _oid(vf_data.get("memSpaceId"))

    # ── 1. Upsert the VideoFrames document ───────────────────────────────────
    vf_filter = {
        "albumId": album_oid or vf_data.get("albumId"),
        "videoId": vf_data["videoId"],
    }
    vf_set = {
        "albumId":              album_oid or vf_data.get("albumId"),
        "albumTitle":           vf_data.get("albumTitle", ""),
        "videoId":              vf_data["videoId"],
        "videoUrl":             vf_data.get("videoUrl", ""),
        "userId":               vf_data.get("userId", ""),
        "memSpaceId":           memspace_oid or vf_data.get("memSpaceId"),
        "fps":                  vf_data.get("fps"),
        "durationSeconds":      vf_data.get("durationSeconds"),
        "resolution":           vf_data.get("resolution", ""),
        "totalFrames":          vf_data.get("totalFrames", 0),
        "sampledFrameCount":    vf_data.get("sampledFrameCount", 0),
        "keyframeCount":        vf_data.get("keyframeCount", len(frames)),
        "representativeCaption":vf_data.get("representativeCaption", ""),
        "audioTranscript":      vf_data.get("audioTranscript", ""),
        "audioLanguage":        vf_data.get("audioLanguage", "en"),
        "audioEvents":          vf_data.get("audioEvents", []),
        "speakerTurns":         vf_data.get("speakerTurns", []),
        "aggregatedObjects":    vf_data.get("aggregatedObjects", []),
        "trackedPersons":       vf_data.get("trackedPersons", []),
        "spatialMovements":     vf_data.get("spatialMovements", []),
        "spatialRelationships": vf_data.get("spatialRelationships", []),
        "avgAestheticScore":    vf_data.get("avgAestheticScore"),
        "processingStatus":     vf_data.get("processingStatus", "completed"),
        "errorMessage":         vf_data.get("errorMessage"),
        "processedAt":          now,
        "updatedAt":            now,
    }

    try:
        result = video_frames_collection.update_one(
            vf_filter,
            {
                "$set": vf_set,
                "$setOnInsert": {"createdAt": now, "frameMetadataIds": []},
            },
            upsert=True,
        )
        if result.upserted_id:
            vf_id = result.upserted_id
        else:
            doc = video_frames_collection.find_one(vf_filter, {"_id": 1})
            vf_id = doc["_id"]
    except Exception as e:
        print(f"  [VideoFrames Direct] VideoFrames upsert failed: {e}")
        return None

    # ── 2. Delete stale FrameMetadata rows for this video (re-process safe) ──
    try:
        frame_metadata_collection.delete_many({"videoFramesId": vf_id})
    except Exception as e:
        print(f"  [VideoFrames Direct] Frame cleanup warning: {e}")

    # ── 3. Insert all FrameMetadata documents ─────────────────────────────────
    if not frames:
        print(f"  [VideoFrames Direct] No frames to insert for video {vf_data['videoId']}")
        return vf_id

    frame_docs = []
    for f in frames:
        frame_docs.append({
            "videoFramesId":      vf_id,
            "videoId":            vf_data["videoId"],
            "albumId":            album_oid or vf_data.get("albumId"),
            "userId":             vf_data.get("userId", ""),
            "memSpaceId":         memspace_oid or vf_data.get("memSpaceId"),
            "frameNumber":        f.get("frameNumber", 0),
            "timestampSeconds":   f.get("timestampSeconds", 0.0),
            "startTime":          f.get("startTime", f.get("timestampSeconds", 0.0)),
            "endTime":            f.get("endTime", f.get("timestampSeconds", 0.0)),
            "durationSeconds":    f.get("durationSeconds", 0.0),
            "sceneClusterSize":   f.get("sceneClusterSize", 1),
            "caption":            f.get("caption", ""),
            "interFrameScenario": f.get("interFrameScenario", ""),
            "objects":            f.get("objects", []),
            "faces":              [
                {k: v for k, v in face.items() if k != "embedding"}
                for face in f.get("faces", [])
            ],
            "emotions":           f.get("emotions", []),
            "ocrText":            f.get("ocrText", []),
            "aestheticScore":     f.get("aestheticScore"),
            "milvusId":           f.get("milvusId"),
            "embeddingStored":    bool(f.get("embeddingStored")),
            "processingStatus":   f.get("processingStatus", {}),
            "createdAt":          now,
            "updatedAt":          now,
        })

    try:
        insert_result = frame_metadata_collection.insert_many(frame_docs, ordered=False)
        frame_ids = insert_result.inserted_ids

        # ── 4. Write frameMetadataIds back onto the VideoFrames doc ──────────
        video_frames_collection.update_one(
            {"_id": vf_id},
            {"$set": {"frameMetadataIds": frame_ids}}
        )
        print(
            f"  [VideoFrames Direct] Saved {len(frame_ids)} frames for video "
            f"{vf_data['videoId']} → VideoFrames._id={vf_id}"
        )
        return vf_id
    except Exception as e:
        print(f"  [VideoFrames Direct] FrameMetadata insert failed: {e}")
        return vf_id  # VideoFrames doc exists; return id even if frames failed





# ─── STEP H: End-to-end orchestration ─────────────────────────────────────────

def process_video(
    video_path,
    uploaded_by="User",
    source="Local Upload",
    sample_interval_seconds=DEFAULT_SAMPLE_INTERVAL_SECONDS,
    frames_output_dir=None,
    keep_frames=False,
    album_id=None,
    album_title="",
    mem_space_id=None,
    video_id=None,
    video_url=None,
):
    """
    Full video metadata pipeline.

    Parameters
    ----------
    video_path            : Path to the local video file (may be a temp file for URL-sourced videos)
    uploaded_by           : User ID (string)
    source                : Source label (e.g. "Cloudinary", "Local Upload")
    sample_interval_seconds : Seconds between sampled frames (default 0.5)
    frames_output_dir     : Where to write extracted frame JPEGs
    keep_frames           : If True, don't delete extracted frames after processing
    album_id              : Memory._id (for VideoFrames linkage)
    album_title           : Memory title (display name)
    mem_space_id          : MemSpace._id
    video_id              : Media item id (from Memory.media[].id)
    video_url             : Original URL of the video

    Returns
    -------
    dict with full video metadata + frame data, or None on failure.
    """
    print(f"\n=== Processing video: {os.path.basename(video_path)} ===")

    media_id, milvus_id = compute_media_id(video_url or video_path)
    if video_id is None:
        video_id = media_id

    output_dir = frames_output_dir or os.path.join(
        "frames", os.path.splitext(os.path.basename(video_path))[0]
    )

    # ── A: Sample frames ──────────────────────────────────────────────────────
    sampled_frames, video_info = extract_frames(video_path, output_dir, sample_interval_seconds)
    if not sampled_frames:
        print("  No frames could be sampled. Skipping.")
        return None

    # ── B: Deduplicate to keyframes ───────────────────────────────────────────
    keyframes = deduplicate_candidate_frames(sampled_frames, DEDUP_SIMILARITY_THRESHOLD)

    # ── C: Per-frame multimodal extraction ────────────────────────────────────
    frame_analyses = []
    for kf in keyframes:
        print(f"  Analyzing keyframe #{kf['frame_number']} (t={kf['timestamp_seconds']}s)...")
        frame_analyses.append(_process_frame(kf, media_id))

    # ── C2: Face identity tracking across frames ──────────────────────────────
    raw_faces = [face for frame in frame_analyses for face in frame["faces"]]
    tracked_faces, tracked_persons = track_video_faces(raw_faces)
    movements, relationships = compute_spatial_relationships(frame_analyses, tracked_faces)

    # Patch back tracked person IDs into frame analyses
    tracked_by_global_id = {f["global_face_id"]: f for f in tracked_faces if "global_face_id" in f}
    for frame in frame_analyses:
        for face in frame["faces"]:
            gid = face.get("global_face_id")
            if gid and gid in tracked_by_global_id:
                face["local_person_id"] = tracked_by_global_id[gid].get("local_person_id", "Person_Unknown")
                face["person_label"] = tracked_by_global_id[gid].get("person_label", "Person_Unknown")

    # ── D: Inter-frame scenario generation ───────────────────────────────────
    print("  [Inter-frame] Generating scenario narratives between consecutive frames...")
    for i, frame in enumerate(frame_analyses):
        prev = frame_analyses[i - 1] if i > 0 else None
        scenario = generate_inter_frame_scenario(prev, frame)
        frame["inter_frame_scenario"] = scenario
        if scenario:
            print(f"    t={frame['timestamp_seconds']}s → {scenario}")

    # ── E: Audio track processing ─────────────────────────────────────────────
    audio_data = {}
    try:
        from extractors.audio import process_audio_file
        audio_data = process_audio_file(video_path)
    except Exception as err:
        print(f"  [Audio] Warning: audio processing failed ({err}).")

    # ── Aggregate metadata ────────────────────────────────────────────────────
    all_emotions = [emo for frame in frame_analyses for emo in frame["emotions"]]
    ocr_seen = []
    for frame in frame_analyses:
        for text in frame["ocr_text"]:
            if text not in ocr_seen:
                ocr_seen.append(text)

    aesthetic_scores = [f["aesthetic_score"] for f in frame_analyses if f["aesthetic_score"] is not None]
    avg_aesthetic = round(sum(aesthetic_scores) / len(aesthetic_scores), 2) if aesthetic_scores else None

    representative_frame = _pick_representative_frame(frame_analyses)

    valid_embeddings = [f["embedding"] for f in frame_analyses if f.get("embedding") is not None]
    if valid_embeddings:
        avg_vec = np.mean(valid_embeddings, axis=0)
        norm = np.linalg.norm(avg_vec)
        scene_averaged_embedding = (avg_vec / norm if norm > 0 else avg_vec).tolist()
    else:
        scene_averaged_embedding = representative_frame.get("embedding") if representative_frame else None

    now = datetime.now(timezone.utc).isoformat()
    file_size = os.path.getsize(video_path) if os.path.exists(video_path) else 0
    captured_at = (
        datetime.fromtimestamp(os.path.getmtime(video_path), tz=timezone.utc).isoformat()
        if os.path.exists(video_path) else now
    )

    # ── F: Persist per-frame embeddings to Milvus ────────────────────────────
    for idx, frame in enumerate(frame_analyses, start=1):
        if frame["embedding"] is None:
            continue
        frame_digest = hashlib.sha256(f"{media_id}_scene_{frame['frame_number']}".encode()).digest()
        frame_milvus_id = struct.unpack("<q", frame_digest[:8])[0] & 0x7FFFFFFFFFFFFFFF
        frame["milvus_id"] = frame_milvus_id
        upsert_milvus_safe([{
            "id": frame_milvus_id,
            "vector": frame["embedding"],
            "media_id": media_id,
            "file_name": f"{os.path.basename(video_path)}#frame{idx}_t{frame['timestamp_seconds']}s",
        }])

    if scene_averaged_embedding is not None:
        upsert_milvus_safe([{
            "id": milvus_id,
            "vector": scene_averaged_embedding,
            "media_id": media_id,
            "file_name": os.path.basename(video_path),
        }])
        print(f"  [Milvus] Scene-averaged embedding stored (id={milvus_id})")

    # ── G: Persist directly to MongoDB (VideoFrames + FrameMetadata) ──────────
    frames_payload = []
    for frame in frame_analyses:
        frames_payload.append({
            "frameNumber":        frame["frame_number"],
            "timestampSeconds":   frame["timestamp_seconds"],
            "startTime":          frame.get("start_time", frame["timestamp_seconds"]),
            "endTime":            frame.get("end_time", frame["timestamp_seconds"]),
            "durationSeconds":    frame.get("duration_seconds", 0.0),
            "sceneClusterSize":   frame.get("scene_cluster_size", 1),
            "caption":            frame["caption"],
            "interFrameScenario": frame.get("inter_frame_scenario", ""),
            "objects":            frame["objects"],
            "faces":              frame["faces"],   # embeddings stripped inside _save_video_frames_direct
            "emotions":           frame["emotions"],
            "ocrText":            frame["ocr_text"],
            "aestheticScore":     frame["aesthetic_score"],
            "milvusId":           frame.get("milvus_id"),
            "embeddingStored":    frame["embedding"] is not None,
            "processingStatus": {
                **frame["processing_status"],
                "interFrameScenario": "ok" if frame.get("inter_frame_scenario") else "skipped",
            },
        })

    if album_id and mem_space_id:
        _save_video_frames_direct(
            {
                "albumId":               str(album_id),
                "albumTitle":            album_title or "",
                "videoId":               str(video_id),
                "videoUrl":              video_url or "",
                "userId":                str(uploaded_by),
                "memSpaceId":            str(mem_space_id),
                "fps":                   video_info["fps"],
                "durationSeconds":       video_info["duration_seconds"],
                "resolution":            video_info["resolution"],
                "totalFrames":           video_info["total_frames"],
                "sampledFrameCount":     len(sampled_frames),
                "keyframeCount":         len(frame_analyses),
                "representativeCaption": representative_frame["caption"] if representative_frame else "",
                "audioTranscript":       audio_data.get("transcript", ""),
                "audioLanguage":         audio_data.get("language", "en"),
                "audioEvents":           audio_data.get("audio_events", []),
                "speakerTurns":          audio_data.get("speaker_turns", []),
                "aggregatedObjects":     _aggregate_objects(frame_analyses),
                "trackedPersons":        tracked_persons,
                "spatialMovements":      movements,
                "spatialRelationships":  relationships,
                "avgAestheticScore":     avg_aesthetic,
                "processingStatus":      "completed",
            },
            frames_payload,
        )

    # ── H: Legacy MediaMetadata upsert (backward compat) ─────────────────────
    legacy_doc = {
        "file_name": os.path.basename(video_path),
        "file_path": os.path.abspath(video_path) if os.path.exists(video_path) else (video_url or video_path),
        "file_size": file_size,
        "media_type": "Video",
        "captured_at": captured_at,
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
        "faces": tracked_faces,
        "tracked_persons": tracked_persons,
        "spatial_movements": movements,
        "spatial_relationships": relationships,
        "audio_transcript": audio_data.get("transcript", ""),
        "audio_language": audio_data.get("language", "en"),
        "audio_events": audio_data.get("audio_events", []),
        "speaker_turns": audio_data.get("speaker_turns", []),
        "audio_embedding": audio_data.get("text_embedding"),
        "face_count": len(tracked_faces),
        "emotions": all_emotions,
        "ocr_text": ocr_seen,
        "aesthetic_score": avg_aesthetic,
        "embedding_stored": any(f["embedding"] is not None for f in frame_analyses),
        "media_id": media_id,
        "album_id": str(album_id) if album_id else None,
        "mem_space_id": str(mem_space_id) if mem_space_id else None,
        "frames": [
            {
                "frame_number": f["frame_number"],
                "timestamp_seconds": f["timestamp_seconds"],
                "start_time": f.get("start_time", f["timestamp_seconds"]),
                "end_time": f.get("end_time", f["timestamp_seconds"]),
                "duration_seconds": f.get("duration_seconds", 0.0),
                "scene_cluster_size": f.get("scene_cluster_size", 1),
                "caption": f["caption"],
                "inter_frame_scenario": f.get("inter_frame_scenario", ""),
                "object_names": [o["name"] for o in f["objects"]],
                "face_count": len(f["faces"]),
                "aesthetic_score": f["aesthetic_score"],
                "processing_status": f["processing_status"],
            }
            for f in frame_analyses
        ],
        "event_id": None,
        "updated_at": now,
    }

    existing = media_collection.find_one({"media_id": media_id}, {"created_at": 1})
    legacy_doc["created_at"] = existing["created_at"] if existing else now

    media_collection.update_one(
        {"media_id": media_id},
        {"$set": legacy_doc},
        upsert=True
    )
    print(f"  [MongoDB] Legacy MediaMetadata upserted for {legacy_doc['file_name']} (media_id={media_id[:12]}...)")

    # ── Cleanup ───────────────────────────────────────────────────────────────
    if not keep_frames:
        for fi in sampled_frames:
            try:
                os.remove(fi["frame_path"])
            except OSError:
                pass

    return {**legacy_doc, "frame_analyses": frame_analyses, "scene_averaged_embedding": scene_averaged_embedding}
