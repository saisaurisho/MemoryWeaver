"""
Image captioning using Florence-2 (base).

Replaces the old image_captioning.py / download_florence.py duo, which
mixed model-download code and inference code in the same file and had
no reusable function the agent/pipeline could import.

Run `download_florence.py` once beforehand (or let this module fall back
to downloading from the hub the first time it's imported) so the model
is cached locally at ./florence2-base.
"""

import os
import torch
from PIL import Image
from transformers import AutoProcessor, AutoModelForCausalLM
from image_loader import load_image

MODEL_PATH = "./florence2-base"
HUB_MODEL_NAME = "microsoft/Florence-2-base"
PROMPT = "<MORE_DETAILED_CAPTION>"

_processor = None
_model = None


def _load_model():
    """Lazy-load the processor/model once and cache them at module scope."""

    global _processor, _model

    if _model is not None:
        return

    source = MODEL_PATH if os.path.isdir(MODEL_PATH) else HUB_MODEL_NAME

    print(f"Loading Florence-2 captioning model from '{source}'...")

    _processor = AutoProcessor.from_pretrained(
        source,
        trust_remote_code=True
    )

    _model = AutoModelForCausalLM.from_pretrained(
        source,
        trust_remote_code=True
    )

    _model.eval()


# -------------------------------
# Generate Caption
# -------------------------------

def generate_caption(image):
    """
    Generate a detailed caption for a single image.

    Returns a dict so it matches the style of every other extractor
    (yolo.detect_objects, ocr.extract_text, etc.) and can be dropped
    straight into the unified pipeline's try/except block.
    """

    _load_model()

    image_path = image

    print("Running Florence-2 captioning...")

    pil_image = load_image(image_path)

    inputs = _processor(
        text=PROMPT,
        images=pil_image,
        return_tensors="pt"
    )

    with torch.no_grad():
        generated_ids = _model.generate(
            input_ids=inputs["input_ids"],
            pixel_values=inputs["pixel_values"],
            max_new_tokens=128,
            num_beams=3,
            
        )

    generated_text = _processor.batch_decode(
        generated_ids,
        skip_special_tokens=False
    )[0]

    parsed = _processor.post_process_generation(
        generated_text,
        task=PROMPT,
        image_size=pil_image.size
    )

    caption_text = parsed.get(PROMPT, "").strip()

    print("Caption:", caption_text)

    return {
        "caption": caption_text
    }


# -------------------------------
# Test the function
# -------------------------------

if __name__ == "__main__":

    image_path = r"images/imagecapttest.png"

    result = generate_caption(image_path)

    print("\nResult:")
    print(result)
