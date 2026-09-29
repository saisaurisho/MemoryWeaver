import os
import torch
import torch.nn as nn
import open_clip
from PIL import Image
from urllib.request import urlretrieve
try:
    from core.image_loader import load_image
except ImportError:
    from image_loader import load_image

# -----------------------------------------
# Load CLIP & LAION aesthetic predictor (lazy singleton)
# -----------------------------------------

_clip_model = None
_clip_preprocess = None
_aesthetic_model = None


def _get_aesthetic_models():
    global _clip_model, _clip_preprocess, _aesthetic_model
    if _clip_model is None or _aesthetic_model is None:
        import open_clip
        print("Loading CLIP for aesthetic scoring (lazy)...")
        _clip_model, _, _clip_preprocess = open_clip.create_model_and_transforms(
            "ViT-B-32",
            pretrained="openai"
        )
        _clip_model.eval()

        print("Loading aesthetic predictor (lazy)...")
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

        linear = nn.Linear(512, 1)
        weights = torch.load(
            model_path,
            map_location="cpu"
        )
        linear.load_state_dict(weights)
        linear.eval()
        _aesthetic_model = linear
        print("Aesthetic predictor loaded successfully!")

    return _clip_model, _clip_preprocess, _aesthetic_model


# -----------------------------------------
# 3. Calculate Aesthetic Score
# -----------------------------------------

def calculate_aesthetic_score(image):

    print("Running Aesthetic Scoring...")
    clip_model, preprocess, aesthetic_model = _get_aesthetic_models()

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

        embedding = clip_model.encode_image(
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


def __getattr__(name):
    if name == "model":
        return _get_aesthetic_models()[0]
    if name == "preprocess":
        return _get_aesthetic_models()[1]
    if name == "aesthetic_model":
        return _get_aesthetic_models()[2]
    raise AttributeError(f"module '{__name__}' has no attribute '{name}'")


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