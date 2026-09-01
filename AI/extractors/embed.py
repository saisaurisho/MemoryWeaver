import open_clip
import torch

from image_loader import load_image


# -------------------------------
# Load OpenCLIP Model (once)
# -------------------------------
#
# Loading this inside generate_embedding() means every single call
# reloads the whole model from scratch - fine for testing one image,
# but tasks.py's Stage 2 loops over every selected image in an album and
# calls this once per image, so a 10-photo album reloads CLIP 10 times
# in a row. embed_cluster.py already avoids this by loading once at
# module level (outside any function) - same fix applied here.

print("Loading OpenCLIP Model...")

_model, _, _preprocess = open_clip.create_model_and_transforms(
    "ViT-B-32",
    pretrained="laion2b_s34b_b79k"
)

_model.eval()


# -------------------------------
# Load OpenCLIP Model (once)
# -------------------------------
#
# Previously this loaded inside generate_embedding(), so every call
# reloaded the whole model from disk. Fine for one photo at a time,
# but video_pipeline.py calls this once per sampled frame - reloading
# per frame would make a single video take minutes longer than it needs to.

print("Loading OpenCLIP Model...")

_model, _, _preprocess = open_clip.create_model_and_transforms(
    "ViT-B-32",
    pretrained="laion2b_s34b_b79k"
)

_model.eval()


# -------------------------------
# Generate CLIP Embedding
# -------------------------------

def generate_embedding(image):

    image_path = image

    image = _preprocess(
        load_image(image_path)
    ).unsqueeze(0)

    # -------------------------------
    # Generate Embedding
    # -------------------------------

    with torch.no_grad():
        embedding = _model.encode_image(image)

    # Normalize embedding
    embedding = embedding / embedding.norm(
        dim=-1,
        keepdim=True
    )

    vector = embedding.squeeze().cpu().numpy().tolist()

    print("\nEmbedding Generated Successfully!")
    print("Vector Length :", len(vector))

    # -------------------------------
    # RETURN RESULT
    # -------------------------------

    return {
        "embedding": vector,
        "dimension": len(vector)
    }


# -------------------------------
# Test the function
# -------------------------------

if __name__ == "__main__":

    image_path = r"images/cat.jpg"

    result = generate_embedding(image_path)

    print("\nResult:")
    print("Dimension:", result["dimension"])

    print("\nFirst 10 embedding values:")
    print(result["embedding"][:10])