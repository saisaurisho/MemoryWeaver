import os
import sys
import math

_HERE = os.path.dirname(os.path.abspath(__file__))
_AI = os.path.dirname(_HERE)
for p in [_AI, os.path.join(_AI, "core"), os.path.join(_AI, "extractors")]:
    if p not in sys.path and os.path.isdir(p):
        sys.path.insert(0, p)

from extractors.facedemo import _get_face_app
from core.image_loader import load_image_cv2
from core.db import get_mongo_db

def update_face_orientations():
    print("Loading InsightFace model...")
    app = _get_face_app()
    db = get_mongo_db()

    docs = list(db["imagemetadatas"].find({"userId": "6a7888cf198c00b714d6e6b6"}))
    print(f"Total documents found: {len(docs)}")

    updated = 0
    for doc in docs:
        url = doc.get("url")
        if not url:
            continue

        raw_faces = doc.get("faces")
        items = raw_faces.get("faces", []) if isinstance(raw_faces, dict) else (raw_faces if isinstance(raw_faces, list) else [])
        if not items:
            continue

        try:
            img = load_image_cv2(url)
            if img is None:
                continue

            detected_faces = app.get(img)
            if not detected_faces:
                continue

            # Update faces with accurate pose and orientation
            new_faces = []
            for i, f in enumerate(detected_faces):
                pitch = float(f.pose[0]) if hasattr(f, "pose") and f.pose is not None else 0.0
                yaw = float(f.pose[1]) if hasattr(f, "pose") and f.pose is not None else 0.0
                roll = float(f.pose[2]) if hasattr(f, "pose") and f.pose is not None else 0.0
                orientation = max(0.0, math.cos(math.radians(yaw)) * math.cos(math.radians(pitch)))

                new_faces.append({
                    "face_id": i + 1,
                    "bounding_box": f.bbox.tolist(),
                    "age": int(f.age),
                    "gender": "Male" if f.gender == 1 else "Female",
                    "embedding": f.embedding.tolist(),
                    "pose": [round(pitch, 2), round(yaw, 2), round(roll, 2)],
                    "orientation": round(float(orientation), 4),
                    "is_frontal": orientation >= 0.70,
                    "det_score": round(float(f.det_score), 4) if hasattr(f, "det_score") else 1.0,
                })

            db["imagemetadatas"].update_one(
                {"_id": doc["_id"]},
                {"$set": {
                    "faces": {
                        "face_count": len(new_faces),
                        "faces": new_faces,
                    }
                }}
            )
            updated += 1
            print(f"[{updated}] Updated {doc.get('imageId')}: {len(new_faces)} faces (orientations: {[f['orientation'] for f in new_faces]})")

        except Exception as e:
            print(f"Error processing {doc.get('imageId')}: {e}")

    print(f"Finished! Updated {updated} documents.")

if __name__ == "__main__":
    update_face_orientations()
