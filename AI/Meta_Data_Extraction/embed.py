import open_clip
import torch
from PIL import Image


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
        Image.open(image_path).convert("RGB")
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