"""
Image captioning using Florence-2 (microsoft/Florence-2-base).
"""

import os
import sys

os.environ["OMP_NUM_THREADS"] = "1"
os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["MKL_NUM_THREADS"] = "1"

import torch
import torch.nn as nn
torch.set_num_threads(1)
from PIL import Image
from transformers import (
    AutoProcessor,
    AutoModelForCausalLM,
    PretrainedConfig,
    PreTrainedTokenizer,
    PreTrainedTokenizerFast,
    PreTrainedModel,
)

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

PreTrainedModel.get_expanded_tied_weights_keys = lambda self, *a, **kw: {}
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
    """Lazy-load the Florence-2 processor and model."""
    global _processor, _model

    if _model is not None:
        return

    is_local = any(os.path.isdir(p) for p in LOCAL_MODEL_PATHS)
    source = next((p for p in LOCAL_MODEL_PATHS if os.path.isdir(p)), HUB_MODEL_NAME)
    print(f"Loading Florence-2 captioning model from '{source}'...")

    _processor = AutoProcessor.from_pretrained(
        source,
        trust_remote_code=True,
        local_files_only=is_local
    )

    _model = AutoModelForCausalLM.from_pretrained(
        source,
        trust_remote_code=True,
        torch_dtype=torch.float32,
        local_files_only=is_local
    )

    if hasattr(_model, "language_model"):
        lm = _model.language_model
        if hasattr(lm, "model") and hasattr(lm.model, "shared"):
            shared_w = lm.model.shared.weight
            if hasattr(lm.model, "encoder"):
                lm.model.encoder.embed_tokens.weight = shared_w
            if hasattr(lm.model, "decoder"):
                lm.model.decoder.embed_tokens.weight = shared_w
            if hasattr(lm, "lm_head"):
                lm.lm_head.weight = shared_w

    _model = _model.float()
    _model.eval()
    print("Florence-2 model loaded successfully!")


def make_square_image(pil_img, target_size=768):
    """Pad image to square aspect ratio so Florence-2 positional embeddings never exceed bounds."""
    if pil_img.mode != "RGB":
        pil_img = pil_img.convert("RGB")
    width, height = pil_img.size
    if width == height and width <= target_size:
        return pil_img

    max_dim = max(width, height)
    square_img = Image.new("RGB", (max_dim, max_dim), (255, 255, 255))
    square_img.paste(pil_img, ((max_dim - width) // 2, (max_dim - height) // 2))
    if max_dim > target_size:
        return square_img.resize((target_size, target_size), Image.Resampling.LANCZOS)
    return square_img


def generate_caption(image):
    """
    Generate detailed caption using Florence-2.
    """
    try:
        _load_model()

        print("Running Florence-2 captioning...")
        raw_pil = load_image(image)
        pil_image = make_square_image(raw_pil)

        inputs = _processor(
            text=PROMPT,
            images=pil_image,
            return_tensors="pt"
        )

        input_ids = inputs["input_ids"]
        pixel_values = inputs["pixel_values"].to(torch.float32)

        with torch.no_grad():
            generated_ids = _model.generate(
                input_ids=input_ids,
                pixel_values=pixel_values,
                max_new_tokens=64,
                num_beams=1,
                do_sample=False,
                use_cache=False,
                forced_bos_token_id=None,
            )

        generated_text = _processor.batch_decode(
            generated_ids,
            skip_special_tokens=False
        )[0]

        import re
        try:
            parsed = _processor.post_process_generation(
                generated_text,
                task=PROMPT,
                image_size=pil_image.size
            )
            caption_text = parsed.get(PROMPT, "").strip()
        except Exception:
            caption_text = _processor.batch_decode(generated_ids, skip_special_tokens=True)[0].replace(PROMPT, "").strip()

        caption_text = re.sub(r'<loc_\d+>', '', caption_text).strip()

        try:
            print("Caption:", caption_text.encode('ascii', 'ignore').decode('ascii'))
        except Exception:
            pass

        return {
            "caption": caption_text
        }
    except Exception as e:
        print(f"[caption] Warning: Florence-2 caption generation failed ({e})")
        return {"caption": "", "error": str(e)}


if __name__ == "__main__":
    test_img = os.path.join(AI_DIR, "..", "server", "uploads", "memories", "6a7888cf198c00b714d6e6b6", "albums", "1786425410591-78033835.jpg")
    if os.path.exists(test_img):
        print(f"Testing Florence-2 on: {test_img}")
        res = generate_caption(test_img)
        print("Result:", res)
