import json
import os
import sys

EXTRACTORS_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(EXTRACTORS_DIR)
for d in [AI_DIR, os.path.join(AI_DIR, "core"), os.path.join(AI_DIR, "extractors"), os.path.join(AI_DIR, "pipelines"), os.path.join(AI_DIR, "models")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

try:
    from extractors.embed import generate_embedding
    from extractors.caption import generate_caption, _load_model as _load_caption_model
    from extractors.yolo import detect_objects
    from extractors.facedemo import detect_faces, _get_face_app as _get_facedemo_app
    from extractors.deepFace import detect_emotions
    from extractors.ocr import extract_text, _get_ocr as _get_ocr_engine
    from extractors.aesthetic import calculate_aesthetic_score
except ImportError:
    from embed import generate_embedding
    from caption import generate_caption, _load_model as _load_caption_model
    from yolo import detect_objects
    from facedemo import detect_faces, _get_face_app as _get_facedemo_app
    from deepFace import detect_emotions
    from ocr import extract_text, _get_ocr as _get_ocr_engine
    from aesthetic import calculate_aesthetic_score


def preload_all_models():
    """Pre-loads all lazy AI models (Florence-2, InsightFace, PaddleOCR) into RAM at startup."""
    print("\n=========================================")
    print(" Pre-warming all AI models on startup...")
    print("=========================================")
    try:
        _load_caption_model()
    except Exception as e:
        print(f"Preload Florence-2 warning: {e}")

    try:
        _get_facedemo_app()
    except Exception as e:
        print(f"Preload InsightFace warning: {e}")

    try:
        _get_ocr_engine()
    except Exception as e:
        print(f"Preload PaddleOCR warning: {e}")
    print("All AI models pre-warmed successfully and ready in RAM!\n")


# Warm up all models upon Celery worker startup
preload_all_models()


def analyze_image(image_path):

    print("\n==============================")
    print("       AI IMAGE AGENT")
    print("==============================")

    result = {
        "image": image_path,
        "clip": None,
        "caption": None,
        "objects": None,
        "faces": None,
        "emotions": None,
        "ocr": None,
        "aesthetic": None
    }

    # ------------------------------------------------
    # 1. CLIP
    # ------------------------------------------------

    print("\n[1/7] Running CLIP...")

    try:
        result["clip"] = generate_embedding(image_path)
    except Exception as e:
        result["clip"] = {
            "error": str(e)
        }

    # ------------------------------------------------
    # 2. CAPTIONING (Florence-2)
    # ------------------------------------------------

    print("\n[2/7] Running Captioning...")

    try:
        result["caption"] = generate_caption(image_path)
    except Exception as e:
        result["caption"] = {
            "error": str(e)
        }

    # ------------------------------------------------
    # 3. YOLO
    # ------------------------------------------------

    print("\n[3/7] Running YOLO...")

    try:
        result["objects"] = detect_objects(image_path)
    except Exception as e:
        result["objects"] = {
            "error": str(e)
        }

    # ------------------------------------------------
    # 4. INSIGHTFACE
    # ------------------------------------------------

    print("\n[4/7] Running InsightFace...")

    try:
        result["faces"] = detect_faces(image_path)
    except Exception as e:
        result["faces"] = {
            "error": str(e)
        }

    # ------------------------------------------------
    # 5. DEEPFACE
    # ------------------------------------------------

    print("\n[5/7] Running DeepFace...")

    try:
        result["emotions"] = detect_emotions(image_path)
    except Exception as e:
        result["emotions"] = {
            "error": str(e)
        }

    # ------------------------------------------------
    # 6. OCR
    # ------------------------------------------------

    print("\n[6/7] Running OCR...")

    try:
        result["ocr"] = extract_text(image_path)
    except Exception as e:
        result["ocr"] = {
            "error": str(e)
        }

    # ------------------------------------------------
    # 7. AESTHETIC
    # ------------------------------------------------

    print("\n[7/7] Running Aesthetic Scoring...")

    try:
        result["aesthetic"] = calculate_aesthetic_score(image_path)
    except Exception as e:
        result["aesthetic"] = {
            "error": str(e)
        }

    return result


# ====================================================
# MAIN
# ====================================================

if __name__ == "__main__":

    image_path = r"images\pic1.jpeg"

    result = analyze_image(image_path)

    print("\n==============================")
    print("       FINAL JSON")
    print("==============================")

    print(
        json.dumps(
            result,
            indent=4,
            default=str
        )
    )