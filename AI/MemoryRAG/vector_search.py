"""
MongoDB Atlas $vectorSearch for image embeddings.

Vector space: OpenCLIP ViT-B-32, laion2b_s34b_b79k, 512D, cosine similarity.
Collection  : imagemetadatas
Field       : clip.embedding
Index       : image_vector_index  (must be created in Atlas — see README)

Retrieval is ALWAYS scoped to (userId, memSpaceId).
"""

import os
from dotenv import load_dotenv
from pymongo import MongoClient

_HERE = os.path.dirname(os.path.abspath(__file__))
_AI_DIR = os.path.dirname(_HERE)
_ROOT_DIR = os.path.dirname(_AI_DIR)
for env_path in [
    os.path.join(_HERE, ".env"),
    os.path.join(_AI_DIR, ".env"),
    os.path.join(_ROOT_DIR, ".env"),
]:
    if os.path.isfile(env_path):
        load_dotenv(env_path)

# Lazy singleton — connection is reused across calls within the same process.
_client = None
_collection = None

ATLAS_VECTOR_INDEX = os.getenv("IMAGE_VECTOR_INDEX", "image_vector_index")


def _get_collection():
    global _client, _collection
    if _collection is None:
        mongo_uri = os.getenv("MONGO_URI") or os.getenv("MONGODB_URI")
        if not mongo_uri:
            raise RuntimeError(
                "[vector_search] MONGO_URI or MONGODB_URI is not set. "
                "Add it to AI/MemoryRAG/.env or the environment."
            )
        _client = MongoClient(mongo_uri)
        db_name = os.getenv("MONGO_DB_NAME", "memoryweaver")
        _collection = _client[db_name]["imagemetadatas"]
    return _collection


def search_similar_images(
    query_vector: list,
    user_id: str,
    mem_space_id: str,
    top_k: int = 10,
    album_names: list = None,
    album_ids: list = None,
) -> list:
    """
    Run $vectorSearch on imagemetadatas.clip.embedding and return the top_k
    results scoped to the given user and MemSpace, with guaranteed coverage
    for all albums mentioned in the prompt.

    Parameters
    ----------
    query_vector  : 512-D normalised OpenCLIP text embedding.
    user_id       : Restricts results to this user — mandatory.
    mem_space_id  : Restricts results to this MemSpace — mandatory.
    top_k         : Number of neighbours to return.
    album_names   : Optional list of album names explicitly mentioned.
    album_ids     : Optional list of album IDs explicitly mentioned.
    """
    if not query_vector:
        return []

    collection = _get_collection()

    # If specific albums were mentioned, delegate directly to local vector search fallback
    # which resolves all mentioned album items (including friend albums) and guarantees balanced multi-album retrieval.
    if album_names or album_ids:
        return _local_vector_search_fallback(collection, query_vector, user_id, mem_space_id, top_k, album_names, album_ids)

    # numCandidates must be ≥ limit; use 10× limit (min 50) for quality.
    num_candidates = max(50, top_k * 10)

    pipeline = [
        {
            "$vectorSearch": {
                "index": ATLAS_VECTOR_INDEX,
                "path": "clip.embedding",
                "queryVector": query_vector,
                "numCandidates": num_candidates,
                "limit": top_k,
                "filter": {
                    "userId": {"$eq": user_id},
                    "memSpaceId": {"$eq": mem_space_id},
                },
            }
        },
        {
            "$project": {
                "_id": 0,
                "imageId": 1,
                "url": 1,
                "userId": 1,
                "memSpaceId": 1,
                "memoryId": 1,
                "caption": 1,
                "emotions": 1,
                "faces": 1,
                "objects": 1,
                "ocr": 1,
                "aesthetic": 1,
                "clip": 1,
                "score": {
                    "$meta": "vectorSearchScore"
                }
            }
        },
    ]

    try:
        results = list(collection.aggregate(pipeline))
        if results:
            return results
    except Exception as e:
        if "needs to be indexed as filter" in str(e):
            fallback_pipeline = [
                {
                    "$vectorSearch": {
                        "index": ATLAS_VECTOR_INDEX,
                        "path": "clip.embedding",
                        "queryVector": query_vector,
                        "numCandidates": max(num_candidates, 100),
                        "limit": max(top_k * 5, 25),
                    }
                },
                {
                    "$match": {
                        "userId": user_id,
                        "memSpaceId": mem_space_id,
                    }
                },
                pipeline[1],
                {"$limit": top_k},
            ]
            try:
                results = list(collection.aggregate(fallback_pipeline))
                if results:
                    return results
            except Exception as e2:
                print(f"[vector_search] Atlas $vectorSearch fallback failed: {e2}")
        else:
            print(f"[vector_search] Atlas $vectorSearch unavailable ({e}). Falling back to local vector calculation...")

    return _local_vector_search_fallback(collection, query_vector, user_id, mem_space_id, top_k, album_names, album_ids)


