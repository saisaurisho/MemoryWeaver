from sklearn.metrics.pairwise import cosine_similarity


def select_memories(memories, max_images=6, similarity_threshold=0.90):
    """
    Select highly relevant and unique memories.

    memories:
        Retrieved memories from MemoryRAG.
        They should contain:
        - score
        - clip.embedding
        - metadata

    max_images:
        Maximum number of memories to select.

    similarity_threshold:
        Images above this image-to-image similarity
        are considered too similar/redundant.
    """

    selected = []

    for memory in memories:

        # Stop once we have enough images
        if len(selected) >= max_images:
            break

        current_embedding = memory["clip"]["embedding"]

        is_duplicate = False

        # Compare current image with already selected images
        for selected_memory in selected:

            selected_embedding = selected_memory["clip"]["embedding"]

            similarity = cosine_similarity(
                [current_embedding],
                [selected_embedding]
            )[0][0]

            if similarity >= similarity_threshold:
                is_duplicate = True
                break

        # Keep only non-redundant images
        if not is_duplicate:
            selected.append(memory)

    return selected


if __name__ == "__main__":

    from vector_search import search_similar_images
    from prompt_refiner import refine_prompt
    from query_embedding import generate_query_embedding

    user_prompt = input("Enter your memory request: ")

    refined_prompt = refine_prompt(user_prompt)

    query_vector = generate_query_embedding(refined_prompt)

    memories = search_similar_images(
        query_vector,
        top_k=10
    )

    selected = select_memories(
        memories,
        max_images=5
    )

    print("\nSelected Memories:\n")

    for i, memory in enumerate(selected, 1):

        print(f"--- Selected Image {i} ---")
        print("Image ID:", memory.get("imageId"))
        print("Score:", memory.get("score"))
        print("Caption:", memory.get("caption"))
        print()