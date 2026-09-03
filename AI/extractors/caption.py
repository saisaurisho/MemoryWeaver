"""
Image captioning using Florence-2 (base).

Replaces the old image_captioning.py / download_florence.py duo, which
mixed model-download code and inference code in the same file and had
no reusable function the agent/pipeline could import.

Run `download_florence.py` once beforehand (or let this module fall back
to downloading from the hub the first time it's imported) so the model
is cached locally at models/florence2-base.
"""

import os
import sys
import torch
import torch.nn as nn
from PIL import Image
from transformers import AutoProcessor, AutoModelForCausalLM, PretrainedConfig, PreTrainedTokenizer, PreTrainedTokenizerFast, PreTrainedModel

# ---------------------------------------------------------------------
# Transformers 4.45+ Compatibility Monkeypatches for Florence-2
# ---------------------------------------------------------------------
if not hasattr(PretrainedConfig, "forced_bos_token_id"):
    PretrainedConfig.forced_bos_token_id = None
if not hasattr(PreTrainedTokenizer, "additional_special_tokens"):
    PreTrainedTokenizer.additional_special_tokens = []
if not hasattr(PreTrainedTokenizerFast, "additional_special_tokens"):
    PreTrainedTokenizerFast.additional_special_tokens = []

orig_getattr = nn.Module.__getattr__
def _patched_module_getattr(self, name):
    if name == "_supports_sdpa":
        return False
    return orig_getattr(self, name)
nn.Module.__getattr__ = _patched_module_getattr

orig_get_expanded = PreTrainedModel.get_expanded_tied_weights_keys
PreTrainedModel.get_expanded_tied_weights_keys = lambda self, *a, **kw: {} if (hasattr(self, '_tied_weights_keys') and isinstance(self._tied_weights_keys, list)) else orig_get_expanded(self, *a, **kw)

orig_tie = PreTrainedModel.tie_weights
PreTrainedModel.tie_weights = lambda self, *a, **kw: None if (hasattr(self, '_tied_weights_keys') and isinstance(self._tied_weights_keys, list)) else orig_tie(self, *a, **kw)
# ---------------------------------------------------------------------

EXTRACTORS_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(EXTRACTORS_DIR)
for d in [AI_DIR, os.path.join(AI_DIR, "core")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

try:
    from core.image_loader import load_image
except ImportError:
    from image_loader import load_image

LOCAL_MODEL_PATHS = [
    os.path.join(AI_DIR, "models", "florence2-base"),
    "./models/florence2-base",
    "./florence2-base",
]
HUB_MODEL_NAME = "microsoft/Florence-2-base"
PROMPT = "<MORE_DETAILED_CAPTION>"

_processor = None
_model = None


def _load_model():
    """Lazy-load the processor/model once and cache them at module scope."""
    global _processor, _model

    if _model is not None:
        return

    source = next((p for p in LOCAL_MODEL_PATHS if os.path.isdir(p)), HUB_MODEL_NAME)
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


def generate_caption(image):
    """
    Generate a detailed caption for a single image.
    """
    try:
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
                forced_bos_token_id=None,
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
    except Exception as e:
        print(f"[caption] Warning: Florence-2 caption generation skipped ({e})")
        return {"caption": "", "error": str(e)}


if __name__ == "__main__":
    image_path = os.path.join(AI_DIR, "assets", "video1.mp4")
    if os.path.exists(image_path):
        result = generate_caption(image_path)
        print("\nResult:", result)
