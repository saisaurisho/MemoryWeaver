import os
import sys

AI_DIR = os.path.dirname(os.path.abspath(__file__))
for d in [AI_DIR, os.path.join(AI_DIR, "core"), os.path.join(AI_DIR, "extractors"), os.path.join(AI_DIR, "pipelines"), os.path.join(AI_DIR, "models")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

from celery_app import celery_app

try:
    from pipelines.cluster import select_best_images
    from extractors.agent import analyze_image
    from core.mongo_client import fetch_album_media, save_image_metadata, update_memory_status, fetch_processed_image_ids
    from pipelines.video_tasks import process_video_from_url
except ImportError:
    from cluster import select_best_images
    from agent import analyze_image
    from mongo_client import fetch_album_media, save_image_metadata, update_memory_status, fetch_processed_image_ids
    from video_tasks import process_video_from_url


@celery_app.task(name="process_album", bind=True, max_retries=2)
def process_album(self, memory_id):
    """
    Stage 1: dedup + keep top 2/5 per cluster for images -> saved to UniquePics
    Stage 2: full multimodal extraction on selected images -> ImageMetadata
    Stage 3: frame extraction & visual analysis on videos -> ImageMetadata
    """
    try:
        print(f"\n==================================================")
        print(f"[process_album] Starting AI pipeline for memory_id={memory_id}")
        print(f"==================================================")
        
        # 1. Transition to Processing state
        update_memory_status(memory_id, "Processing")

        # 2. Fetch full media list for this memory
        album_name, user_id, mem_space_id, all_media = fetch_album_media(memory_id)
        
        image_items = []
        video_items = []

        for item in all_media:
            res_type = item.get("resourceType", "")
            mime_type = item.get("mimeType", "")
            url = item.get("url", "")
            if res_type == "video" or mime_type.startswith("video/") or any(url.lower().endswith(ext) for ext in [".mp4", ".mov", ".avi", ".mkv", ".webm"]):
                video_items.append(item)
            else:
                image_items.append(item)

        print(f"[process_album] Media split: {len(image_items)} image(s), {len(video_items)} video(s)")

        # 3. Stage 1: Deduplication and best image selection
        selected_images = []
        if len(image_items) > 0:
            result = select_best_images(memory_id)
            selected_images = result.get("images", [])
            print(f"[process_album] Stage 1 complete. {len(selected_images)} / {len(image_items)} images selected for deep analysis.")
        
        # 4. Transition to GeneratingPreviews state (Multimodal Analysis)
        update_memory_status(memory_id, "GeneratingPreviews")

        processed_images = 0
        total_images = len(selected_images)

        # Check existing processed image IDs to avoid redundant re-processing
        existing_processed_ids = fetch_processed_image_ids(memory_id)
        if len(existing_processed_ids) > 0:
            print(f"[process_album] Found {len(existing_processed_ids)} already-processed images in MongoDB for {memory_id}.")

        # Stage 2: Deep multimodal extraction for selected images
        for idx, item in enumerate(selected_images, start=1):
            image_id = item["id"]
            image_url = item["path"]

            if image_id in existing_processed_ids:
                print(f"[process_album] Skipping image {idx}/{total_images} ({image_id}) - metadata already saved!")
                processed_images += 1
                continue

            print(f"[process_album] Analyzing image {idx}/{total_images}: {image_id}")
            try:
                metadata = analyze_image(image_url)
                save_image_metadata(user_id, memory_id, image_id, image_url, metadata)
                processed_images += 1
                print(f"[process_album] Metadata successfully saved for {image_id} ({idx}/{total_images})")
            except Exception as e:
                print(f"[process_album] Metadata extraction failed for {image_id}: {e}")

        # Stage 3: Frame extraction and analysis for videos
        processed_videos = 0
        total_videos = len(video_items)

        for idx, video_item in enumerate(video_items, start=1):
            video_id = video_item["id"]
            print(f"[process_album] Processing video {idx}/{total_videos}: {video_id}")
            try:
                process_video_from_url(video_item, memory_id, user_id)
                processed_videos += 1
                print(f"[process_album] Video processing complete for {video_id} ({idx}/{total_videos})")
            except Exception as e:
                print(f"[process_album] Video processing failed for {video_id}: {e}")

        # 5. Transition to BuildingTimeline state
        update_memory_status(memory_id, "BuildingTimeline")
        print(f"[process_album] AI extraction complete. {processed_images} images and {processed_videos} videos processed.")
        
        # 6. Transition to Ready state
        update_memory_status(memory_id, "Ready")
        print(f"[process_album] Memory {memory_id} successfully marked Ready.")
        
        return {
            "memory_id": memory_id,
            "processed_images": processed_images,
            "processed_videos": processed_videos,
        }

    except Exception as exc:
        print(f"[process_album] FATAL error for {memory_id}: {exc}")
        try:
            update_memory_status(memory_id, "Failed", str(exc))
        except Exception as e:
            print(f"[process_album] Failed to report failure status to MongoDB: {e}")
        raise self.retry(exc=exc, countdown=30)