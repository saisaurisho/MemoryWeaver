import os
import numpy as np
import torch
import open_clip
from PIL import Image

# --------------------------------------------------
# 1. LOAD OPENCLIP MODEL
# --------------------------------------------------

print("Loading OpenCLIP Model...")

model, _, preprocess = open_clip.create_model_and_transforms(
    "ViT-B-32",
    pretrained="laion2b_s34b_b79k"
)

model.eval()

print("Model loaded successfully!")


# --------------------------------------------------
# 2. IMAGE FOLDER
# --------------------------------------------------

image_folder = "images"

# Supported image formats
extensions = (".jpg", ".jpeg", ".png", ".webp")


# --------------------------------------------------
# 3. GENERATE EMBEDDINGS
# --------------------------------------------------

embeddings = []
image_names = []

files = sorted(os.listdir(image_folder))

for filename in files:

    if not filename.lower().endswith(extensions):
        continue

    image_path = os.path.join(image_folder, filename)

    try:

        # Load image
        image = Image.open(image_path).convert("RGB")

        # Preprocess for CLIP
        image_tensor = preprocess(image).unsqueeze(0)

        # Generate embedding
        with torch.no_grad():
            embedding = model.encode_image(image_tensor)

        # Normalize embedding
        embedding = embedding / embedding.norm(
            dim=-1,
            keepdim=True
        )

        # Convert tensor → numpy
        vector = embedding.squeeze().cpu().numpy()

        embeddings.append(vector)
        image_names.append(filename)

        print(
            f"Processed: {filename} | "
            f"Embedding shape: {vector.shape}"
        )

    except Exception as e:

        print(f"❌ Failed: {filename}")
        print("Error:", e)


# --------------------------------------------------
# 4. CONVERT TO NUMPY ARRAY
# --------------------------------------------------

embeddings = np.array(embeddings)

print("\n--------------------------------")
print("Embedding generation completed!")
print("--------------------------------")

print("Number of images:", len(image_names))
print("Embedding shape:", embeddings.shape)

# Example:
# (1000, 512)


# --------------------------------------------------
# 5. SAVE EMBEDDINGS
# --------------------------------------------------

np.save("embeddings.npy", embeddings)

# Save filenames in the exact same order
np.save("image_names.npy", np.array(image_names))

print("\nSaved:")
print("embeddings.npy")
print("image_names.npy")