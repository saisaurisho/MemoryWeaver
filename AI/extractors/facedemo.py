import cv2
from image_loader import load_image_cv2

# -------------------------------
# Load InsightFace Model (lazy with CPU fallback)
# -------------------------------

_app = None

def _get_face_app():
    global _app
    if _app is None:
        import insightface
        _app = insightface.app.FaceAnalysis(name="buffalo_l")
        try:
            _app.prepare(ctx_id=0, det_size=(640, 640))
        except Exception:
            # Fallback to CPU if CUDA GPU context is unavailable
            _app.prepare(ctx_id=-1, det_size=(640, 640))
    return _app


# -------------------------------
# Detect Faces
# -------------------------------

def detect_faces(image):

    print("Running InsightFace...")

    app = _get_face_app()

    # Read image
    img = load_image_cv2(image)

    # Detect faces
    faces = app.get(img)

    face_data = []

    for i, face in enumerate(faces):
        pitch = float(face.pose[0]) if hasattr(face, "pose") and face.pose is not None else 0.0
        yaw = float(face.pose[1]) if hasattr(face, "pose") and face.pose is not None else 0.0
        roll = float(face.pose[2]) if hasattr(face, "pose") and face.pose is not None else 0.0
        import math
        orientation = max(0.0, math.cos(math.radians(yaw)) * math.cos(math.radians(pitch)))

        data = {
            "face_id": i + 1,
            "bounding_box": face.bbox.tolist(),
            "age": int(face.age),
            "gender": (
                "Male"
                if face.gender == 1
                else "Female"
            ),
            "embedding": face.embedding.tolist(),
            "pose": [round(pitch, 2), round(yaw, 2), round(roll, 2)],
            "orientation": round(float(orientation), 4),
            "is_frontal": orientation >= 0.70,
            "det_score": round(float(face.det_score), 4) if hasattr(face, "det_score") else 1.0,
        }

        face_data.append(data)

    print("Faces detected:", len(face_data))

    # -------------------------------
    # RETURN RESULT TO AGENT
    # -------------------------------

    return {
        "face_count": len(face_data),
        "faces": face_data
    }


# -------------------------------
# Test the function
# -------------------------------

if __name__ == "__main__":

    image_path = r"images\pic1.jpeg"

    result = detect_faces(image_path)

    print("\nResult:")
    print(result)
# print("Number of faces:", len(faces))

# for i, face in enumerate(faces):

#     print("\nFace", i + 1)

#     print("Bounding Box :", face.bbox)

#     print("Age :", face.age)

#     print("Gender :", "Male" if face.gender == 1 else "Female")

#     print("Embedding Shape :", face.embedding.shape)

#     print("First 10 values:")

#     print(face.embedding[:10])