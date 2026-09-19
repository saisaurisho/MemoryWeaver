import os
from ultralytics import YOLO
from image_loader import load_image_cv2

# -------------------------------
# Load YOLO Model
# -------------------------------

EXTRACTORS_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(EXTRACTORS_DIR)
MODEL_PATH = os.path.join(AI_DIR, "models", "yolo11n.pt")
if not os.path.exists(MODEL_PATH):
    MODEL_PATH = "yolo11n.pt"

model = YOLO(MODEL_PATH)


# -------------------------------
# Detect Objects
# -------------------------------

def detect_objects(image):

    print("Running YOLO...")

    # Run detection
    img = load_image_cv2(image)
    results = model(img)

    objects = []

    # Process detected objects
    for result in results:

        for box in result.boxes:

            class_id = int(box.cls)

            class_name = model.names[class_id]

            confidence = float(box.conf)

            xyxy = box.xyxy[0].tolist()
            objects.append({
                "name": class_name,
                "confidence": confidence,
                "bbox": [round(c, 2) for c in xyxy]
            })

    print("\nObjects Detected:")

    for obj in objects:
        print(
            f"{obj['name']} "
            f"({obj['confidence']:.2f})"
        )

    # -------------------------------
    # RETURN RESULT TO AGENT
    # -------------------------------

    return {
        "objects": objects,
        "count": len(objects)
    }


# -------------------------------
# Test the function
# -------------------------------

if __name__ == "__main__":

    image_path = r"images\pic1.jpeg"

    result = detect_objects(image_path)

    print("\nResult:")
    print(result)