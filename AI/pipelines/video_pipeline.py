"""
Video metadata pipeline for MemoryWeaver.

Refactored to resolve architectural performance and scaling bottlenecks:
1. Pre-extraction candidate frame deduplication using OpenCLIP similarity.
2. Time-based frame sampling (seconds interval rather than fixed frame count).
3. Cross-frame face identity tracking across keyframes.
4. Scene-averaged vector indexing with Milvus retry/lock backoff.
5. Code consolidation as single source of truth.
"""

import argparse
import hashlib
import os
import struct
import sys
import time
import traceback
from datetime import datetime, timezone

# NumPy 2.x compatibility patch for SciPy / Transformers
import numpy as np
if not hasattr(np, "long"):
    np.long = np.int64
if not hasattr(np, "ulong"):
    np.ulong = np.uint64

# Ensure parent and sibling packages are on sys.path
PIPELINES_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(PIPELINES_DIR)
for d in [AI_DIR, os.path.join(AI_DIR, "core"), os.path.join(AI_DIR, "extractors"), os.path.join(AI_DIR, "pipelines"), os.path.join(AI_DIR, "models"), os.path.join(AI_DIR, "standalone")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

import cv2

try:
    from core.db import media_collection, milvus_client, MILVUS_COLLECTION_NAME
except ImportError:
    from db import media_collection, milvus_client, MILVUS_COLLECTION_NAME

def compute_media_id(file_path):
    hasher = hashlib.sha256()
    if os.path.isfile(file_path):
        with open(file_path, "rb") as f:
            for chunk in iter(lambda: f.read(8192), b""):
                hasher.update(chunk)
    else:
        hasher.update(str(file_path).encode("utf-8"))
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

# Fault-tolerant Extractor Imports
def _dummy_extractor(*args, **kwargs): return {}

try:
    from extractors.embed import generate_embedding
except Exception:
    try: from embed import generate_embedding
    except Exception: generate_embedding = _dummy_extractor

try:
    from extractors.yolo import detect_objects
except Exception:
    try: from yolo import detect_objects
    except Exception: detect_objects = _dummy_extractor

try:
    from extractors.facedemo import detect_faces
except Exception:
    try: from facedemo import detect_faces
    except Exception: detect_faces = _dummy_extractor

try:
    from extractors.deepFace import detect_emotions
except Exception:
    try: from deepFace import detect_emotions
    except Exception: detect_emotions = _dummy_extractor

try:
    from extractors.ocr import extract_text
except Exception:
    try: from ocr import extract_text
    except Exception: extract_text = _dummy_extractor

try:
    from extractors.aesthetic import calculate_aesthetic_score
except Exception:
    try: from aesthetic import calculate_aesthetic_score
    except Exception: calculate_aesthetic_score = _dummy_extractor

try:
    from extractors.caption import generate_caption
except Exception:
    try: from caption import generate_caption
    except Exception: generate_caption = _dummy_extractor


SUPPORTED_VIDEO_EXTENSIONS = (".mp4", ".mov", ".avi", ".mkv", ".webm")
DEFAULT_SAMPLE_INTERVAL_SECONDS = 0.5
DEDUP_SIMILARITY_THRESHOLD = 0.88
FACE_SIMILARITY_THRESHOLD = 0.60


def upsert_milvus_safe(data, max_retries=5):
    """
    Safely upserts vectors to Milvus Lite with exponential backoff retries
    to prevent file lock contention issues when multiple workers run.
    """
    for attempt in range(max_retries):
        try:
            milvus_client.upsert(
                collection_name=MILVUS_COLLECTION_NAME,
                data=data
            )
            return True
        except Exception as e:
            if attempt == max_retries - 1:
                print(f"  [Milvus] Upsert failed after {max_retries} retries: {e}")
                return False
            time.sleep(0.3 * (2 ** attempt))


# =====================================================
# STEP A: Timestamp-based frame sampling
# =====================================================

def extract_frames(video_path, output_dir, sample_interval_seconds=DEFAULT_SAMPLE_INTERVAL_SECONDS):
    """
    Samples frames from a video at fixed time intervals (in seconds)
    rather than fixed frame counts, ensuring uniform coverage across frame rates.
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


# =====================================================
# STEP B: Pre-Extraction Candidate Deduplication
# =====================================================

def deduplicate_candidate_frames(sampled_frames, dedup_threshold=DEDUP_SIMILARITY_THRESHOLD):
    """
    Calculates OpenCLIP embeddings and aesthetic scores on candidate frames,
    clusters near-duplicate static frames, and selects the single highest-scoring
    keyframe per visual scene cluster for heavy model extraction.
    """
    if not sampled_frames:
        return []

    print(f"  [Dedup Pass] Scoring & embedding {len(sampled_frames)} candidate frames...")
    
    embeddings = []
    scores = []
    valid_indices = []

    for i, frame_info in enumerate(sampled_frames):
        path = frame_info["frame_path"]
        emb_res, emb_status = _run_module("CLIP", generate_embedding, path)
        aes_res, aes_status = _run_module("Aesthetic", calculate_aesthetic_score, path)

        emb = emb_res.get("embedding") if emb_status == "ok" else None
        score = aes_res.get("score") if aes_status == "ok" else 0.0

        if emb is not None:
            embeddings.append(np.array(emb))
            scores.append(score if score is not None else 0.0)
            valid_indices.append(i)
            frame_info["_candidate_embedding"] = emb
            frame_info["_candidate_aesthetic_score"] = score
        else:
            frame_info["_candidate_embedding"] = None
            frame_info["_candidate_aesthetic_score"] = 0.0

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
    norm_embeddings = embeddings_matrix / norms
    sim_matrix = norm_embeddings @ norm_embeddings.T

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
        best_local_idx = max(indices, key=lambda idx: scores[idx])
        original_frame_idx = valid_indices[best_local_idx]
        kf = sampled_frames[original_frame_idx]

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
    print(f"  [Dedup Pass] Segmented {len(sampled_frames)} frames into {len(keyframes)} contiguous shot keyframe(s).")
    return keyframes


# =====================================================
# STEP C: In-Video Cross-Frame Face Identity Tracking
# =====================================================

def track_video_faces(all_faces, face_sim_threshold=FACE_SIMILARITY_THRESHOLD):
    """
    Clusters face embeddings across keyframes in a video to establish
    cross-frame person identities (local_person_id) and track appearance timestamps.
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
    norm_embeddings = embeddings / norms
    sim_matrix = norm_embeddings @ norm_embeddings.T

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
        root = find(i)
        clusters.setdefault(root, []).append(i)

    tracked_persons = []
    for person_idx, (root, indices) in enumerate(clusters.items(), start=1):
        person_id = f"Person_{person_idx}"
        timestamps = sorted(list(set(valid_faces[idx]["timestamp_seconds"] for idx in indices)))

        for idx in indices:
            valid_faces[idx]["local_person_id"] = person_id
            valid_faces[idx]["person_label"] = person_id

        tracked_persons.append({
            "local_person_id": person_id,
            "detection_count": len(indices),
            "timestamps": timestamps,
        })

    for f in all_faces:
        if "local_person_id" not in f:
            f["local_person_id"] = "Person_Unknown"
            f["person_label"] = "Person_Unknown"

    print(f"  [Face Tracking] Tracked {len(all_faces)} face instance(s) into {len(tracked_persons)} distinct person cluster(s).")
    return all_faces, tracked_persons


# =====================================================
# STEP D: Multimodal analysis on keyframe
# =====================================================

def _process_frame(frame_info, media_id):
    frame_path = frame_info["frame_path"]

    if "_candidate_embedding" in frame_info and frame_info["_candidate_embedding"] is not None:
        embedding_result = {"embedding": frame_info["_candidate_embedding"]}
        emb_status = "ok"
    else:
        embedding_result, emb_status = _run_module("CLIP", generate_embedding, frame_path)

    if "_candidate_aesthetic_score" in frame_info and frame_info["_candidate_aesthetic_score"] is not None:
        aesthetic_result = {"score": frame_info["_candidate_aesthetic_score"]}
        aes_status = "ok"
    else:
        aesthetic_result, aes_status = _run_module("Aesthetic", calculate_aesthetic_score, frame_path)

    caption_result, cap_status = _run_module("Caption", generate_caption, frame_path)
    objects_result, obj_status = _run_module("YOLO", detect_objects, frame_path)
    faces_result, face_status = _run_module("InsightFace", detect_faces, frame_path)
    emotions_result, emo_status = _run_module("DeepFace", detect_emotions, frame_path)
    ocr_result, ocr_status = _run_module("OCR", extract_text, frame_path)

    faces_list = []
    if face_status == "ok":
        for face in faces_result.get("faces", []):
            face_copy = dict(face)
            face_copy["person_id"] = None
            face_copy["frame_number"] = frame_info["frame_number"]
            face_copy["timestamp_seconds"] = frame_info["timestamp_seconds"]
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


# =====================================================
# STEP E: Result Aggregation
# =====================================================

def _aggregate_objects(frame_analyses):
    by_name = {}
    for frame in frame_analyses:
        for obj in frame["objects"]:
            name = obj["name"]
            entry = by_name.setdefault(name, {"name": name, "confidence": 0.0, "frame_count": 0})
            entry["confidence"] = max(entry["confidence"], obj["confidence"])
            entry["frame_count"] += 1
    return sorted(by_name.values(), key=lambda o: o["confidence"], reverse=True)


def _pick_representative_frame(frame_analyses):
    scored = [f for f in frame_analyses if f["aesthetic_score"] is not None]
    if scored:
        return max(scored, key=lambda f: f["aesthetic_score"])
    captioned = [f for f in frame_analyses if f["caption"]]
    return captioned[0] if captioned else (frame_analyses[0] if frame_analyses else None)


def compute_spatial_movement_and_relationships(frame_analyses, tracked_faces):
    """
    1. Movement Trajectory Tracking:
       Tracks bounding box positions across timestamps for each person/object,
       calculating direction vectors (e.g. "Moving Right", "Stationary", "Approaching Camera").
    2. Spatial Relationship Mapping:
       Calculates spatial overlap / proximity between persons and objects or persons and persons
       for each frame (e.g. "Person_1 interacting_with cell phone at t=2.0s").
    """
    movements = []
    relationships = []

    # --- 1. Movement Trajectories for Tracked Persons ---
    person_frames = {}
    for face in tracked_faces:
        pid = face.get("local_person_id", "Person_Unknown")
        bbox = face.get("bounding_box")
        ts = face.get("timestamp_seconds", 0.0)
        if pid != "Person_Unknown" and bbox:
            person_frames.setdefault(pid, []).append((ts, bbox))

    for pid, instances in person_frames.items():
        if len(instances) < 2:
            movements.append({
                "entity": pid,
                "type": "Person",
                "trajectory": "Stationary / Brief Appearance",
                "timestamps": [inst[0] for inst in instances]
            })
            continue

        instances.sort(key=lambda x: x[0])
        first_ts, first_bbox = instances[0]
        last_ts, last_bbox = instances[-1]

        # Calculate bounding box centers
        cx1 = (first_bbox[0] + first_bbox[2]) / 2.0
        cy1 = (first_bbox[1] + first_bbox[3]) / 2.0
        cx2 = (last_bbox[0] + last_bbox[2]) / 2.0
        cy2 = (last_bbox[1] + last_bbox[3]) / 2.0

        dx = cx2 - cx1
        dy = cy2 - cy1

        area1 = max(1.0, (first_bbox[2] - first_bbox[0]) * (first_bbox[3] - first_bbox[1]))
        area2 = max(1.0, (last_bbox[2] - last_bbox[0]) * (last_bbox[3] - last_bbox[1]))
        area_ratio = area2 / area1

        dir_parts = []
        if dx > 40: dir_parts.append("Right")
        elif dx < -40: dir_parts.append("Left")
        
        if dy > 40: dir_parts.append("Down")
        elif dy < -40: dir_parts.append("Up")

        if area_ratio > 1.25: dir_parts.append("Approaching Camera")
        elif area_ratio < 0.75: dir_parts.append("Moving Away From Camera")

        direction_desc = f"Moving {' '.join(dir_parts)}" if dir_parts else "Stationary / In-Place"

        movements.append({
            "entity": pid,
            "type": "Person",
            "trajectory": direction_desc,
            "start_time": first_ts,
            "end_time": last_ts,
            "detection_count": len(instances)
        })

    # --- 2. Spatial Relationship Extraction ---
    for frame in frame_analyses:
        ts = frame["timestamp_seconds"]
        objects = frame.get("objects", [])
        faces = frame.get("faces", [])

        # Person-to-Object Overlap / Proximity
        for face in faces:
            pid = face.get("local_person_id", "Person")
            fb = face.get("bounding_box")
            if not fb: continue

            for obj in objects:
                oname = obj.get("name")
                ob = obj.get("bbox")
                if not ob or oname == "person": continue

                # Expand face box to cover upper body & hands region
                expanded_face = [fb[0] - 60, fb[1] - 30, fb[2] + 60, fb[3] + 220]
                
                # Intersection check
                ix1 = max(expanded_face[0], ob[0])
                iy1 = max(expanded_face[1], ob[1])
                ix2 = min(expanded_face[2], ob[2])
                iy2 = min(expanded_face[3], ob[3])

                if ix2 > ix1 and iy2 > iy1:
                    relationships.append({
                        "subject": pid,
                        "relation": "interacting_with",
                        "object": oname,
                        "timestamp_seconds": ts
                    })

        # Person-to-Person Proximity
        for i in range(len(faces)):
            for j in range(i + 1, len(faces)):
                p1 = faces[i].get("local_person_id", f"Person_{i+1}")
                p2 = faces[j].get("local_person_id", f"Person_{j+1}")
                if p1 != p2:
                    relationships.append({
                        "subject": p1,
                        "relation": "near",
                        "object": p2,
                        "timestamp_seconds": ts
                    })

    return movements, relationships


def aggregate_video_metadata(video_path, frame_analyses, video_info, uploaded_by, source):
    raw_faces = [face for frame in frame_analyses for face in frame["faces"]]
    tracked_faces, tracked_persons = track_video_faces(raw_faces)
    movements, relationships = compute_spatial_movement_and_relationships(frame_analyses, tracked_faces)
    all_emotions = [emo for frame in frame_analyses for emo in frame["emotions"]]

    # Run Audio Extraction & Speech Transcription on Video Track
    audio_data = {}
    try:
        from extractors.audio import process_audio_file
        audio_data = process_audio_file(video_path)
    except Exception as err:
        print(f"[video_pipeline] Warning: Audio processing on video track failed ({err}).")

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
        if norm > 0:
            avg_vec = avg_vec / norm
        scene_averaged_embedding = avg_vec.tolist()
    else:
        scene_averaged_embedding = representative_frame.get("embedding") if representative_frame else None

    now = datetime.now(timezone.utc).isoformat()
    file_size = os.path.getsize(video_path) if os.path.exists(video_path) else 0
    captured_at = (
        datetime.fromtimestamp(os.path.getmtime(video_path), tz=timezone.utc).isoformat()
        if os.path.exists(video_path)
        else now
    )

    document = {
        "file_name": os.path.basename(video_path),
        "file_path": os.path.abspath(video_path) if os.path.exists(video_path) else video_path,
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
        "frames": [
            {
                "frame_number": f["frame_number"],
                "timestamp_seconds": f["timestamp_seconds"],
                "start_time": f.get("start_time", f["timestamp_seconds"]),
                "end_time": f.get("end_time", f["timestamp_seconds"]),
                "duration_seconds": f.get("duration_seconds", 0.0),
                "scene_cluster_size": f.get("scene_cluster_size", 1),
                "caption": f["caption"],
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

    return document, representative_frame, scene_averaged_embedding


# =====================================================
# STEP F: End-to-End Orchestration
# =====================================================

def process_video(video_path, uploaded_by="Spoorthy", source="Local Upload",
                   sample_interval_seconds=DEFAULT_SAMPLE_INTERVAL_SECONDS, frames_output_dir=None, keep_frames=False):
    print(f"\n=== Processing video {video_path} ===")

    media_id, milvus_id = compute_media_id(video_path)
    output_dir = frames_output_dir or os.path.join(
        "frames", os.path.splitext(os.path.basename(video_path))[0]
    )

    sampled_frames, video_info = extract_frames(video_path, output_dir, sample_interval_seconds)

    if not sampled_frames:
        print("  No frames could be sampled from this video, skipping.")
        return None

    keyframes = deduplicate_candidate_frames(sampled_frames, DEDUP_SIMILARITY_THRESHOLD)

    frame_analyses = []
    for kf in keyframes:
        print(f"  Analyzing keyframe #{kf['frame_number']} (t={kf['timestamp_seconds']}s)...")
        frame_analyses.append(_process_frame(kf, media_id))

    document, representative_frame, scene_averaged_embedding = aggregate_video_metadata(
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
    print(f"  Stored Mongo doc for {document['file_name']} (media_id={media_id[:12]}..., {len(frame_analyses)} keyframes)")

    for idx, frame in enumerate(frame_analyses, start=1):
        if frame["embedding"] is None:
            continue

        frame_digest = hashlib.sha256(f"{media_id}_scene_{frame['frame_number']}".encode()).digest()
        frame_milvus_id = struct.unpack(">q", frame_digest[:8])[0] & 0x7FFFFFFFFFFFFFFF

        upsert_milvus_safe([{
            "id": frame_milvus_id,
            "vector": frame["embedding"],
            "media_id": media_id,
            "file_name": f"{document['file_name']}#scene{idx}_t{frame['timestamp_seconds']}s",
        }])

    if scene_averaged_embedding is not None:
        upsert_milvus_safe([{
            "id": milvus_id,
            "vector": scene_averaged_embedding,
            "media_id": media_id,
            "file_name": document["file_name"],
        }])
        print(f"  Stored representative video embedding in Milvus (id={milvus_id})")

    if not keep_frames:
        for frame_info in sampled_frames:
            try:
                os.remove(frame_info["frame_path"])
            except OSError:
                pass

    return document


def process_path(input_path, uploaded_by="Spoorthy", sample_interval_seconds=DEFAULT_SAMPLE_INTERVAL_SECONDS, keep_frames=False):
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
                    sample_interval_seconds=sample_interval_seconds, keep_frames=keep_frames
                )
                if doc:
                    results.append(doc)
            except Exception:
                print(f"Skipping {full_path} due to error:")
                traceback.print_exc()

    elif os.path.isfile(input_path):
        doc = process_video(
            input_path, uploaded_by=uploaded_by,
            sample_interval_seconds=sample_interval_seconds, keep_frames=keep_frames
        )
        if doc:
            results.append(doc)
    else:
        raise FileNotFoundError(f"No such file or directory: {input_path}")

    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run optimized video metadata pipeline.")
    parser.add_argument("--input", required=True, help="Path to video file or folder")
    parser.add_argument("--uploaded-by", default="Spoorthy", help="Owner/Uploader username")
    parser.add_argument("--sample-interval", type=float, default=DEFAULT_SAMPLE_INTERVAL_SECONDS,
                        help="Sample frame interval in seconds (default: 2.0)")
    parser.add_argument("--keep-frames", action="store_true", help="Keep extracted frame images")

    args = parser.parse_args()
    docs = process_path(
        args.input, uploaded_by=args.uploaded_by,
        sample_interval_seconds=args.sample_interval, keep_frames=args.keep_frames
    )
    print(f"\nDone. Processed {len(docs)} video(s).")