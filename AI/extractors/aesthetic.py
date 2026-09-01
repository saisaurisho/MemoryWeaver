import os
import torch
import torch.nn as nn
import open_clip
from PIL import Image
from urllib.request import urlretrieve
from image_loader import load_image

# -----------------------------------------
# 1. Load CLIP
# -----------------------------------------

print("Loading CLIP for aesthetic scoring...")

model, _, preprocess = open_clip.create_model_and_transforms(
    "ViT-B-32",
    pretrained="openai"
)

model.eval()


# -----------------------------------------
# 2. Load LAION aesthetic predictor
# -----------------------------------------

print("Loading aesthetic predictor...")

EXTRACTORS_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(EXTRACTORS_DIR)
model_path = os.path.join(AI_DIR, "models", "sa_0_4_vit_b_32_linear.pth")

if not os.path.exists(model_path):
    if os.path.exists("sa_0_4_vit_b_32_linear.pth"):
        model_path = "sa_0_4_vit_b_32_linear.pth"
    else:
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
# 3. Calculate Aesthetic Score
# -----------------------------------------

def calculate_aesthetic_score(image):

    print("Running Aesthetic Scoring...")

    image_path = image

    # Load image
    image = load_image(image_path)

    image_input = preprocess(
        image
    ).unsqueeze(0)


    # -----------------------------------------
    # Generate CLIP embedding
    # -----------------------------------------

    with torch.no_grad():

        embedding = model.encode_image(
            image_input
        )

        # Normalize CLIP embedding
        embedding = embedding / embedding.norm(
            dim=-1,
            keepdim=True
        )


    # -----------------------------------------
    # Predict aesthetic score
    # -----------------------------------------

    with torch.no_grad():

        score = aesthetic_model(
            embedding
        )


    score = float(score.item())


    print("\nAesthetic Score:")
    print(round(score, 2))


    # -----------------------------------------
    # RETURN RESULT TO AGENT
    # -----------------------------------------

    return {
        "score": round(score, 2)
    }


# -----------------------------------------
# Test the function
# -----------------------------------------

if __name__ == "__main__":

    image_path = r"images\pic1.jpeg"

    result = calculate_aesthetic_score(
        image_path
    )

    print("\nResult:")
    print(result)