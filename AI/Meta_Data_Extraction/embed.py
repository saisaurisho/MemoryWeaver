import open_clip
import torch
from PIL import Image
from pymilvus import MilvusClient

# -------------------------------
# Load OpenCLIP Model
# -------------------------------

print("Loading OpenCLIP Model...")

model, _, preprocess = open_clip.create_model_and_transforms(
    "ViT-B-32",
    pretrained="laion2b_s34b_b79k"
)

# -------------------------------
# Load Image
# -------------------------------

image_path = "images/cat.jpg"

image = preprocess(Image.open(image_path).convert("RGB")).unsqueeze(0)

# -------------------------------
# Generate Embedding
# -------------------------------

with torch.no_grad():
    embedding = model.encode_image(image)

# Normalize embedding
embedding = embedding / embedding.norm(dim=-1, keepdim=True)

print("\nEmbedding Generated Successfully!")

print("Shape :", embedding.shape)

print("\nFirst 10 values:")

print(embedding[0][:10])

# Convert tensor to Python list
vector = embedding.squeeze().cpu().numpy().tolist()

print("\nVector Length :", len(vector))

# -------------------------------
# Connect to Milvus Lite
# -------------------------------

client = MilvusClient("memory.db")

collection_name = "image_embeddings"

# -------------------------------
# Create Collection
# -------------------------------

existing = client.list_collections()

if collection_name not in existing:

    client.create_collection(
        collection_name=collection_name,
        dimension=512
    )

    print("\nCollection Created!")

else:

    print("\nCollection Already Exists!")

# -------------------------------
# Insert Vector
# -------------------------------

client.insert(
    collection_name=collection_name,
    data=[
        {
            "id": 1,
            "vector": vector
        }
    ]
)

print("\nVector Stored Successfully!")

# -------------------------------
# Search using the same image
# -------------------------------

results = client.query(
    collection_name="image_embeddings",
    filter="id >= 0",
    output_fields=["id"]
)

print(results)

print("\nSearch Results")

print(results)