import cv2
import insightface

# Load the model
app = insightface.app.FaceAnalysis(name="buffalo_l")
app.prepare(ctx_id=0, det_size=(640, 640))

# Read image
img = cv2.imread("images/pic1.jpeg")

# Detect faces
faces = app.get(img)

print(faces)
# print("Number of faces:", len(faces))

# for i, face in enumerate(faces):

#     print("\nFace", i + 1)

#     print("Bounding Box :", face.bbox)

#     print("Age :", face.age)

#     print("Gender :", "Male" if face.gender == 1 else "Female")

#     print("Embedding Shape :", face.embedding.shape)

#     print("First 10 values:")

#     print(face.embedding[:10])