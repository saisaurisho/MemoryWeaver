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
from services.video_journal_sources import memory_lookup_filter, extract_source_memory_media

try:
    from generator.video_composer import compile_video_journal
except ImportError:
    from AI.generator.video_composer import compile_video_journal

try:
    from MemoryRAG.arrange_narration_images import get_narration_agent_output, arrange_images_chronologically
except ImportError:
    from AI.MemoryRAG.arrange_narration_images import get_narration_agent_output, arrange_images_chronologically


def _fetch_album_media_items(album_id=None, prompt=None, memory_refs=None, user_id=None, mem_space_id=None):
    """
    Fetch photos and media items from MongoDB for given album_id(s) and/or album titles mentioned in prompt.
    Checks uniquepics first (deduplicated), then memories collection.
    Guarantees balanced retrieval across all mentioned albums.
    """
    candidate_ids = []
    if album_id:
        if isinstance(album_id, str):
            candidate_ids.extend([s.strip() for s in album_id.split(",") if s.strip()])
        elif isinstance(album_id, (list, tuple, set)):
            candidate_ids.extend([str(s).strip() for s in album_id if s])
        else:
            candidate_ids.append(str(album_id))

    # Worker-side source lookups must revalidate every ID against the owner and
    # MemSpace supplied by the authenticated Express journal record.
    if candidate_ids:
        try:
            from bson import ObjectId
            db = get_mongo_db()
            refs_by_id = {
                str(ref.get("memory_id")): ref
                for ref in (memory_refs or [])
                if isinstance(ref, dict) and ref.get("memory_id")
            }
            safe_items = []
            for memory_id in dict.fromkeys(candidate_ids):
                ref = refs_by_id.get(str(memory_id)) or {
                    "user_id": user_id,
                    "mem_space_id": mem_space_id,
                }
                owner_id = ref.get("user_id")
                source_space_id = ref.get("mem_space_id")
                if not owner_id or not source_space_id:
                    continue
                object_id = ObjectId(str(memory_id)) if ObjectId.is_valid(str(memory_id)) else str(memory_id)
                memory = db["memories"].find_one(memory_lookup_filter(
                    memory_id, owner_id, source_space_id, object_id
                ))
                if memory:
                    safe_items.extend(extract_source_memory_media(memory))
            return safe_items
        except Exception as err:
            print(f"[VideoJournal Task] Scoped source-media lookup failed: {err}")
            return []

    return []

