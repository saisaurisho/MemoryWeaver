import numpy as np
if not hasattr(np, "long"):
    np.long = np.int64
if not hasattr(np, "ulong"):
    np.ulong = np.uint64

import sys
import os

AI_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for d in [AI_DIR, os.path.join(AI_DIR, "pipelines"), os.path.join(AI_DIR, "core")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

from pipelines.video_pipeline import track_video_faces, DEFAULT_SAMPLE_INTERVAL_SECONDS, DEDUP_SIMILARITY_THRESHOLD

def test_face_tracking():
    print("Testing track_video_faces...")
    emb1 = np.random.randn(512).tolist()
    emb2 = (np.array(emb1) + np.random.randn(512) * 0.01).tolist()
    emb3 = np.random.randn(512).tolist()

    dummy_faces = [
        {"face_id": 0, "timestamp_seconds": 2.0, "embedding": emb1},
        {"face_id": 1, "timestamp_seconds": 4.0, "embedding": emb2},
        {"face_id": 2, "timestamp_seconds": 6.0, "embedding": emb3},
    ]

    tracked_faces, tracked_persons = track_video_faces(dummy_faces)
    
    assert len(tracked_persons) == 2, f"Expected 2 person clusters, got {len(tracked_persons)}"
    assert tracked_faces[0]["local_person_id"] == tracked_faces[1]["local_person_id"], "Face 1 and 2 should match Person_1"
    assert tracked_faces[2]["local_person_id"] != tracked_faces[0]["local_person_id"], "Face 3 should be a different person"
    print("[SUCCESS] Face tracking unit test passed successfully!")
    print("Tracked Persons output:", tracked_persons)

if __name__ == "__main__":
    test_face_tracking()
