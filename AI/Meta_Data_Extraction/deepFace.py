from deepface import DeepFace

image_path = r"images\pic1.jpeg"

result = DeepFace.analyze(
    img_path=image_path,
    actions=["emotion"],
    enforce_detection=True
)

for i, face in enumerate(result):

    emotion = face["dominant_emotion"]
    confidence = float(face["emotion"][emotion])

    print(f"Face {i + 1}")
    print("Emotion:", emotion)
    print("Confidence:", round(confidence, 2), "%")