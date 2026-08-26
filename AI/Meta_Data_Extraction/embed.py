import open_clip
import torch
from PIL import Image
from image_loader import load_image

# -------------------------------
# Generate CLIP Embedding
# -------------------------------

def generate_embedding(image):

    print("Loading OpenCLIP Model...")

    # Load OpenCLIP model
    model, _, preprocess = open_clip.create_model_and_transforms(
        "ViT-B-32",
        pretrained="laion2b_s34b_b79k"
    )

    model.eval()

    # -------------------------------
    # Load Image
    # -------------------------------

    image_path = image

    image = preprocess(load_image(image_path)).unsqueeze(0)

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

    print("\nEmbedding Generated Successfully!")

    print("Shape :", embedding.shape)

    print("\nFirst 10 values:")
    print(embedding[0][:10])

    # -------------------------------
    # Convert Tensor to Python List
    # -------------------------------

    vector = embedding.squeeze().cpu().numpy().tolist()

    print("\nVector Length :", len(vector))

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

    image_path = r"images\cat.jpg"

    result = generate_embedding(image_path)

    print("\nResult:")
    print("Dimension:", result["dimension"])

    print("\nFirst 10 embedding values:")
    print(result["embedding"][:10])