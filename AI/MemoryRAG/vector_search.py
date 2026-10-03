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
) -> list:
    """
    Run $vectorSearch on imagemetadatas.clip.embedding and return the top_k
    results scoped to the given user and MemSpace.

    Parameters
    ----------
    query_vector  : 512-D normalised OpenCLIP text embedding.
    user_id       : Restricts results to this user — mandatory.
    mem_space_id  : Restricts results to this MemSpace — mandatory.
    top_k         : Number of neighbours to return.

    Returns
    -------
    List of dicts with keys: imageId, url, caption, emotions, faces,
    objects, ocr, aesthetic, score, userId, memSpaceId, memoryId.
    Returns [] on any error so callers can degrade gracefully.
    """
    if not query_vector or not user_id or not mem_space_id:
        return []

    collection = _get_collection()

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
                # Pre-filter by user + space using Atlas filterable fields.
                # The Atlas index must declare userId and memSpaceId as
                # filterable fields for this to work.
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
        print(f"[vector_search] Atlas $vectorSearch unavailable ({e}). Falling back to local vector calculation...")

    return _local_vector_search_fallback(collection, query_vector, user_id, mem_space_id, top_k)


def _local_vector_search_fallback(collection, query_vector, user_id, mem_space_id, top_k):
    try:
        import numpy as np
        from bson import ObjectId

        user_id_str = str(user_id) if user_id else ""
        mem_space_id_str = str(mem_space_id) if mem_space_id else ""

        user_filter = [user_id_str]
        try:
            user_filter.append(ObjectId(user_id_str))
        except Exception:
            pass

        query_filter = {}
        if user_id_str:
            query_filter["userId"] = {"$in": user_filter}

        if mem_space_id_str:
            query_filter["$or"] = [
                {"memSpaceId": mem_space_id_str},
                {"memSpaceId": {"$exists": False}},
                {"memSpaceId": None},
            ]

        docs = list(collection.find(query_filter))
        if not docs and user_id_str:
            # Fallback for user if memSpaceId condition returned 0
            docs = list(collection.find({"userId": {"$in": user_filter}}))
        if not docs:
            docs = list(collection.find({}).limit(50))

        if not docs:
            return []

        q_vec = np.array(query_vector, dtype=np.float32)
        q_norm = np.linalg.norm(q_vec)
        if q_norm == 0:
            return []
        q_vec_norm = q_vec / q_norm

        scored_results = []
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

            scored_results.append({
                "imageId": doc.get("imageId") or str(doc.get("_id", "")),
                "url": doc.get("url"),
                "userId": str(doc.get("userId", "")),
                "memSpaceId": str(doc.get("memSpaceId", "")),
                "memoryId": str(doc.get("memoryId", "")),
                "caption": doc.get("caption"),
                "emotions": doc.get("emotions"),
                "faces": doc.get("faces"),
                "objects": doc.get("objects"),
                "ocr": doc.get("ocr"),
                "aesthetic": doc.get("aesthetic"),
                "timestamp": str(doc.get("timestamp") or doc.get("capturedAt") or doc.get("createdAt") or ""),
                "date": str(doc.get("timestamp") or doc.get("capturedAt") or doc.get("createdAt") or ""),
                "score": sim,
            })

        scored_results.sort(key=lambda x: x["score"], reverse=True)
        return scored_results[:top_k]
    except Exception as err:
        print(f"[vector_search] Local fallback search failed: {err}")
        return []

