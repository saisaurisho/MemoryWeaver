import numpy as np
if not hasattr(np, "long"):
    np.long = int
if not hasattr(np, "ulong"):
    np.ulong = int

import open_clip
import torch


# Load the same CLIP model used for image embeddings
model, _, _ = open_clip.create_model_and_transforms(
    "ViT-B-32",
    pretrained="laion2b_s34b_b79k"
)

tokenizer = open_clip.get_tokenizer("ViT-B-32")


def generate_query_embedding(text):

    # Convert text into CLIP tokens
    tokens = tokenizer([text])

    # Generate text embedding
    with torch.no_grad():
        embedding = model.encode_text(tokens)

    # Normalize the vector
    embedding = embedding / embedding.norm(dim=-1, keepdim=True)

    # Convert to Python list
    embedding = embedding[0].cpu().numpy().tolist()

    return embedding


if __name__ == "__main__":

    text = input("Enter refined prompt: ")

    vector = generate_query_embedding(text)

    print("\nEmbedding dimension:", len(vector))

    print("\nFirst 10 values:")
    print(vector[:10])