import os
try:
    from core.image_loader import load_image_cv2
except ImportError:
    from image_loader import load_image_cv2

# -------------------------------
# Load YOLO Model (lazy singleton)
# -------------------------------

_yolo_model = None


def _get_yolo_model():
    global _yolo_model
    if _yolo_model is None:
        from ultralytics import YOLO
        EXTRACTORS_DIR = os.path.dirname(os.path.abspath(__file__))
        AI_DIR = os.path.dirname(EXTRACTORS_DIR)
        model_path = os.path.join(AI_DIR, "models", "yolo11n.pt")
        if not os.path.exists(model_path):
            model_path = "yolo11n.pt"
        print(f"Loading YOLO model from '{model_path}' (lazy)...")
        _yolo_model = YOLO(model_path)
        print("YOLO model loaded successfully!")
    return _yolo_model


# -------------------------------
# Detect Objects
# -------------------------------

def detect_objects(image):

    print("Running YOLO...")
    model = _get_yolo_model()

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


def __getattr__(name):
    if name == "model":
        return _get_yolo_model()
    raise AttributeError(f"module '{__name__}' has no attribute '{name}'")


# -------------------------------
# Test the function
# -------------------------------

if __name__ == "__main__":

    image_path = r"images\pic1.jpeg"

    result = detect_objects(image_path)

    print("\nResult:")
    print(result)