from deepface import DeepFace
from image_loader import load_image_cv2

# -------------------------------
# Detect Emotions
# -------------------------------

def detect_emotions(image):

    print("Running DeepFace...")

    image_path = image

    img = load_image_cv2(image_path)
    try:
        result = DeepFace.analyze(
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

        emotion = face["dominant_emotion"]

        confidence = float(
            face["emotion"][emotion]
        )

        emotions.append({
            "face_id": i + 1,
            "emotion": emotion,
            "confidence": round(confidence, 2)
        })

    print("Emotions detected:", len(emotions))

    # -------------------------------
    # RETURN RESULT TO AGENT
    # -------------------------------

    return {
        "emotions": emotions
    }


# -------------------------------
# Test the function
# -------------------------------

if __name__ == "__main__":

    image_path = r"images\pic1.jpeg"

    result = detect_emotions(image_path)

    print("\nResult:")

    for face in result["emotions"]:
        print(
            f"Face {face['face_id']}: "
            f"{face['emotion']} "
            f"({face['confidence']}%)"
        )