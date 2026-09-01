import os
import sys

EXTRACTORS_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(EXTRACTORS_DIR)
for d in [AI_DIR, os.path.join(AI_DIR, "core")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

try:
    from core.image_loader import load_image_cv2
except ImportError:
    from image_loader import load_image_cv2

_DeepFace = None

def _get_deepface():
    global _DeepFace
    if _DeepFace is None:
        try:
            from deepface import DeepFace
            _DeepFace = DeepFace
        except Exception as e:
            print(f"[deepFace] Warning: Could not import DeepFace ({e}). Emotion detection will be skipped.")
            _DeepFace = False
    return _DeepFace if _DeepFace is not False else None


def detect_emotions(image):
    print("Running DeepFace...")
    df = _get_deepface()
    if df is None:
        return {"emotions": []}

    try:
        img = load_image_cv2(image)
        result = df.analyze(
            img_path=img,
            actions=["emotion"],
            enforce_detection=False
        )
    except Exception as e:
        print(f"DeepFace emotion detection skipped: {e}")
        return {"emotions": []}

    emotions = []
    if isinstance(result, dict):
        result = [result]

    for i, face in enumerate(result):
        emotion = face.get("dominant_emotion", "unknown")
        confidence = float(face.get("emotion", {}).get(emotion, 0.0))
        emotions.append({
            "face_id": i + 1,
            "emotion": emotion,
            "confidence": round(confidence, 2)
        })

    print("Emotions detected:", len(emotions))
    return {"emotions": emotions}


if __name__ == "__main__":
    image_path = os.path.join(AI_DIR, "assets", "images", "cat.jpg")
    if os.path.exists(image_path):
        result = detect_emotions(image_path)
        print("\nResult:", result)