def _retrieve_continuous_video_clips(user_id, mem_space_id, prompt, album_id=None, memory_refs=None, min_clip_duration=2.0):
    """
    Scans video frames in MongoDB (videoframes + framemetadatas collections) for the user.
    Finds frames relevant to the user prompt, detects contiguous temporal clusters,
    and returns clip descriptors for sequences contributing to >= min_clip_duration (default 2.0s).
    Supports multiple album_ids and prompt-mentioned albums.
    """
    if not user_id or not prompt:
        return []

    try:
        import re
        from bson import ObjectId

        db = get_mongo_db()
        vf_col = db["videoframes"]
        fm_col = db["framemetadatas"]

        candidate_album_ids = []
        if album_id:
            if isinstance(album_id, str):
                candidate_album_ids.extend([s.strip() for s in album_id.split(",") if s.strip()])
            elif isinstance(album_id, (list, tuple, set)):
                candidate_album_ids.extend([str(s).strip() for s in album_id if s])
            else:
                candidate_album_ids.append(str(album_id))

        refs_by_id = {
            str(ref.get("memory_id")): ref
            for ref in (memory_refs or [])
            if isinstance(ref, dict) and ref.get("memory_id")
        }
        source_memories = {}
        source_scopes = {}
        candidate_videos = []
        for memory_id in dict.fromkeys(candidate_album_ids):
            ref = refs_by_id.get(str(memory_id)) or {
                "user_id": user_id,
                "mem_space_id": mem_space_id,
            }
            owner_id = ref.get("user_id")
            source_space_id = ref.get("mem_space_id")
            if not owner_id or not source_space_id or not ObjectId.is_valid(str(memory_id)):
                continue
            memory_oid = ObjectId(str(memory_id))
            mem_doc = db["memories"].find_one(memory_lookup_filter(
                memory_id, owner_id, source_space_id, memory_oid
            ))
            if not mem_doc:
                continue
            source_memories[str(memory_id)] = mem_doc
            source_scopes[str(memory_id)] = (str(owner_id), str(source_space_id))
            space_oid = ObjectId(str(source_space_id)) if ObjectId.is_valid(str(source_space_id)) else source_space_id
            owner_values = [str(owner_id)]
            if ObjectId.is_valid(str(owner_id)):
                owner_values.append(ObjectId(str(owner_id)))
            candidate_videos.extend(vf_col.find({
                "albumId": {"$in": [str(memory_id), memory_oid]},
                "userId": {"$in": owner_values},
                "memSpaceId": {"$in": [str(source_space_id), space_oid]},
            }))

        # Fallback check in memories collection if no videoframes doc exists yet for album
        if not candidate_videos:
            for memory_id, mem_doc in source_memories.items():
                source_owner_id, source_space_id = source_scopes[memory_id]
                for media in mem_doc.get("media", []):
                    if media.get("resourceType") == "video" or any(str(media.get("url", "")).lower().endswith(ext) for ext in [".mp4", ".mov", ".avi", ".webm"]):
                        candidate_videos.append({
                            "_id": media.get("id"),
                            "videoId": media.get("id"),
                            "videoUrl": media.get("url"),
                            "albumTitle": mem_doc.get("title", ""),
                            "durationSeconds": media.get("duration"),
                            "userId": source_owner_id,
                            "memSpaceId": source_space_id,
                        })

        if not candidate_videos:
            return []

        stop_words = {"create", "video", "journal", "from", "for", "with", "my", "me", "and", "the", "albums", "album", "pics", "photos", "show", "make", "clips", "clip"}
        kw_list = [w.lower() for w in re.split(r"\W+", prompt) if len(w) > 2 and w.lower() not in stop_words]

        clips_found = []

        for vf in candidate_videos:
            v_id = vf.get("videoId") or str(vf.get("_id", ""))
            v_url = vf.get("videoUrl") or vf.get("url")
            v_title = vf.get("albumTitle") or "Video Highlight"
            v_duration = float(vf.get("durationSeconds") or 60.0)

            # Query keyframes for this video, ordered chronologically
            frame_query = {
                "$and": [
                    {"$or": [{"videoId": v_id}, {"videoFramesId": vf.get("_id")}]},
                    {"userId": vf.get("userId", str(user_id))},
                    {"memSpaceId": vf.get("memSpaceId", str(mem_space_id))},
                ]
            }
            keyframes = list(fm_col.find(frame_query).sort("timestampSeconds", 1))

            if not keyframes:
                # If no individual keyframe docs, but video title or prompt matches:
                title_match = any(kw in v_title.lower() for kw in kw_list) if kw_list else True
                if title_match and v_duration >= min_clip_duration:
                    clip_len = min(v_duration, min_clip_duration + 1.0)
                    clips_found.append({
                        "type": "video_clip",
                        "media_type": "video_clip",
                        "id": f"{v_id}_clip_0_{int(clip_len)}",
                        "videoId": v_id,
                        "url": v_url,
                        "video_url": v_url,
                        "start_time": 0.0,
                        "end_time": clip_len,
                        "duration": clip_len,
                        "title": v_title,
                        "caption": f"Clip from {v_title}",
                        "snippet": f"Video clip from {v_title}",
                        "date": str(vf.get("createdAt") or ""),
                        "location": "",
                        "score": 35.0,
                        "source": "video_clip_retrieval",
                    })
                continue

            # Score each keyframe against the prompt
            matching_frames = []
            for kf in keyframes:
                cap_text = (str(kf.get("caption") or "") + " " + str(kf.get("interFrameScenario") or "")).lower()
                obj_text = " ".join([str(o.get("name", "")).lower() for o in kf.get("objects", [])])
                face_text = " ".join([str(f.get("personLabel", "")).lower() for f in kf.get("faces", [])])
                ocr_text = " ".join([str(t).lower() for t in kf.get("ocrText", [])])
                full_frame_text = f"{cap_text} {obj_text} {face_text} {ocr_text}"

                frame_score = 0
                for kw in kw_list:
                    if re.search(r"\b" + re.escape(kw) + r"\b", full_frame_text):
                        frame_score += 15
                    if kw in {"team", "friends", "group", "classmates", "colleagues", "guys"}:
                        if any(re.search(r"\b" + s + r"\b", full_frame_text) for s in ["group", "people", "friends", "team", "together", "students"]):
                            frame_score += 30
                    if kw in {"sister", "sibling", "family"}:
                        if any(re.search(r"\b" + s + r"\b", full_frame_text) for s in ["sister", "sibling", "family", "woman", "girl"]):
                            frame_score += 30
                    if kw in {"brother"}:
                        if any(re.search(r"\b" + s + r"\b", full_frame_text) for s in ["brother", "sibling", "man", "boy"]):
                            frame_score += 30

                # Also give baseline score if prompt is general or matched whole album
                if not kw_list:
                    frame_score = 10

                if frame_score > 0:
                    kf_start = float(kf.get("startTime", kf.get("timestampSeconds", 0.0)))
                    kf_dur = float(kf.get("durationSeconds", 0.5))
                    kf_end = float(kf.get("endTime", kf_start + kf_dur))
                    if kf_end <= kf_start:
                        kf_end = kf_start + max(0.5, kf_dur)

                    matching_frames.append({
                        "frame": kf,
                        "timestamp": float(kf.get("timestampSeconds", kf_start)),
                        "start_t": kf_start,
                        "end_t": kf_end,
                        "score": frame_score,
                    })

            if not matching_frames:
                continue

            # Group continuous frames where time gap between consecutive frames <= 1.5 seconds
            clusters = []
            curr_cluster = [matching_frames[0]]
            for mf in matching_frames[1:]:
                if (mf["start_t"] - curr_cluster[-1]["end_t"]) <= 1.5:
                    curr_cluster.append(mf)
                else:
                    clusters.append(curr_cluster)
                    curr_cluster = [mf]
            if curr_cluster:
                clusters.append(curr_cluster)

            # Evaluate each cluster: must contribute to >= min_clip_duration (default 2.0s)
            for clust in clusters:
                clust_start = min(m["start_t"] for m in clust)
                clust_end = max(m["end_t"] for m in clust)
                span = clust_end - clust_start
                avg_score = sum(m["score"] for m in clust) / len(clust)

                if span >= min_clip_duration:
                    start_t = max(0.0, clust_start)
                    end_t = min(v_duration, clust_end)
                elif (span + 1.0) >= min_clip_duration:
                    pad = (min_clip_duration - span) / 2.0
                    start_t = max(0.0, clust_start - pad)
                    end_t = min(v_duration, clust_end + pad)
                else:
                    continue  # Under 2.0 seconds requirement

                best_cap = clust[0]["frame"].get("caption") or f"Moment from {v_title}"
                clips_found.append({
                    "type": "video_clip",
                    "media_type": "video_clip",
                    "id": f"{v_id}_clip_{int(start_t*10)}_{int(end_t*10)}",
                    "videoId": v_id,
                    "url": v_url,
                    "video_url": v_url,
                    "start_time": round(start_t, 2),
                    "end_time": round(end_t, 2),
                    "duration": round(end_t - start_t, 2),
                    "title": v_title,
                    "caption": best_cap,
                    "snippet": f"Video clip ({round(start_t, 1)}s - {round(end_t, 1)}s): {best_cap}",
                    "date": str(clust[0]["frame"].get("createdAt") or ""),
                    "location": "",
                    "score": avg_score + 25.0,  # Dynamic video moments get prioritized
                    "source": "video_clip_retrieval",
                })

        return clips_found
    except Exception as err:
        print(f"[VideoJournal Task] Error retrieving video clips: {err}")
        return []


