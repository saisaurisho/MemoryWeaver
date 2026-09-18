import open_clip
import torch

from image_loader import load_image


# -------------------------------
# Load OpenCLIP Model (lazy singleton)
# -------------------------------

_model = None
_preprocess = None


def _get_clip_model():
    global _model, _preprocess
    if _model is None:
        import open_clip
        print("Loading OpenCLIP Model (lazy)...")
        _model, _, _preprocess = open_clip.create_model_and_transforms(
            "ViT-B-32",
            pretrained="laion2b_s34b_b79k"
        )
        _model.eval()
        print("OpenCLIP Model loaded successfully!")
    return _model, _preprocess


# -------------------------------
# Generate CLIP Embedding
# -------------------------------

def generate_embedding(image):

    image_path = image
    model, preprocess = _get_clip_model()

    image = preprocess(
        load_image(image_path)
    ).unsqueeze(0)

    # -------------------------------
    # Generate Embedding
    # -------------------------------

    with torch.no_grad():
        embedding = model.encode_image(image)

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


def __getattr__(name):
    if name in ("_model", "model"):
        return _get_clip_model()[0]
    if name in ("_preprocess", "preprocess"):
        return _get_clip_model()[1]
    raise AttributeError(f"module '{__name__}' has no attribute '{name}'")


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