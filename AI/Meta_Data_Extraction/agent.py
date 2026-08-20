import json

from embed import generate_embedding
from yolo import detect_objects
from facedemo import detect_faces
from deepFace import detect_emotions
from ocr import extract_text
from aesthetic import calculate_aesthetic_score


def analyze_image(image_path):

    print("\n==============================")
    print("       AI IMAGE AGENT")
    print("==============================")

    result = {
        "image": image_path,
        "clip": None,
        "objects": None,
        "faces": None,
        "emotions": None,
        "ocr": None,
        "aesthetic": None
    }

    # ------------------------------------------------
    # 1. CLIP
    # ------------------------------------------------

    print("\n[1/6] Running CLIP...")

    try:
        result["clip"] = generate_embedding(image_path)
    except Exception as e:
        result["clip"] = {
            "error": str(e)
        }

    # ------------------------------------------------
    # 2. YOLO
    # ------------------------------------------------

    print("\n[2/6] Running YOLO...")

    try:
        result["objects"] = detect_objects(image_path)
    except Exception as e:
        result["objects"] = {
            "error": str(e)
        }

    # ------------------------------------------------
    # 3. INSIGHTFACE
    # ------------------------------------------------

    print("\n[3/6] Running InsightFace...")

    try:
        result["faces"] = detect_faces(image_path)
    except Exception as e:
        result["faces"] = {
            "error": str(e)
        }

    # ------------------------------------------------
    # 4. DEEPFACE
    # ------------------------------------------------

    print("\n[4/6] Running DeepFace...")

    try:
        result["emotions"] = detect_emotions(image_path)
    except Exception as e:
        result["emotions"] = {
            "error": str(e)
        }

    # ------------------------------------------------
    # 5. OCR
    # ------------------------------------------------

    print("\n[5/6] Running OCR...")

    try:
        result["ocr"] = extract_text(image_path)
    except Exception as e:
        result["ocr"] = {
            "error": str(e)
        }

    # ------------------------------------------------
    # 6. AESTHETIC
    # ------------------------------------------------

    print("\n[6/6] Running Aesthetic Scoring...")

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