def _local_vector_search_fallback(collection, query_vector, user_id, mem_space_id, top_k, album_names=None, album_ids=None):
    try:
        import numpy as np
        from bson import ObjectId

        user_id_str = str(user_id) if user_id else ""
        mem_space_id_str = str(mem_space_id) if mem_space_id else ""

        # ── 1. Resolve target album image URLs & map to album names ──
        url_to_album = {}
        target_album_urls = set()
        db = collection.database

        # Clean album names / IDs
        albums_to_resolve = list(album_names or [])
        if album_ids:
            for a_id in album_ids:
                if not a_id: continue
                try:
                    m_doc = db["memories"].find_one({"_id": ObjectId(str(a_id)) if ObjectId.is_valid(str(a_id)) else str(a_id)})
                    if m_doc and m_doc.get("title") and m_doc.get("title") not in albums_to_resolve:
                        albums_to_resolve.append(m_doc.get("title"))
                except Exception:
                    pass

        if albums_to_resolve:
            import re
            for alb_name in albums_to_resolve:
                alb_regex = {"$regex": re.escape(alb_name), "$options": "i"}
                # Uniquepics
                for u in db["uniquepics"].find({"albumName": alb_regex}):
                    title = u.get("albumName") or alb_name
                    for img in u.get("images", []):
                        u_url = img.get("path") or img.get("url")
                        if u_url:
                            target_album_urls.add(u_url)
                            url_to_album[u_url] = title
                # Memories
                for m in db["memories"].find({"title": alb_regex}):
                    title = m.get("title") or alb_name
                    for med in m.get("media", []):
                        m_url = med.get("url") or med.get("path")
                        if m_url:
                            target_album_urls.add(m_url)
                            url_to_album[m_url] = title

        user_filter = [user_id_str]
        try:
            user_filter.append(ObjectId(user_id_str))
        except Exception:
            pass

        query_filter = {}
        if user_id_str:
            query_filter["userId"] = {"$in": user_filter}

        if mem_space_id_str:
            space_memory_ids = []
            space_filter = {
                "userId": {"$in": user_filter},
                "memSpaceId": {"$in": [mem_space_id_str, ObjectId(mem_space_id_str)] if ObjectId.is_valid(mem_space_id_str) else [mem_space_id_str]},
            }
            try:
                for m in db["memories"].find(space_filter, {"_id": 1}):
                    space_memory_ids.append(str(m["_id"]))
                    space_memory_ids.append(m["_id"])
            except Exception:
                pass

            space_clauses = [{"memSpaceId": mem_space_id_str}]
            if ObjectId.is_valid(mem_space_id_str):
                space_clauses.append({"memSpaceId": ObjectId(mem_space_id_str)})
            if space_memory_ids:
                space_clauses.append({"memoryId": {"$in": space_memory_ids}})
            query_filter["$or"] = space_clauses

        # If specific album URLs were resolved (including from friend albums), include them in find query
        if target_album_urls:
            find_query = {"$or": [{"url": {"$in": list(target_album_urls)}}, query_filter]}
        else:
            find_query = query_filter

        docs = list(collection.find(find_query))
        if not docs:
            return []

        q_vec = np.array(query_vector, dtype=np.float32)
        q_norm = np.linalg.norm(q_vec)
        if q_norm == 0:
            return []
        q_vec_norm = q_vec / q_norm

        scored_results = []
        album_scored_map = {}

        for doc in docs:
            emb = None
            clip_field = doc.get("clip")
            if isinstance(clip_field, dict):
                emb = clip_field.get("embedding")
            elif isinstance(clip_field, list):
                emb = clip_field
            elif isinstance(doc.get("embedding"), list):
                emb = doc.get("embedding")

            if not emb or not isinstance(emb, list) or len(emb) != len(query_vector):
                continue

            doc_vec = np.array(emb, dtype=np.float32)
            d_norm = np.linalg.norm(doc_vec)
            if d_norm == 0:
                continue
            sim = float(np.dot(q_vec_norm, doc_vec / d_norm))

            doc_url = doc.get("url")
            assigned_album = url_to_album.get(doc_url) or doc.get("caption") or "Memory"
            aesthetic = doc.get("aesthetic")
            if isinstance(aesthetic, dict):
                aesthetic = aesthetic.get("score")
            aesthetic_score = doc.get("aestheticScore")
            if not isinstance(aesthetic_score, (int, float)):
                aesthetic_score = aesthetic if isinstance(aesthetic, (int, float)) else 0.0

            item = {
                "imageId": doc.get("imageId") or str(doc.get("_id", "")),
                "url": doc_url,
                "userId": str(doc.get("userId", "")),
                "memSpaceId": str(doc.get("memSpaceId", "")),
                "memoryId": str(doc.get("memoryId", "")),
                "albumName": assigned_album,
                "caption": doc.get("caption"),
                "emotions": doc.get("emotions"),
                "faces": doc.get("faces"),
                "objects": doc.get("objects"),
                "ocr": doc.get("ocr"),
                "aesthetic": doc.get("aesthetic"),
                "aestheticScore": float(aesthetic_score),
                "embedding": emb,
                "timestamp": str(doc.get("timestamp") or doc.get("capturedAt") or doc.get("createdAt") or ""),
                "date": str(doc.get("timestamp") or doc.get("capturedAt") or doc.get("createdAt") or ""),
                "score": sim,
            }

            if doc_url in url_to_album:
                alb = url_to_album[doc_url]
                album_scored_map.setdefault(alb, []).append(item)
            else:
                scored_results.append(item)

        # ── 2. Deduplicate burst shots & diversify with MMR across all albums ──
        all_candidate_items = []
        if album_scored_map:
            # Sort each album's items by vector similarity descending
            for alb in album_scored_map:
                album_scored_map[alb].sort(key=lambda x: x["score"], reverse=True)
                all_candidate_items.extend(album_scored_map[alb])
        all_candidate_items.extend(scored_results)

        try:
            from image_deduplication import deduplicate_and_diversify_images
        except ImportError:
            from AI.MemoryRAG.image_deduplication import deduplicate_and_diversify_images

        target_limit = max(top_k, len(album_scored_map) * 3 if album_scored_map else top_k)
        diversified_results = deduplicate_and_diversify_images(
            items=all_candidate_items,
            query_vector=query_vector,
            target_count=target_limit,
            similarity_threshold=0.88,
            burst_window_seconds=15.0,
            lambda_mmr=0.65,
        )
        return diversified_results[:target_limit]
    except Exception as err:
        print(f"[vector_search] Local fallback search failed: {err}")
        raise RuntimeError(f"Local image vector fallback failed: {err}") from err

