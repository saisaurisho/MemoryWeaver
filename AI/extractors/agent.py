import json
import os
import sys

EXTRACTORS_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(EXTRACTORS_DIR)
for d in [
    AI_DIR,
    os.path.join(AI_DIR, "core"),
    os.path.join(AI_DIR, "extractors"),
    os.path.join(AI_DIR, "pipelines"),
    os.path.join(AI_DIR, "models"),
]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

try:
    from extractors.embed import generate_embedding, generate_text_embedding
    from extractors.caption import generate_caption, _load_model as _load_caption_model
    from extractors.yolo import detect_objects
    from extractors.facedemo import detect_faces, _get_face_app as _get_facedemo_app
    from extractors.deepFace import detect_emotions
    from extractors.ocr import extract_text, _get_ocr as _get_ocr_engine
    from extractors.aesthetic import calculate_aesthetic_score
except ImportError:
    from embed import generate_embedding, generate_text_embedding
    from caption import generate_caption, _load_model as _load_caption_model
    from yolo import detect_objects
    from facedemo import detect_faces, _get_face_app as _get_facedemo_app
    from deepFace import detect_emotions
    from ocr import extract_text, _get_ocr as _get_ocr_engine
    from aesthetic import calculate_aesthetic_score


def preload_all_models():
    """Pre-loads all lazy AI models (Florence-2, InsightFace, PaddleOCR) into RAM when explicitly called."""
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


# Note: preload_all_models() is no longer called eagerly at module import time
# so that workers not running vision extraction (e.g. video_journal worker)
# start instantly without consuming 3GB of RAM.


def analyze_image(image_path):
    """
    Run every AI extractor on a single image (URL or local path).
    Returns a dict mapping directly onto ImageMetadata fields.
    """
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
        "aesthetic": None,
    }

    # 1. CLIP
    print("\n[1/7] Running CLIP...")
    try:
        result["clip"] = generate_embedding(image_path)
    except Exception as e:
        print(f"[agent] CLIP failed: {e}")
        result["clip"] = {"error": str(e)}

    # 2. CAPTIONING (Florence-2)
    print("\n[2/7] Running Captioning...")
    try:
        result["caption"] = generate_caption(image_path)
        caption_text = (result["caption"] or {}).get("caption", "") if isinstance(result["caption"], dict) else ""
        # Embed the caption into the SAME space as the CLIP image
        # embedding above (cheap - same already-loaded model, one more
        # encode_text call) so AI/kg/event_detection.py's
        # caption_semantic_score signal has something to compare.
        if caption_text and isinstance(result["clip"], dict) and "embedding" in result["clip"]:
            try:
                result["clip"]["textEmbedding"] = generate_text_embedding(caption_text).get("embedding")
            except Exception as embed_err:
                print(f"[agent] Caption text embedding failed: {embed_err}")
                result["clip"]["textEmbedding"] = None
    except Exception as e:
        print(f"[agent] Caption failed: {e}")
        result["caption"] = {"error": str(e)}

    # 3. YOLO
    print("\n[3/7] Running YOLO...")
    try:
        result["objects"] = detect_objects(image_path)
    except Exception as e:
        print(f"[agent] YOLO failed: {e}")
        result["objects"] = {"error": str(e)}

    # 4. INSIGHTFACE
    print("\n[4/7] Running InsightFace...")
    try:
        result["faces"] = detect_faces(image_path)
    except Exception as e:
        print(f"[agent] InsightFace failed: {e}")
        result["faces"] = {"error": str(e)}

    # 5. DEEPFACE
    print("\n[5/7] Running DeepFace...")
    try:
        result["emotions"] = detect_emotions(image_path)
    except Exception as e:
        print(f"[agent] DeepFace failed: {e}")
        result["emotions"] = {"error": str(e)}

    # 6. OCR
    print("\n[6/7] Running OCR...")
    try:
        result["ocr"] = extract_text(image_path)
    except Exception as e:
        print(f"[agent] OCR failed: {e}")
        result["ocr"] = {"error": str(e)}

    # 7. AESTHETIC
    print("\n[7/7] Running Aesthetic Scoring...")
    try:
        result["aesthetic"] = calculate_aesthetic_score(image_path)
    except Exception as e:
        print(f"[agent] Aesthetic failed: {e}")
        result["aesthetic"] = {"error": str(e)}

    return result


if __name__ == "__main__":
    image_path = input("Enter image path or URL: ").strip() or r"images\pic1.jpeg"
    res = analyze_image(image_path)
    print("\n==============================")
    print("       FINAL JSON")
    print("==============================")
    print(json.dumps(res, indent=4, default=str))