@celery_app.task(name="tasks.video_journal_tasks.generate_video_journal", bind=True)
def generate_video_journal(self, prompt, user_id, mem_space_id, album_id=None, allow_lower_threshold=False, target_duration=30, style="nostalgic", memory_ids=None, memory_refs=None):
    """
    Celery task for the Video Journal Pipeline.
    Routed specifically to 'video_journal_queue'.

    Pipeline Stages:
    1. Prompt Enhancement & Dual RAG Retrieval (with Album Scoping)
    2. Video Journal Synthesis & Motion Rendering
    """
    print(f"[VideoJournal Task] Starting video journal generation for user={user_id}, mem_space={mem_space_id}, album_id={album_id}, allow_lower_threshold={allow_lower_threshold}, target_duration={target_duration}, style={style}")
    self.update_state(state="PROGRESS", meta={"stage": "prompt_enhancement_and_rag", "progress": 25})

    import json
    task_id = self.request.id or "standalone"
    status_dir = os.path.join(_AI_DIR, "assets", "video_journals")
    os.makedirs(status_dir, exist_ok=True)

    def write_failure(stage, reason):
        try:
            with open(os.path.join(status_dir, f"status_{task_id}.json"), "w", encoding="utf-8") as status_file:
                json.dump({"status": "failed", "stage": stage, "task_id": task_id, "message": str(reason)}, status_file)
        except Exception as status_error:
            print(f"[VideoJournal Task] Failed to write failure status: {status_error}")

    # Stage 1: Prompt Enhancement & Dual Vector RAG Retrieval
    import re
    quoted_titles = re.findall(r"['\"‘“]([^'\"’”]+)['\"’”]", prompt) if prompt else []
    db = get_mongo_db()
    source_memory_ids = list(dict.fromkeys(str(value) for value in (memory_ids or []) if value))
    source_memory_docs = []
    source_memory_items = []
    if source_memory_ids:
        from bson import ObjectId
        object_ids = [ObjectId(value) for value in source_memory_ids if ObjectId.is_valid(value)]
        if len(object_ids) != len(source_memory_ids):
            write_failure("source_memory_resolution", "A selected source memory ID is invalid")
            raise ValueError("A selected source memory ID is invalid")
        refs_by_id = {str(ref.get("memory_id")): ref for ref in (memory_refs or []) if isinstance(ref, dict) and ref.get("memory_id")}
        if memory_refs and set(refs_by_id) != set(source_memory_ids):
            write_failure("source_memory_resolution", "The authorized source memory list did not match the task memory IDs")
            raise ValueError("The authorized source memory list did not match the task memory IDs")
        for memory_id, object_id in zip(source_memory_ids, object_ids):
            ref = refs_by_id.get(memory_id) or {
                "user_id": str(user_id),
                "mem_space_id": str(mem_space_id),
            }
            # Each lookup is scoped by both its verified owner and MemSpace.
            doc = db["memories"].find_one(memory_lookup_filter(
                memory_id, ref.get("user_id") or user_id,
                ref.get("mem_space_id") or mem_space_id, object_id,
            ))
            if doc:
                source_memory_docs.append(doc)
        found_ids = {str(memory["_id"]) for memory in source_memory_docs}
        if found_ids != set(source_memory_ids):
            write_failure("source_memory_resolution", "A selected source memory is missing or outside this user and MemSpace")
            raise ValueError("A selected source memory is missing or outside this user and MemSpace")
        for memory in source_memory_docs:
            source_memory_items.extend(extract_source_memory_media(memory))
        if not source_memory_items:
            write_failure("source_media_resolution", "The selected source memories contain no usable media")
            raise ValueError("The selected source memories contain no usable media")
    candidate_album_ids = []
    if album_id:
        if isinstance(album_id, str):
            candidate_album_ids.extend([s.strip() for s in album_id.split(",") if s.strip()])
        elif isinstance(album_id, (list, tuple, set)):
            candidate_album_ids.extend([str(s).strip() for s in album_id if s])
        else:
            candidate_album_ids.append(str(album_id))
    for aid in candidate_album_ids:
        try:
            from bson import ObjectId
            m = db["memories"].find_one({"_id": ObjectId(aid) if ObjectId.is_valid(aid) else aid})
            if m and m.get("title") and m.get("title") not in quoted_titles:
                quoted_titles.append(m.get("title"))
            u = db["uniquepics"].find_one({"_id": ObjectId(aid) if ObjectId.is_valid(aid) else aid})
            if u and u.get("albumName") and u.get("albumName") not in quoted_titles:
                quoted_titles.append(u.get("albumName"))
        except Exception:
            pass

    try:
        rag_result = memory_rag_agent(
            user_prompt=prompt,
            user_id=str(user_id),
            mem_space_id=str(mem_space_id),
            top_k=10,
            album_names=quoted_titles if quoted_titles else None,
        )
    except Exception as retrieval_error:
        if not source_memory_items:
            write_failure("memory_retrieval", retrieval_error)
            raise
        print(f"[VideoJournal Task] RAG failed; using the explicitly selected, verified source memories: {retrieval_error}")
        rag_result = {
            "image_results": [], "document_results": [], "knowledge_graph_results": {},
            "refined_prompt": prompt, "image_retrieval_status": "failed",
            "image_retrieval_error": str(retrieval_error),
            "document_retrieval_status": "failed", "document_retrieval_error": str(retrieval_error),
        }

    image_results = rag_result.get("image_results", [])
    document_results = rag_result.get("document_results", [])
    kg_results = rag_result.get("knowledge_graph_results", {})
    kg_media = kg_results.get("media_results", [])
    image_results = source_memory_items + image_results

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

    # Fetch photos directly from named Memory Album(s) if album_id or prompt mentions are specified (using uniquepics deduplicated schema)
    album_items = _fetch_album_media_items(
        album_id=album_id,
        memory_refs=memory_refs,
        user_id=user_id,
        mem_space_id=mem_space_id,
    ) if album_id else []
    if album_items:
        print(f"[VideoJournal Task] Fetched {len(album_items)} unique media items from albums (uniquepics/memories schema)")

    # Retrieve continuous video clips (>= 2 seconds) matching the prompt from video keyframes
    continuous_video_clips = _retrieve_continuous_video_clips(
        user_id, mem_space_id, prompt, album_id=album_id, memory_refs=memory_refs, min_clip_duration=2.0
    )
    if continuous_video_clips:
        print(f"[VideoJournal Task] Retrieved {len(continuous_video_clips)} candidate video clip(s) (>= 2s) from video frames.")

    self.update_state(
        state="PROGRESS",
        meta={
            "stage": "rag_retrieval_complete",
            "progress": 50,
            "image_count": len(image_results) + len(album_items) + len(continuous_video_clips),
            "doc_count": len(document_results),
            "video_clip_count": len(continuous_video_clips),
        },
    )

    print(
        f"[VideoJournal Task] RAG Stage finished. Refined prompt: '{rag_result.get('refined_prompt')}', "
        f"Retrieved {len(image_results)} images ({len(kg_media)} from Knowledge Graph), {len(album_items)} album photos, {len(continuous_video_clips)} video clips, {len(document_results)} docs."
    )

    # Stage 2: Video Journal Synthesis & Assembly
    self.update_state(state="PROGRESS", meta={"stage": "rendering_video_journal", "progress": 75})

    out_dir = os.path.join(_AI_DIR, "assets", "video_journals")
    os.makedirs(out_dir, exist_ok=True)
    task_id = self.request.id or "standalone"
    output_path = os.path.join(out_dir, f"video_journal_{task_id}.mp4")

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

    # 0. Continuous video clips (>= 2s) matching the prompt
    for clip in continuous_video_clips:
        u = clip.get("id") or clip.get("url")
        if u and u not in seen_urls:
            seen_urls.add(u)
            prompt_relevant_items.append(clip)
            print(f"  [VideoJournal Task] Added continuous {clip.get('duration')}s video clip: '{clip.get('caption')}' (t={clip.get('start_time')}s..{clip.get('end_time')}s)")

    # 1. Knowledge Graph entity matches (photos where requested entities/albums directly appear)
    for it in source_memory_items:
        u = it.get("url")
        if u and u not in seen_urls:
            seen_urls.add(u)
            prompt_relevant_items.append(it)

    for it in image_results:
        if it.get("source") == "knowledge_graph":
            u = it.get("url")
            if u and u not in seen_urls:
                seen_urls.add(u)
                prompt_relevant_items.append(it)

    # 2. High-scoring album items, fairly interleaved across all albums
    album_buckets = {}
    for it in high_scoring_items:
        alb = it.get("title") or "default"
        album_buckets.setdefault(alb, []).append(it)

    interleaved_high_scoring = []
    max_b = max((len(b) for b in album_buckets.values()), default=0)
    for idx in range(max_b):
        for alb, b_items in album_buckets.items():
            if idx < len(b_items):
                interleaved_high_scoring.append(b_items[idx])

    for it in interleaved_high_scoring:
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

    # Deduplicate burst shots & diversify with MMR before counting matching items
    try:
        from MemoryRAG.image_deduplication import deduplicate_and_diversify_images
    except ImportError:
        try:
            from AI.MemoryRAG.image_deduplication import deduplicate_and_diversify_images
        except ImportError:
            deduplicate_and_diversify_images = None

    if deduplicate_and_diversify_images:
        prompt_relevant_items = deduplicate_and_diversify_images(
            items=prompt_relevant_items,
            target_count=max(required_count * 2, 12),
            similarity_threshold=0.88,
            burst_window_seconds=15.0,
            lambda_mmr=0.65,
        )

    # Run the existing Memory Selection Agent after MMR to cap the candidate set
    # and remove embedding-confirmed duplicates. Memories without embeddings stay
    # eligible; the earlier MMR and URL deduplication still protect those items.
    try:
        from MemoryRAG.memory_selection_agent import select_memories
    except ImportError:
        from AI.MemoryRAG.memory_selection_agent import select_memories
    prompt_relevant_items = select_memories(
        prompt_relevant_items,
        max_images=required_count,
    )
    print(f"[VideoJournal Task] Memory Selection Agent selected {len(prompt_relevant_items)} memories.")

    # Sort prompt_relevant_items descending by score so the most relevant photos ALWAYS come first!
    prompt_relevant_items.sort(key=lambda x: x.get("score", 0.0), reverse=True)

    matching_count = len(prompt_relevant_items)
    print(f"[VideoJournal Task] Evaluated prompt relevance after deduplication: {matching_count} unique relevant photos found vs {required_count} needed for {int(duration_val)}s video (allow_lower_threshold={allow_lower_threshold}).")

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
    # fill remaining slots from album_items, balancing across all albums
    if allow_lower_threshold and len(render_items) < required_count:
        remaining_buckets = {}
        for a in album_items:
            u = a.get("url")
            if u and u not in seen_urls:
                alb = a.get("title") or "default"
                remaining_buckets.setdefault(alb, []).append(a)

        max_rem = max((len(b) for b in remaining_buckets.values()), default=0)
        for idx in range(max_rem):
            for alb, r_items in remaining_buckets.items():
                if idx < len(r_items) and len(render_items) < required_count:
                    it = r_items[idx]
                    seen_urls.add(it.get("url"))
                    render_items.append(it)

    if deduplicate_and_diversify_images and len(render_items) > required_count:
        render_items = deduplicate_and_diversify_images(
            items=render_items,
            target_count=required_count,
            similarity_threshold=0.88,
            burst_window_seconds=15.0,
            lambda_mmr=0.65,
        )

    if not render_items:
        write_failure("media_selection", "No usable media matched the selected source memories")
        raise ValueError("No usable media matched the selected source memories; video was not rendered")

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
        if not os.path.isfile(output_path) or os.path.getsize(output_path) <= 0:
            raise RuntimeError("Video composer returned without creating a non-empty MP4")
        # Use decoded output metadata, not the requested target duration, as truth.
        import cv2
        capture = cv2.VideoCapture(output_path)
        try:
            if not capture.isOpened():
                raise RuntimeError("Rendered MP4 has no readable video stream")
            frame_count = int(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
            fps = float(capture.get(cv2.CAP_PROP_FPS) or 0)
            first_frame_ok, _ = capture.read()
            actual_duration = frame_count / fps if fps > 0 else 0
            if frame_count <= 0 or fps <= 0 or actual_duration <= 0 or not first_frame_ok:
                raise RuntimeError("Rendered MP4 has no decodable frames or valid duration")
            video_meta["duration_seconds"] = round(actual_duration, 2)
            video_meta["video_stream"] = True
            video_meta["frame_count"] = frame_count
        finally:
            capture.release()
        self.update_state(state="PROGRESS", meta={"stage": "video_rendered", "progress": 100})
    except Exception as err:
        print(f"[VideoJournal Task] Video rendering error: {err}")
        failed_res = {
            "status": "failed",
            "stage": "video_rendering",
            "task_id": task_id,
            "message": str(err),
        }
        status_file = os.path.join(out_dir, f"status_{task_id}.json")
        try:
            with open(status_file, "w", encoding="utf-8") as sf:
                json.dump(failed_res, sf)
        except Exception as status_err:
            print(f"[VideoJournal Task] Failed to write failure status: {status_err}")
        raise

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
        "retrieval_diagnostics": {
            "vector_status": rag_result.get("image_retrieval_status", "unknown"),
            "vector_error": rag_result.get("image_retrieval_error"),
            "milvus_status": rag_result.get("document_retrieval_status", "unknown"),
            "milvus_error": rag_result.get("document_retrieval_error"),
            "document_result_count": len(document_results),
            "knowledge_graph_result_count": len(kg_media),
            "image_result_count": len(image_results),
            "memory_selection_count": len(render_items),
        },
        "video_output_path": video_meta.get("output_path") or output_path,
        "video_duration": video_meta.get("duration_seconds", 0),
        "video_stream": bool(video_meta.get("video_stream")),
        "frame_count": int(video_meta.get("frame_count", 0)),
        "source_memory_ids": source_memory_ids,
        "source_memory_count": len(source_memory_docs),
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


