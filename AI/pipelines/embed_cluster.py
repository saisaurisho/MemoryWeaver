import os
import sys
import numpy as np
import torch
import open_clip
from dotenv import load_dotenv

PIPELINES_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(PIPELINES_DIR)
for d in [AI_DIR, os.path.join(AI_DIR, "core"), os.path.join(AI_DIR, "extractors"), os.path.join(AI_DIR, "pipelines"), os.path.join(AI_DIR, "models")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

try:
    from core.mongo_client import fetch_album_media
    from core.image_loader import load_image
except ImportError:
    from mongo_client import fetch_album_media
    from image_loader import load_image

load_dotenv()

# --------------------------------------------------
# 1. LOAD OPENCLIP MODEL (lazy singleton, reused across calls)
# --------------------------------------------------

_cluster_model = None
_cluster_preprocess = None


def _get_cluster_clip_model():
    global _cluster_model, _cluster_preprocess
    if _cluster_model is None:
        import open_clip
        print("Loading OpenCLIP Model for clustering (lazy)...")
        _cluster_model, _, _cluster_preprocess = open_clip.create_model_and_transforms(
            "ViT-B-32",
            pretrained="laion2b_s34b_b79k"
        )
        _cluster_model.eval()
        print("OpenCLIP Model for clustering loaded successfully!")
    return _cluster_model, _cluster_preprocess


# --------------------------------------------------
# 2. GENERATE EMBEDDINGS FOR ONE ALBUM
# --------------------------------------------------

def generate_embeddings_for_album(memory_id):
    """
    Fetches every image in the given album (memory_id) from the backend,
    downloads each one into memory from Cloudinary, and returns its CLIP
    embedding. No local disk writes.
    """
    model, preprocess = _get_cluster_clip_model()
    album_name, user_id, mem_space_id, images = fetch_album_media(memory_id)

    print(f"Fetched {len(images)} images for album '{album_name}'")

    embeddings = []
    ids = []
    urls = []

    for item in images:

        image_id = item["id"]
        image_url = item["url"]
        resource_type = item.get("resourceType", "")
        mime_type = item.get("mimeType", "")
        
        # Skip video items — they are handled by video_tasks.py
        if resource_type == "video" or mime_type.startswith("video/") or any(image_url.lower().endswith(ext) for ext in [".mp4", ".mov", ".avi", ".mkv", ".webm"]):
            print(f"Skipping video item in image clustering: {image_id}")
            continue

        try:
            image = load_image(image_url)
            image_tensor = preprocess(image).unsqueeze(0)

            with torch.no_grad():
                embedding = model.encode_image(image_tensor)

            embedding = embedding / embedding.norm(dim=-1, keepdim=True)
            vector = embedding.squeeze().cpu().numpy()

            embeddings.append(vector)
            ids.append(image_id)
            urls.append(image_url)

            print(f"Processed: {image_id} | Embedding shape: {vector.shape}")

        except Exception as e:
            print(f"Failed: {image_id} -> {e}")

    embeddings = np.array(embeddings)

    print("\n--------------------------------")
    print("Embedding generation completed!")
    print("--------------------------------")
    print("Number of images:", len(ids))
    print("Embedding shape:", embeddings.shape)

    return album_name, user_id, mem_space_id, ids, urls, embeddings


def __getattr__(name):
    if name == "model":
        return _get_cluster_clip_model()[0]
    if name == "preprocess":
        return _get_cluster_clip_model()[1]
    raise AttributeError(f"module '{__name__}' has no attribute '{name}'")


# --------------------------------------------------
# Test the function directly
# --------------------------------------------------

if __name__ == "__main__":
    test_memory_id = os.environ.get("TEST_MEMORY_ID")

    if not test_memory_id:
        print("Set TEST_MEMORY_ID in your .env to test this script directly.")
    else:
        album_name, ids, urls, embeddings = generate_embeddings_for_album(test_memory_id)
        print("\nAlbum:", album_name)
        print("IDs:", ids)