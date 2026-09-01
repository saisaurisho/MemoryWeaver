import os
import numpy as np
import torch
import open_clip
from dotenv import load_dotenv

from mongo_client import fetch_album_media
from image_loader import load_image

load_dotenv()

# --------------------------------------------------
# 1. LOAD OPENCLIP MODEL (loaded once, reused across calls)
# --------------------------------------------------

print("Loading OpenCLIP Model...")

model, _, preprocess = open_clip.create_model_and_transforms(
    "ViT-B-32",
    pretrained="laion2b_s34b_b79k"
)

model.eval()

print("Model loaded successfully!")


# --------------------------------------------------
# 2. GENERATE EMBEDDINGS FOR ONE ALBUM
# --------------------------------------------------

def generate_embeddings_for_album(memory_id):
    """
    Fetches every image in the given album (memory_id) from the backend,
    downloads each one into memory from Cloudinary, and returns its CLIP
    embedding. No local disk writes.
    """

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