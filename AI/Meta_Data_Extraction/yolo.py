from ultralytics import YOLO
from image_loader import load_image_cv2

# -------------------------------
# Load YOLO Model
# -------------------------------

model = YOLO("yolo11n.pt")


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

            objects.append({
                "name": class_name,
                "confidence": confidence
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