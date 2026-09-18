from prompt_refiner import refine_prompt
from query_embedding import generate_query_embedding
from vector_search import search_similar_images


def memory_rag_agent(user_prompt, top_k=5):
    """
    MemoryRAG Agent

    Takes a user's natural-language memory request,
    refines it, converts it into a CLIP embedding,
    retrieves relevant memories from MongoDB,
    and returns the results.
    """

    # 1. Refine the user's prompt using Llama 3
    refined_prompt = refine_prompt(user_prompt)

    # 2. Convert refined prompt into CLIP 512D embedding
    query_vector = generate_query_embedding(refined_prompt)

    # 3. Retrieve relevant images from MongoDB
    results = search_similar_images(
        query_vector,
        top_k=top_k
    )

    # 4. Return structured result
    return {
        "user_prompt": user_prompt,
        "refined_prompt": refined_prompt,
        "query_embedding_dimension": len(query_vector),
        "results": results
    }


# Test the agent
if __name__ == "__main__":

    user_prompt = input("Enter your memory request: ")

    response = memory_rag_agent(user_prompt)

    print("\nOriginal Prompt:")
    print(response["user_prompt"])

    print("\nRefined Prompt:")
    print(response["refined_prompt"])

    print("\nQuery Embedding Dimension:")
    print(response["query_embedding_dimension"])

    print("\nTop Matching Memories:\n")

    for i, result in enumerate(response["results"], 1):
        print(f"--- Result {i} ---")
        print("Image ID:", result.get("imageId"))
        print("URL:", result.get("url"))
        print("Caption:", result.get("caption"))
        print("Score:", result.get("score"))
        print()