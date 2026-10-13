import os
import sys

# Path resolution to support both direct execution and package imports
_HERE = os.path.dirname(os.path.abspath(__file__))
_AI_DIR = os.path.dirname(_HERE)
for _p in [_HERE, _AI_DIR]:
    if os.path.isdir(_p) and _p not in sys.path:
        sys.path.insert(0, _p)

try:
    from prompt_refiner import refine_prompt
    from query_embedding import generate_query_embedding
    from vector_search import search_similar_images
except ImportError:
    from AI.MemoryRAG.prompt_refiner import refine_prompt
    from AI.MemoryRAG.query_embedding import generate_query_embedding
    from AI.MemoryRAG.vector_search import search_similar_images

import requests


def memory_rag_agent(user_prompt: str, user_id: str = "", mem_space_id: str = "", top_k: int = 5, album_names: list = None) -> dict:
    """
    MemoryRAG Agent

    Takes a user's natural-language memory request,
    refines it via LLM prompt enhancement, converts it into OpenCLIP 512D embeddings,
    retrieves relevant images (MongoDB vector search) and documents (Milvus Lite),
    and returns a structured multi-modal RAG result.
    """
    if not user_prompt or not user_prompt.strip():
        return {
            "user_prompt": user_prompt,
            "refined_prompt": "",
            "query_embedding_dimension": 0,
            "image_results": [],
            "document_results": [],
        }

    # 1. Refine the user's prompt using Llama 3 / Ollama
    try:
        refined_prompt = refine_prompt(user_prompt)
    except Exception as e:
        print(f"[MemoryRAG Agent] Prompt refinement fallback: {e}")
        refined_prompt = user_prompt.strip()

    # 2. Convert refined prompt into OpenCLIP 512D embedding
    query_vector = []
    try:
        query_vector = generate_query_embedding(refined_prompt)
    except Exception as e:
        print(f"[MemoryRAG Agent] Query embedding failed: {e}")

    import re
    quoted_albums = re.findall(r"['\"â€˜â€œ]([^'\"â€™â€]+)['\"â€™â€]", user_prompt or "")
    mentioned_albums = [a.strip() for a in quoted_albums if a.strip()]
    if album_names:
        for an in album_names:
            if an and str(an).strip() and str(an).strip() not in mentioned_albums:
                mentioned_albums.append(str(an).strip())

    # 3. Retrieve relevant images (MongoDB Atlas or local cosine similarity fallback)
    image_results = []
    image_retrieval_status = "skipped" if not query_vector else "empty"
    image_retrieval_error = None
    if query_vector:
        try:
            image_results = search_similar_images(
                query_vector=query_vector,
                user_id=user_id,
                mem_space_id=mem_space_id,
                top_k=top_k,
                album_names=mentioned_albums,
            )
            image_retrieval_status = "ok" if image_results else "empty"
        except Exception as e:
            image_retrieval_status = "error"
            image_retrieval_error = str(e)
            print(f"[MemoryRAG Agent] Image vector search error: {e}")

    # 4. Retrieve relevant document chunks (Milvus Lite)
    document_results = []
    document_retrieval_status = "unavailable" if not user_id or not mem_space_id else "ok"
    document_retrieval_error = None
    if user_id and mem_space_id:
        try:
            trigger_url = os.environ.get("PYTHON_TRIGGER_URL", "http://127.0.0.1:6001").rstrip("/")
            service_key = os.environ.get("SERVICE_API_KEY")
            headers = {"Content-Type": "application/json"}
            if service_key:
                headers["X-Service-Key"] = service_key
            response = requests.post(
                f"{trigger_url}/retrieve/documents",
                json={"query": refined_prompt, "user_id": user_id, "mem_space_id": mem_space_id, "limit": top_k},
                headers=headers,
                timeout=60,
            )
            response.raise_for_status()
            document_results = response.json().get("results", [])
        except Exception as e:
            document_retrieval_status = "error"
            document_retrieval_error = str(e)
            print(f"[MemoryRAG Agent] Document vector search error: {e}")

    # 5. Retrieve Knowledge Graph subgraph & media (Neo4j Cypher Traversal & MongoDB Fallback)
    knowledge_graph_results = {"nodes": [], "relationships": [], "media_results": []}
    try:
        try:
            from graph_retrieval import retrieve_knowledge_graph
        except ImportError:
            from AI.MemoryRAG.graph_retrieval import retrieve_knowledge_graph

        # Pass user_prompt (preserving exact quoted album names) alongside refined terms
        kg_query = f"{user_prompt} {refined_prompt}".strip() if refined_prompt != user_prompt else user_prompt
        knowledge_graph_results = retrieve_knowledge_graph(
            query_text=kg_query,
            user_id=user_id,
            mem_space_id=mem_space_id,
            top_k=top_k,
            album_names=mentioned_albums,
        )
    except Exception as e:
        print(f"[MemoryRAG Agent] Knowledge Graph retrieval error: {e}")

    return {
        "user_prompt": user_prompt,
        "refined_prompt": refined_prompt,
        "query_embedding_dimension": len(query_vector),
        "image_results": image_results,
        "document_results": document_results,
        "image_retrieval_status": image_retrieval_status,
        "image_retrieval_error": image_retrieval_error,
        "document_retrieval_status": document_retrieval_status,
        "document_retrieval_error": document_retrieval_error,
        "knowledge_graph_results": knowledge_graph_results,
    }


# Test the agent standalone
if __name__ == "__main__":
    user_prompt = input("Enter your memory request: ")
    test_user_id = input("Enter user ID (optional): ").strip()
    test_space_id = input("Enter memSpace ID (optional): ").strip()

    response = memory_rag_agent(user_prompt, user_id=test_user_id, mem_space_id=test_space_id)

    print("\nOriginal Prompt:")
    print(response["user_prompt"])

    print("\nRefined Prompt:")
    print(response["refined_prompt"])

    print("\nQuery Embedding Dimension:", response["query_embedding_dimension"])

    print(f"\nTop Image Matches ({len(response['image_results'])}):\n")
    for i, result in enumerate(response["image_results"], 1):
        print(f"--- Image Result {i} ---")
        print("Image ID:", result.get("imageId"))
        print("URL:", result.get("url"))
        print("Caption:", result.get("caption"))
        print("Score:", result.get("score"))
        print()

    print(f"\nTop Document Matches ({len(response['document_results'])}):\n")
    for i, doc in enumerate(response["document_results"], 1):
        print(f"--- Document Result {i} ---")
        print("Document ID:", doc.get("document_id"))
        print("Chunk:", doc.get("chunk_index"))
        print("Snippet:", doc.get("text"))
        print("Score:", doc.get("score"))
        print()
