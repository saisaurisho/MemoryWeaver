from ultralytics import YOLO

# Load pretrained model
model = YOLO("yolo11n.pt")      # Downloads automatically the first time

# Run detection
results = model("images/pic1.jpeg")

# Print detected objects
for result in results:
    for box in result.boxes:

        class_id = int(box.cls)

        class_name = model.names[class_id]

        confidence = float(box.conf)

        print(f"{class_name} ({confidence:.2f})")