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

load_dotenv()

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
    except Exception as e:
        print(f"[vector_search] Atlas $vectorSearch failed: {e}")
        return []

    return results
