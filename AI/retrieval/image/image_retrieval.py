"""
Image retrieval adapter — MemoryRAG image semantic search.

Accepts a pre-refined query string, generates a compatible OpenCLIP
text embedding (ViT-B-32, laion2b_s34b_b79k — same checkpoint used to
embed images), and executes a MongoDB Atlas $vectorSearch against the
imagemetadatas collection.

Retrieval is strictly scoped to (user_id, mem_space_id).

The two vector spaces must never be mixed:

    Documents : all-MiniLM-L6-v2 → 384D → Milvus Lite
    Images    : OpenCLIP ViT-B-32/laion2b_s34b_b79k → 512D → MongoDB Atlas
"""

import os
import sys

# Ensure the AI root is on the path so sibling packages resolve correctly
# when this module is imported from trigger_service.py.
_HERE = os.path.dirname(os.path.abspath(__file__))
_AI_DIR = os.path.dirname(os.path.dirname(_HERE))  # retrieval/image → retrieval → AI
for _d in [_AI_DIR, os.path.join(_AI_DIR, "MemoryRAG")]:
    if os.path.isdir(_d) and _d not in sys.path:
        sys.path.insert(0, _d)

try:
    from MemoryRAG.query_embedding import generate_query_embedding
    from MemoryRAG.vector_search import search_similar_images
except ImportError:
    # Fallback: MemoryRAG already on sys.path (e.g. when run standalone)
    from query_embedding import generate_query_embedding
    from vector_search import search_similar_images


def retrieve_images(refined_query: str, user_id: str, mem_space_id: str, limit: int = 5) -> list:
    """
    Retrieve images semantically similar to *refined_query*.

    Parameters
    ----------
    refined_query  : Already-refined natural-language search string.
    user_id        : Owning user — enforced at the retrieval boundary.
    mem_space_id   : MemSpace scope — enforced at the retrieval boundary.
    limit          : Maximum number of results to return (default 5).

    Returns
    -------
    List of dicts containing image metadata and similarity score.
    Returns [] (not raises) on any failure so the caller can degrade gracefully.
    """
    if not refined_query or not user_id or not mem_space_id:
        return []

    try:
        query_vector = generate_query_embedding(refined_query)
    except Exception as e:
        print(f"[image_retrieval] Query embedding failed: {e}")
        return []

    try:
        results = search_similar_images(
            query_vector=query_vector,
            user_id=user_id,
            mem_space_id=mem_space_id,
            top_k=max(1, int(limit)),
        )
    except Exception as e:
        print(f"[image_retrieval] Atlas vector search failed: {e}")
        return []

    return results
