from celery_app import celery_app
from cluster import select_best_images
from agent import analyze_image
from mongo_client import save_image_metadata


@celery_app.task(name="process_album", bind=True, max_retries=2)
def process_album(self, memory_id):
    """
    Stage 1: dedup + keep top 2/5 per cluster -> saved to UniquePics
    Stage 2: full metadata extraction ONLY on selected images -> ImageMetadata
    """
    try:
        print(f"[process_album] Starting for memory_id={memory_id}")

        result = select_best_images(memory_id)
        selected_images = result["images"]
        user_id = result.get("userId")

        if not selected_images:
            print(f"[process_album] No images selected for {memory_id}")
            return {"memory_id": memory_id, "processed": 0}

        total = len(selected_images)
        print(f"[process_album] Stage 1 done. {total} images selected.")

        processed = 0
        for idx, item in enumerate(selected_images, start=1):
            image_id = item["id"]
            image_url = item["path"]

            print(f"[process_album] Processing image {idx}/{total}: {image_id}")

            try:
                metadata = analyze_image(image_url)
                save_image_metadata(user_id, memory_id, image_id, image_url, metadata)
                processed += 1
                print(f"[process_album] Metadata saved for {image_id} ({idx}/{total})")
            except Exception as e:
                print(f"[process_album] Metadata extraction failed for {image_id} ({idx}/{total}): {e}")

        print(f"[process_album] Done. {processed}/{total} processed.")
        return {"memory_id": memory_id, "processed": processed}

    except Exception as exc:
        print(f"[process_album] Failed for {memory_id}: {exc}")
        raise self.retry(exc=exc, countdown=30)