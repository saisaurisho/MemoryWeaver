import cv2
import insightface


# -------------------------------
# Load InsightFace Model
# -------------------------------

app = insightface.app.FaceAnalysis(
    name="buffalo_l"
)

app.prepare(
    ctx_id=0,
    det_size=(640, 640)
)


# -------------------------------
# Detect Faces
# -------------------------------

def detect_faces(image):

    print("Running InsightFace...")

    # Read image
    img = cv2.imread(image)

    if img is None:
        raise ValueError(f"Could not read image: {image}")

    # Detect faces
    faces = app.get(img)

    face_data = []

    for i, face in enumerate(faces):

        data = {
            "face_id": i + 1,

            "bounding_box": face.bbox.tolist(),

            "age": int(face.age),

            "gender": (
                "Male"
                if face.gender == 1
                else "Female"
            ),

            "embedding": face.embedding.tolist()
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