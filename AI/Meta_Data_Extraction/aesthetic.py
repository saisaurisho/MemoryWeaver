import os
import torch
import torch.nn as nn
import open_clip
from PIL import Image
from urllib.request import urlretrieve


# -----------------------------------------
# 1. Load CLIP
# -----------------------------------------

print("Loading CLIP...")

model, _, preprocess = open_clip.create_model_and_transforms(
    "ViT-B-32",
    pretrained="openai"
)

model.eval()


# -----------------------------------------
# 2. Load LAION aesthetic predictor
# -----------------------------------------

print("Loading aesthetic predictor...")

model_path = "sa_0_4_vit_b_32_linear.pth"

if not os.path.exists(model_path):

    url = (
        "https://github.com/LAION-AI/"
        "aesthetic-predictor/blob/main/"
        "sa_0_4_vit_b_32_linear.pth?raw=true"
    )

    urlretrieve(url, model_path)

    print("Aesthetic model downloaded.")


# Linear model: 512 → 1
aesthetic_model = nn.Linear(512, 1)

weights = torch.load(
    model_path,
    map_location="cpu"
)

aesthetic_model.load_state_dict(weights)

aesthetic_model.eval()


# -----------------------------------------
# 3. Load image
# -----------------------------------------

image_path = r"images\image_caption.jpeg"

image = Image.open(image_path).convert("RGB")

image_input = preprocess(image).unsqueeze(0)


# -----------------------------------------
# 4. Generate CLIP embedding
# -----------------------------------------

with torch.no_grad():

    embedding = model.encode_image(image_input)

    # Normalize CLIP embedding
    embedding = embedding / embedding.norm(
        dim=-1,
        keepdim=True
    )


# -----------------------------------------
# 5. Predict aesthetic score
# -----------------------------------------

with torch.no_grad():

    score = aesthetic_model(embedding)


score = score.item()


# -----------------------------------------
# 6. Display result
# -----------------------------------------

print("\n==============================")
print("AESTHETIC SCORE")
print("==============================")

print("Image :", image_path)

print("Score :", round(score, 2))

print("==============================")