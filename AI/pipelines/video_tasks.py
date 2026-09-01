import os
import sys
import shutil
import tempfile
import requests
import traceback

PIPELINES_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(PIPELINES_DIR)
for d in [AI_DIR, os.path.join(AI_DIR, "core"), os.path.join(AI_DIR, "extractors"), os.path.join(AI_DIR, "pipelines"), os.path.join(AI_DIR, "models")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

try:
    from pipelines.video_pipeline import extract_frames, _process_frame, aggregate_video_metadata
    from core.mongo_client import save_image_metadata
except ImportError:
    from video_pipeline import extract_frames, _process_frame, aggregate_video_metadata
    from mongo_client import save_image_metadata


def process_video_from_url(video_item, memory_id, user_id):
    """
    Downloads a video from Cloudinary to a temporary file,
    extracts representative frames, runs the multimodal extractors,
    aggregates frame-level metadata into video-level metadata,
    and persists the result to ImageMetadata via the internal API.
    """
    video_id = video_item["id"]
    video_url = video_item["url"]
    
    print(f"\n[video_tasks] Processing video {video_id} from {video_url}")
    
    temp_dir = tempfile.mkdtemp(prefix="mw_video_")
    temp_video_path = os.path.join(temp_dir, f"{video_id}.mp4")
    frames_dir = os.path.join(temp_dir, "frames")
    
    try:
        # 1. Download video stream into temp file
        print(f"[video_tasks] Downloading video stream for {video_id}...")
        with requests.get(video_url, stream=True, timeout=60) as r:
            r.raise_for_status()
            with open(temp_video_path, "wb") as f:
                for chunk in r.iter_content(chunk_size=65536):
                    f.write(chunk)
                    
        # 2. Extract representative frames
        print(f"[video_tasks] Extracting frames for {video_id}...")
        # Sample every 45 frames (roughly 1.5 seconds)
        sampled_frames, video_info = extract_frames(temp_video_path, frames_dir, frame_interval=45)
        
        if not sampled_frames:
            print(f"[video_tasks] No frames could be sampled for {video_id}")
            return None

        # 3. Analyze each sampled frame with vision pipeline
        frame_analyses = []
        for frame_info in sampled_frames:
            print(f"  [video_tasks] Analyzing frame #{frame_info['frame_number']}...")
            frame_analyses.append(_process_frame(frame_info, video_id))
            
        # 4. Aggregate frame results into video-level document
        document, representative_frame = aggregate_video_metadata(
            temp_video_path,
            frame_analyses,
            video_info,
            uploaded_by=user_id,
            source=video_item.get("source", "Video Upload")
        )
        
        # 5. Format payload matching ImageMetadata schema
        metadata_payload = {
            "caption": {"caption": document.get("caption", "")},
            "objects": {"objects": document.get("objects", []), "count": len(document.get("objects", []))},
            "faces": {"faces": document.get("faces", []), "face_count": document.get("face_count", 0)},
            "emotions": {"emotions": document.get("emotions", [])},
            "ocr": {"text": [{"text": t, "confidence": 1.0} for t in document.get("ocr_text", [])], "text_count": len(document.get("ocr_text", []))},
            "aesthetic": {"score": document.get("aesthetic_score")},
            "clip": representative_frame.get("embedding") if representative_frame else None,
            "videoInfo": video_info,
            "sampledFrameCount": len(frame_analyses),
            "frames": document.get("frames", []),
        }
        
        # 6. Persist to MongoDB via internal API
        save_image_metadata(user_id, memory_id, video_id, video_url, metadata_payload)
        print(f"[video_tasks] Video metadata successfully persisted for {video_id}")
        return metadata_payload

    except Exception as e:
        print(f"[video_tasks] Error processing video {video_id}: {e}")
        traceback.print_exc()
        raise e
    finally:
        # 7. Clean up temporary files
        try:
            shutil.rmtree(temp_dir, ignore_errors=True)
        except Exception:
            pass
