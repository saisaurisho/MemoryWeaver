import os
import json
import math
import sys
from dotenv import load_dotenv

PIPELINES_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(PIPELINES_DIR)
for d in [AI_DIR, os.path.join(AI_DIR, "core"), os.path.join(AI_DIR, "extractors"), os.path.join(AI_DIR, "pipelines"), os.path.join(AI_DIR, "models")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

try:
    from core.mongo_client import save_uniquepics_result
    from pipelines.embed_cluster import generate_embeddings_for_album
    from extractors.aesthetic import calculate_aesthetic_score
except ImportError:
    from mongo_client import save_uniquepics_result
    from embed_cluster import generate_embeddings_for_album
    from aesthetic import calculate_aesthetic_score

load_dotenv()

# --------------------------------------------------
# CONFIG
# --------------------------------------------------

SIMILARITY_THRESHOLD = 0.9   # cosine similarity above this = "same kind of photo"
KEEP_FRACTION = 2 / 5        # 2/5th of each cluster kept


# --------------------------------------------------
# UNION-FIND
# --------------------------------------------------

class UnionFind:
    def __init__(self, n):
        self.parent = list(range(n))

    def find(self, x):
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def union(self, x, y):
        rx, ry = self.find(x), self.find(y)
        if rx != ry:
            self.parent[ry] = rx


def build_clusters(embeddings, threshold):
    n = len(embeddings)
    uf = UnionFind(n)

    sim_matrix = embeddings @ embeddings.T

    for i in range(n):
        for j in range(i + 1, n):
            if sim_matrix[i, j] >= threshold:
                uf.union(i, j)

    clusters = {}
    for i in range(n):
        root = uf.find(i)
        clusters.setdefault(root, []).append(i)

    return list(clusters.values())


# --------------------------------------------------
# MAIN
# --------------------------------------------------

def select_best_images(memory_id):

    album_name, user_id, mem_space_id, ids, urls, embeddings = generate_embeddings_for_album(memory_id)

    if len(ids) == 0:
        print("No images found for this album.")
        return {"albumName": album_name, "images": []}

    clusters = build_clusters(embeddings, SIMILARITY_THRESHOLD)

    print(f"Found {len(clusters)} clusters "
          f"(sizes: {[len(c) for c in clusters]})")

    selected = []

    for cluster_idx, indices in enumerate(clusters):

        scored = []
        for idx in indices:
            image_id = ids[idx]
            image_url = urls[idx]

            try:
                result = calculate_aesthetic_score(image_url)
                score = result["score"]
            except Exception as e:
                print(f"Aesthetic scoring failed for {image_id}: {e}")
                score = float("-inf")

            scored.append({
                "id": image_id,
                "path": image_url,
                "score": score,
                "cluster": cluster_idx,
            })

        scored.sort(key=lambda x: x["score"], reverse=True)

        keep_count = max(1, math.ceil(len(scored) * KEEP_FRACTION))
        keepers = scored[:keep_count]

        for item in keepers:
            item["isUnique"] = len(indices) == 1

        selected.extend(keepers)

        print(f"Cluster {cluster_idx}: {len(indices)} images -> kept {len(keepers)}")

    print(f"\nTotal selected: {len(selected)} / {len(ids)}")

    output = {
    "albumName": album_name,
    "userId": user_id,
    "memSpaceId": mem_space_id,
    "images": selected,
}

    try:
        base_ai_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        output_file = os.path.join(base_ai_dir, "assets", "uniquepics_output.json")
        with open(output_file, "w") as f:
            json.dump(output, f, indent=2)
        print(f"Saved: {output_file}")
    except Exception as debug_err:
        print(f"Skipped writing debug json: {debug_err}")
    save_uniquepics_result(user_id, mem_space_id, album_name, selected)
    print("Saved to UniquePics via API.")
    return output


if __name__ == "__main__":
    test_memory_id = os.environ.get("TEST_MEMORY_ID")

    if not test_memory_id:
        print("Set TEST_MEMORY_ID in your .env to test this script directly.")
    else:
        select_best_images(test_memory_id)
