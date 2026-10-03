import numpy as np
if not hasattr(np, "long"):
    np.long = int
if not hasattr(np, "ulong"):
    np.ulong = int

import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
_AI_DIR = os.path.dirname(_HERE)
for _p in [_HERE, _AI_DIR]:
    if os.path.isdir(_p) and _p not in sys.path:
        sys.path.insert(0, _p)

from celery_app import celery_app
from MemoryRAG.agent import memory_rag_agent
from core.db import get_mongo_db

try:
    from generator.video_composer import compile_video_journal
except ImportError:
    from AI.generator.video_composer import compile_video_journal

try:
    from MemoryRAG.arrange_narration_images import get_narration_agent_output, arrange_images_chronologically
except ImportError:
    from AI.MemoryRAG.arrange_narration_images import get_narration_agent_output, arrange_images_chronologically


def _fetch_album_media_items(album_id):
    """Fetch photos and media items from MongoDB for a given album_id (checks uniquepics first, then memories)."""
    if not album_id:
        return []
    try:
        from bson import ObjectId

        db = get_mongo_db()
        filter_query = {}
        try:
            filter_query["_id"] = ObjectId(str(album_id))
        except Exception:
            filter_query["_id"] = str(album_id)

        # 1. Check uniquepics collection by _id or by matching albumName (from memories)
        album_doc = db["uniquepics"].find_one(filter_query)
        if not album_doc:
            mem_doc = db["memories"].find_one(filter_query)
            if mem_doc and mem_doc.get("title"):
                album_doc = db["uniquepics"].find_one({"albumName": mem_doc.get("title")})

        if album_doc:
            album_title = album_doc.get("albumName") or "Memory Album"
            album_date = album_doc.get("createdAt") or ""
            images = album_doc.get("images") or []

            items = []
            for img in images:
                if not isinstance(img, dict):
                    continue
                url = img.get("path") or img.get("url")
                if not url:
                    continue
                cap = img.get("caption") or img.get("description")
                if isinstance(cap, dict):
                    cap = cap.get("caption", "")
                
                img_meta = db["imagemetadatas"].find_one({"url": url})
                emb = None
                if img_meta:
                    if not cap or str(cap).endswith((".jpg", ".png", ".jpeg")):
                        meta_cap = img_meta.get("caption")
                        if isinstance(meta_cap, dict):
                            meta_cap = meta_cap.get("caption", "")
                        if meta_cap and isinstance(meta_cap, str):
                            cap = meta_cap
                    clip_data = img_meta.get("clip")
                    if isinstance(clip_data, dict):
                        emb = clip_data.get("embedding")
                    elif isinstance(clip_data, list):
                        emb = clip_data

                img_date = None
                if img_meta:
                    img_date = img_meta.get("capturedAt") or img_meta.get("timestamp") or img_meta.get("createdAt")
                if not img_date:
                    img_date = img.get("capturedAt") or img.get("date") or album_date

                items.append({
                    "title": album_title,
                    "snippet": cap or f"Photo from {album_title}",
                    "date": str(img_date) if img_date else "",
                    "timestamp": str(img_date) if img_date else "",
                    "location": img.get("locationName") or "",
                    "url": url,
                    "embedding": emb,
                })
            if items:
                return items

        # 2. Fallback check in memories collection only if uniquepics has 0 items
        doc = db["memories"].find_one(filter_query)
        if doc:
            album_title = doc.get("title") or "Memory Album"
            album_date = doc.get("dateFormatted") or ""
            album_loc = doc.get("location") or ""
            media_list = doc.get("media") or []

            items = []
            for m in media_list:
                if not isinstance(m, dict):
                    continue
                url = m.get("url") or m.get("path") or m.get("thumbnailUrl")
                if not url:
                    continue
                cap = m.get("caption") or doc.get("description")
                if isinstance(cap, dict):
                    cap = cap.get("caption", "")
                img_meta = db["imagemetadatas"].find_one({"url": url})
                emb = None
                if img_meta:
                    if not cap or str(cap).endswith((".jpg", ".png", ".jpeg")):
                        meta_cap = img_meta.get("caption")
                        if isinstance(meta_cap, dict):
                            meta_cap = meta_cap.get("caption", "")
                        if meta_cap and isinstance(meta_cap, str):
                            cap = meta_cap
                    clip_data = img_meta.get("clip")
                    if isinstance(clip_data, dict):
                        emb = clip_data.get("embedding")
                    elif isinstance(clip_data, list):
                        emb = clip_data
                items.append({
                    "title": album_title,
                    "snippet": cap or f"Photo from {album_title}",
                    "date": m.get("capturedAt") or album_date,
                    "location": m.get("locationName") or album_loc,
                    "url": url,
                    "embedding": emb,
                })
            return items

        return []
    except Exception as err:
        print(f"[VideoJournal Task] Failed to fetch album media for '{album_id}': {err}")
        return []


