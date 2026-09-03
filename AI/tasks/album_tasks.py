"""Celery task modules."""

from celery_app import celery_app

from core.mongo_client import (
    fetch_album_media,
    fetch_processed_image_ids,
    save_image_metadata,
    update_memory_status,
)
from extractors.agent import analyze_image
from pipelines.cluster import select_best_images
from pipelines.video_tasks import process_video_from_url


@celery_app.task(name="process_album", bind=True, max_retries=2)
def process_album(self, memory_id):
    try:
        update_memory_status(memory_id, "Processing")
        _album_name, user_id, _mem_space_id, all_media = fetch_album_media(memory_id)

        image_items = []
        video_items = []
        for item in all_media:
            res_type = item.get("resourceType", "")
            mime_type = item.get("mimeType", "")
            url = item.get("url", "")
            if mime_type.startswith("application/") or mime_type.startswith("text/") or res_type == "raw":
                continue
            if res_type == "video" or mime_type.startswith("video/") or any(
                url.lower().endswith(ext) for ext in [".mp4", ".mov", ".avi", ".mkv", ".webm"]
            ):
                video_items.append(item)
            else:
                image_items.append(item)

        selected_images = select_best_images(memory_id).get("images", []) if image_items else []
        update_memory_status(memory_id, "GeneratingPreviews")

        processed_images = 0
        existing_processed_ids = fetch_processed_image_ids(memory_id)
        for item in selected_images:
            try:
                if item["id"] in existing_processed_ids:
                    processed_images += 1
                    continue
                metadata = analyze_image(item["path"])
                save_image_metadata(user_id, memory_id, item["id"], item["path"], metadata)
                processed_images += 1
            except Exception as error:
                print(f"[process_album] Metadata extraction failed: {error}")

        processed_videos = 0
        for video_item in video_items:
            try:
                process_video_from_url(video_item, memory_id, user_id)
                processed_videos += 1
            except Exception as error:
                print(f"[process_album] Video processing failed: {error}")

        update_memory_status(memory_id, "BuildingTimeline")
        update_memory_status(memory_id, "Ready")
        return {
            "memory_id": memory_id,
            "processed_images": processed_images,
            "processed_videos": processed_videos,
        }
    except Exception as error:
        try:
            update_memory_status(memory_id, "Failed", str(error))
        except Exception as status_error:
            print(f"[process_album] Failed to report failure status: {status_error}")
        raise self.retry(exc=error, countdown=30)
