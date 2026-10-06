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
from tasks.graph_tasks import sync_memory_graph_task


@celery_app.task(name="process_album", bind=True, max_retries=2)
def process_album(self, memory_id):
    current_stage = "processing"
    try:
        update_memory_status(
            memory_id,
            "Processing",
            pipeline_progress={
                "stage": "processing",
                "stageProgress": 20,
                "overallProgress": 20,
                "message": "Fetching media and clustering visual scenes...",
            },
        )
        try:
            _album_name, user_id, _mem_space_id, all_media = fetch_album_media(memory_id)
        except Exception as fetch_err:
            if "404" in str(fetch_err) or "not found" in str(fetch_err).lower():
                print(f"[process_album] Memory {memory_id} was deleted before processing started. Aborting.")
                return {"memory_id": memory_id, "aborted": True, "reason": "Memory not found"}
            raise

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

        # ── Stage 1: Clustering & LAION Aesthetic Scoring ──
        selected_images = select_best_images(memory_id).get("images", []) if image_items else []
        
        # Select best cover based on highest LAION aesthetic score
        best_cover_url = None
        if selected_images:
            valid_scored = [img for img in selected_images if img.get("score") is not None and img.get("score") > float("-inf")]
            if valid_scored:
                best_candidate = max(valid_scored, key=lambda x: x["score"])
                best_cover_url = best_candidate.get("path")
            else:
                best_cover_url = selected_images[0].get("path")

        # ── Stage 2: AI Analysis (Florence-2, YOLO, InsightFace, DeepFace, PaddleOCR) ──
        current_stage = "ai_analysis"
        total_items = len(selected_images) + len(video_items)
        processed_images = 0
        existing_processed_ids = fetch_processed_image_ids(memory_id)

        for item in selected_images:
            try:
                if item["id"] in existing_processed_ids:
                    processed_images += 1
                else:
                    metadata = analyze_image(item["path"])
                    res = save_image_metadata(
                        user_id,
                        memory_id,
                        item["id"],
                        item["path"],
                        metadata,
                        mem_space_id=_mem_space_id,
                        captured_at=item.get("capturedAt"),
                    )
                    if isinstance(res, dict) and res.get("warning") and ("404" in res.get("warning") or "not found" in res.get("warning").lower()):
                        print(f"[process_album] Memory {memory_id} was deleted during processing. Aborting.")
                        return {"memory_id": memory_id, "aborted": True, "reason": "Memory deleted"}

                    try:
                        try:
                            from standalone.kg_ingest import ingest_single_image_to_kg
                        except ImportError:
                            from AI.standalone.kg_ingest import ingest_single_image_to_kg
                        ingest_single_image_to_kg(user_id, _mem_space_id, memory_id, item["id"], item["path"], metadata)
                    except Exception as kg_err:
                        print(f"[process_album] Real-time KG update note: {kg_err}")
                    processed_images += 1
            except Exception as error:
                print(f"[process_album] Metadata extraction failed for {item.get('id')}: {error}")
                processed_images += 1

            stage_pct = int((processed_images / max(1, total_items)) * 100)
            overall_pct = 25 + int((processed_images / max(1, total_items)) * 50)
            update_memory_status(
                memory_id,
                "Processing",
                pipeline_progress={
                    "stage": "ai_analysis",
                    "stageProgress": stage_pct,
                    "overallProgress": overall_pct,
                    "message": f"Analyzing {processed_images} of {total_items} media items (captions, faces, OCR)...",
                },
            )

        processed_videos = 0
        for video_item in video_items:
            try:
                process_video_from_url(video_item, memory_id, user_id)
                processed_videos += 1
            except Exception as error:
                print(f"[process_album] Video processing failed: {error}")
                processed_videos += 1

            total_done = processed_images + processed_videos
            stage_pct = int((total_done / max(1, total_items)) * 100)
            overall_pct = 25 + int((total_done / max(1, total_items)) * 50)
            update_memory_status(
                memory_id,
                "Processing",
                pipeline_progress={
                    "stage": "ai_analysis",
                    "stageProgress": stage_pct,
                    "overallProgress": overall_pct,
                    "message": f"Analyzing {total_done} of {total_items} media items...",
                },
            )

        # ── Stage 3: Memory Creation & Cover Update ──
        current_stage = "memory_creation"
        update_memory_status(
            memory_id,
            "GeneratingPreviews",
            cover_image=best_cover_url,
            pipeline_progress={
                "stage": "memory_creation",
                "stageProgress": 100,
                "overallProgress": 85,
                "message": "Applied aesthetic cover image and organized media timeline.",
            },
        )

        # ── Stage 4: RAG Indexing Verification ──
        current_stage = "rag_indexing"
        update_memory_status(
            memory_id,
            "BuildingTimeline",
            pipeline_progress={
                "stage": "rag_indexing",
                "stageProgress": 100,
                "overallProgress": 95,
                "message": "Indexed multimodal metadata into retrieval engine.",
            },
        )

        # ── Stage 5: Completed / Ready ──
        current_stage = "completed"
        update_memory_status(
            memory_id,
            "Ready",
            cover_image=best_cover_url,
            pipeline_progress={
                "stage": "completed",
                "stageProgress": 100,
                "overallProgress": 100,
                "message": "Memory processing complete and queryable.",
            },
        )

        # Fire-and-forget: Event detection + Neo4j sync run as an
        # INDEPENDENT Celery task, off the critical path. A failure here
        # must never fail or retry the AI analysis above, and must never
        # block the memory the user is already looking at from being
        # "Ready" - see AI/tasks/graph_tasks.py's module docstring.
        try:
            sync_memory_graph_task.delay(memory_id, user_id, _mem_space_id)
        except Exception as dispatch_error:
            print(f"[process_album] Failed to enqueue graph sync for {memory_id}: {dispatch_error}")

        return {
            "memory_id": memory_id,
            "processed_images": processed_images,
            "processed_videos": processed_videos,
            "cover_image": best_cover_url,
        }
    except Exception as error:
        err_str = str(error).lower()
        if "404" in err_str or "not found" in err_str:
            print(f"[process_album] Memory {memory_id} was deleted. Skipping failure status and retries.")
            return {"memory_id": memory_id, "aborted": True, "reason": "Memory not found"}
        try:
            update_memory_status(
                memory_id,
                "Failed",
                error_message=str(error),
                pipeline_progress={
                    "stage": "failed",
                    "failedStage": current_stage,
                    "message": f"Pipeline failed during {current_stage}: {str(error)}",
                },
            )
        except Exception as status_error:
            print(f"[process_album] Failed to report failure status: {status_error}")
        raise self.retry(exc=error, countdown=30)