@celery_app.task(name="tasks.video_journal_tasks.generate_video_journal", bind=True)
def generate_video_journal(self, prompt, user_id, mem_space_id, album_id=None, allow_lower_threshold=False, target_duration=30, style="nostalgic"):
    """
    Celery task for the Video Journal Pipeline.
    Routed specifically to 'video_journal_queue'.

    Pipeline Stages:
    1. Prompt Enhancement & Dual RAG Retrieval (with Album Scoping)
    2. Video Journal Synthesis & Motion Rendering
    """
    print(f"[VideoJournal Task] Starting video journal generation for user={user_id}, mem_space={mem_space_id}, album_id={album_id}, allow_lower_threshold={allow_lower_threshold}, target_duration={target_duration}, style={style}")
    self.update_state(state="PROGRESS", meta={"stage": "prompt_enhancement_and_rag", "progress": 25})

    # Stage 1: Prompt Enhancement & Dual Vector RAG Retrieval
    rag_result = memory_rag_agent(
        user_prompt=prompt,
        user_id=str(user_id),
        mem_space_id=str(mem_space_id),
        top_k=10,
    )

    image_results = rag_result.get("image_results", [])
    document_results = rag_result.get("document_results", [])
    kg_results = rag_result.get("knowledge_graph_results", {})
    kg_media = kg_results.get("media_results", [])

    # Merge Knowledge Graph retrieved media items at the TOP of image_results
    if kg_media:
        print(f"[VideoJournal Task] Knowledge Graph retrieval provided {len(kg_media)} entity-matched media items.")
        kg_urls = set()
        merged_kg_results = []
        for kg_item in kg_media:
            kg_url = kg_item.get("url") or kg_item.get("fileName") or kg_item.get("mediaId")
            if kg_url and kg_url not in kg_urls:
                kg_urls.add(kg_url)
                merged_kg_results.append({
                    "id": kg_item.get("id") or kg_item.get("mediaId"),
                    "imageId": kg_item.get("mediaId") or kg_item.get("id"),
                    "url": kg_url,
                    "caption": kg_item.get("caption"),
                    "location": kg_item.get("location"),
                    "snippet": kg_item.get("snippet") or kg_item.get("caption"),
                    "timestamp": kg_item.get("timestamp") or kg_item.get("capturedAt") or "",
                    "date": kg_item.get("date") or kg_item.get("capturedAt") or "",
                    "people": kg_item.get("people", []),
                    "score": float(kg_item.get("score") or kg_item.get("graphScore") or 15.0),
                    "source": "knowledge_graph"
                })
        # Add remaining vector search results that aren't already in kg_media
        for img in image_results:
            u = img.get("url") or img.get("path")
            if u and u not in kg_urls:
                merged_kg_results.append(img)
        image_results = merged_kg_results

    # Fetch photos directly from named Memory Album if album_id is specified (using uniquepics deduplicated schema)
    album_items = _fetch_album_media_items(album_id) if album_id else []
    if album_items:
        print(f"[VideoJournal Task] Fetched {len(album_items)} unique media items from album '{album_id}' (uniquepics schema)")

    self.update_state(
        state="PROGRESS",
        meta={
            "stage": "rag_retrieval_complete",
            "progress": 50,
            "image_count": len(image_results) + len(album_items),
            "doc_count": len(document_results),
        },
    )

    print(
        f"[VideoJournal Task] RAG Stage finished. Refined prompt: '{rag_result.get('refined_prompt')}', "
        f"Retrieved {len(image_results)} images ({len(kg_media)} from Knowledge Graph), {len(album_items)} album photos, {len(document_results)} docs."
    )

    # Stage 2: Video Journal Synthesis & Assembly
    self.update_state(state="PROGRESS", meta={"stage": "rendering_video_journal", "progress": 75})

    out_dir = os.path.join(_AI_DIR, "assets", "video_journals")
    os.makedirs(out_dir, exist_ok=True)
    task_id = self.request.id or "standalone"
    output_path = os.path.join(out_dir, f"video_journal_{task_id}.mp4")

    import json

    duration_val = float(target_duration or 30)
    # Required count for duration: e.g. 15s -> 4 images, 30s -> 6 images, 60s -> 10 images
    required_count = max(4, min(10, int(duration_val / 5)))

    # If album photos exist and prompt specifies sub-query, rank album photos by prompt relevance
    high_scoring_items = []
    if album_items and prompt:
        import re
        stop_words = {"create", "video", "journal", "from", "for", "with", "my", "me", "and", "the", "albums", "album", "pics", "photos", "show", "make"}
        kw_list = [w.lower() for w in prompt.split() if len(w) > 2 and w.lower() not in stop_words]

        def _score_album_item(item):
            text = (str(item.get("snippet") or "") + " " + str(item.get("title") or "")).lower()
            score = 0
            for kw in kw_list:
                if re.search(r'\b' + re.escape(kw) + r'\b', text):
                    score += 10
                if kw in {"team", "friends", "group", "classmates", "colleagues", "guys", "office"}:
                    if any(re.search(r'\b' + syn + r'\b', text) for syn in ["group", "people", "friends", "team", "together", "students", "guys", "colleagues", "office"]):
                        score += 50
                    if any(re.search(r'\b' + syn + r'\b', text) for syn in ["brother", "sister", "couple", "solo"]):
                        score -= 30
                if kw in {"sister", "sibling", "family"}:
                    if any(re.search(r'\b' + syn + r'\b', text) for syn in ["sister", "sibling", "family", "woman", "girl"]):
                        score += 50
                if kw in {"brother"}:
                    if any(re.search(r'\b' + syn + r'\b', text) for syn in ["brother", "sibling", "man", "boy"]):
                        score += 50
            return score

        album_items = sorted(album_items, key=_score_album_item, reverse=True)
        high_scoring_items = [it for it in album_items if _score_album_item(it) >= 10]

    # Collect all items genuinely relevant to the prompt
    prompt_relevant_items = []
    seen_urls = set()

    # 1. Knowledge Graph entity matches (photos where Surya or the requested person directly appears)
    for it in image_results:
        if it.get("source") == "knowledge_graph":
            u = it.get("url")
            if u and u not in seen_urls:
                seen_urls.add(u)
                prompt_relevant_items.append(it)

    # 2. High-scoring album items (scored >= 10 on prompt keywords / synonyms)
    for it in high_scoring_items:
        u = it.get("url")
        if u and u not in seen_urls:
            seen_urls.add(u)
            prompt_relevant_items.append(it)

    # 3. Only if NO Knowledge Graph entity was matched, consider high-confidence vector matches
    has_kg_target = len([it for it in image_results if it.get("source") == "knowledge_graph"]) > 0
    if not has_kg_target:
        for it in image_results:
            u = it.get("url")
            score = it.get("score", 0.0)
            if u and u not in seen_urls and score >= 0.28:
                seen_urls.add(u)
                prompt_relevant_items.append(it)

    # Sort prompt_relevant_items descending by score so the most relevant photos ALWAYS come first!
    prompt_relevant_items.sort(key=lambda x: x.get("score", 0.0), reverse=True)

    matching_count = len(prompt_relevant_items)
    print(f"[VideoJournal Task] Evaluated prompt relevance: {matching_count} relevant photos found vs {required_count} needed for {int(duration_val)}s video (allow_lower_threshold={allow_lower_threshold}).")

    # If matching photos are fewer than required and user hasn't explicitly allowed other images:
    # HALT and ask for user permission instead of adding unrelated photos!
    if matching_count < required_count and not allow_lower_threshold:
        print(f"[VideoJournal Task] Insufficient matching items ({matching_count} < {required_count} needed). Requesting user permission...")
        insufficient_res = {
            "status": "insufficient_data",
            "found_count": matching_count,
            "required_count": required_count,
            "target_duration": int(duration_val),
            "style": style,
            "message": f"Only {matching_count} photos found matching '{prompt}' ({required_count} needed for a {int(duration_val)}s video journal). Would you like to continue by including other photos from your album, or cancel?",
            "task_id": task_id,
            "album_id": album_id,
            "prompt": prompt,
        }
        status_file = os.path.join(out_dir, f"status_{task_id}.json")
        try:
            with open(status_file, "w", encoding="utf-8") as sf:
                json.dump(insufficient_res, sf)
        except Exception as sf_err:
            print(f"[VideoJournal Task] Failed to write status file: {sf_err}")
        return insufficient_res

    # When allow_lower_threshold is True OR matching_count >= required_count:
    # Use prompt_relevant_items FIRST (most related photos at the very start of the video!)
    render_items = list(prompt_relevant_items)

    # If user explicitly allowed other images and we need more items to satisfy the duration,
    # fill remaining slots from album_items
    if allow_lower_threshold and len(render_items) < required_count:
        for a in album_items:
            u = a.get("url")
            if u and u not in seen_urls:
                seen_urls.add(u)
                render_items.append(a)
                if len(render_items) >= required_count:
                    break

    if not render_items:
        print(f"[VideoJournal Task] No direct vector/album items matched. Fetching user's uploaded images as fallback...")
        try:
            db = get_mongo_db()
            user_filter = [str(user_id)]
            try:
                from bson import ObjectId
                user_filter.append(ObjectId(str(user_id)))
            except Exception:
                pass

            user_imgs = list(db["imagemetadatas"].find({"userId": {"$in": user_filter}}).limit(10))
            if not user_imgs:
                user_imgs = list(db["imagemetadatas"].find({}).limit(10))

            for doc in user_imgs:
                url = doc.get("url")
                if url:
                    cap = doc.get("caption")
                    if isinstance(cap, dict):
                        cap = cap.get("caption", "")
                    render_items.append({
                        "title": prompt[:40],
                        "snippet": cap or prompt,
                        "date": "Memory Highlight",
                        "location": "",
                        "url": url,
                    })
        except Exception as fallback_err:
            print(f"[VideoJournal Task] User image fallback error: {fallback_err}")

    if not render_items:
        # Fallback placeholder item only if 0 images exist in database
        render_items = [{
            "title": prompt[:40],
            "snippet": rag_result.get("refined_prompt") or prompt,
            "date": "MemoryWeaver Journal",
            "location": "",
            "url": "",
        }]

    # Stage 2: Story Agent & Chronological Timeline Arrangement
    self.update_state(state="PROGRESS", meta={"stage": "story_and_timeline_agent", "progress": 65})
    print(f"[VideoJournal Task] Integrating {len(render_items)} retrieved memories with LLM Story Agent & arrange_narration_images...")

    story_title = f"Story of: {prompt}"
    story_narration = ""
    scenes = []

    try:
        # Step 2: Call LLM Story Agent to generate narrative and scene timestamps
        story_output = get_narration_agent_output(prompt, render_items)
        story_title = story_output.get("title") or story_title
        story_narration = story_output.get("narration") or ""
        scenes = story_output.get("scenes") or []
        print(f"[VideoJournal Task] Story Agent Title: '{story_title}'")
        print(f"[VideoJournal Task] Story Agent Narration: '{story_narration[:120]}...'")

        # Step 3: Arrange images chronologically according to the narration timeline
        retrieval_order = [
            {
                "id": str(it.get("image_id") or it.get("imageId") or it.get("id") or (it.get("url") or "")[-20:]),
                "source": it.get("source") or "album_retrieval",
                "timestamp": str(it.get("timestamp") or it.get("date") or "N/A"),
                "score": it.get("score"),
                "caption": (it.get("caption") or it.get("snippet") or "")[:40],
            }
            for it in render_items
        ]

        arranged_items = arrange_images_chronologically(story_output, render_items)
        order_changed = False
        arranged_order = []
        if arranged_items:
            arranged_order = [
                {
                    "id": str(it.get("image_id") or it.get("imageId") or it.get("id") or (it.get("url") or "")[-20:]),
                    "source": it.get("source") or "album_retrieval",
                    "timestamp": str(it.get("original_timestamp") or it.get("timestamp") or "N/A"),
                    "arrival_time": it.get("video_arrival_time"),
                    "duration": it.get("duration"),
                    "caption": (it.get("caption") or it.get("snippet") or "")[:40],
                }
                for it in arranged_items
            ]
            order_changed = [x["id"] for x in retrieval_order] != [x["id"] for x in arranged_order]

            print("\n" + "=" * 80)
            print("[VideoJournal Task] DUAL HYBRID RETRIEVAL (KG + RAG) & PHOTO ORDERING VERIFICATION:")
            print("  1. INITIAL RETRIEVAL ORDER (ordered by Knowledge Graph / Vector score):")
            for i, it in enumerate(retrieval_order, 1):
                src = it.get('source', 'vector_search')
                print(f"     #{i}. [{it['id']}] [{src}] score={it.get('score')} | time={it['timestamp']} | \"{it['caption']}\"")
            print("  2. CHRONOLOGICAL STORY ORDER (ordered along narrative timeline):")
            for i, it in enumerate(arranged_order, 1):
                src = it.get('source', 'vector_search')
                print(f"     #{i}. [{it['id']}] [{src}] arrival={it['arrival_time']} | time={it['timestamp']} | \"{it['caption']}\"")
            print(f"  --> Order Re-arranged Chronologically: {'YES (order changed)' if order_changed else 'NO (already in chronological order)'}")
            print("=" * 80 + "\n")

            render_items = arranged_items
        else:
            print(f"[VideoJournal Task] Chronological timeline returned empty, proceeding with original retrieved items.")
    except Exception as story_err:
        print(f"[VideoJournal Task] Story / Timeline Agent fallback notice: {story_err}")

    # Stage 3: Video Journal Synthesis & Motion Rendering
    self.update_state(state="PROGRESS", meta={"stage": "rendering_video_journal", "progress": 85})

    video_meta = {}
    try:
        video_meta = compile_video_journal(
            image_items=render_items,
            output_path=output_path,
            target_duration=duration_val,
            style=style,
        )
        self.update_state(state="PROGRESS", meta={"stage": "video_rendered", "progress": 100})
    except Exception as err:
        print(f"[VideoJournal Task] Video rendering error: {err}")

    completed_res = {
        "status": "completed",
        "stage": "video_journal_rendered",
        "user_prompt": prompt,
        "refined_prompt": rag_result.get("refined_prompt"),
        "story_title": story_title,
        "story_narration": story_narration,
        "scenes": scenes,
        "image_count": len(render_items),
        "doc_count": len(document_results),
        "video_output_path": video_meta.get("output_path") or output_path,
        "video_duration": video_meta.get("duration_seconds", 0),
        "slide_count": video_meta.get("slide_count", 0),
        "album_id": album_id,
        "order_verification": {
            "order_rearranged": order_changed,
            "retrieval_order": retrieval_order,
            "arranged_order": arranged_order,
        },
        "timeline": [
            {
                "sequence_number": it.get("sequence_number", idx + 1),
                "image_id": it.get("image_id") or it.get("imageId"),
                "url": it.get("url"),
                "caption": it.get("caption") or it.get("snippet"),
                "arrival_time": it.get("video_arrival_time"),
                "duration": it.get("duration"),
            }
            for idx, it in enumerate(render_items)
        ]
    }
    status_file = os.path.join(out_dir, f"status_{task_id}.json")
    try:
        with open(status_file, "w", encoding="utf-8") as sf:
            json.dump(completed_res, sf)
    except Exception:
        pass
    return completed_res


