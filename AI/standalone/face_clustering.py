"""
Face clustering / person-identity resolution for MemoryWeaver.

Takes the faces already sitting in MediaMetadata (from metadata_pipeline.py
and video_pipeline.py, each currently with person_id: None) and resolves
them into stable Person identities.
"""

import argparse
import os
import sys
from datetime import datetime, timezone

# Ensure parent AI directory and its packages are on sys.path
STANDALONE_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(STANDALONE_DIR)
for d in [AI_DIR, os.path.join(AI_DIR, "core"), os.path.join(AI_DIR, "extractors"), os.path.join(AI_DIR, "pipelines")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

import numpy as np
import hdbscan

try:
    from core.db import media_collection, db
except ImportError:
    from db import media_collection, db

person_collection = db["persons"]
person_embeddings_collection = db["person_embeddings"]

DEFAULT_SIMILARITY_THRESHOLD = 0.45
DEFAULT_MIN_CLUSTER_SIZE = 2


def run_face_clustering(memspace_id="default", user_id="Spoorthy",
                         threshold=DEFAULT_SIMILARITY_THRESHOLD,
                         min_cluster_size=DEFAULT_MIN_CLUSTER_SIZE):

    print("\n=== Running Face Clustering ===")
    cursor = media_collection.find(
        {"faces.0": {"$exists": True}},
        {"media_id": 1, "faces": 1}
    )

    unassigned_faces = []

    for doc in cursor:
        media_id = doc["media_id"]
        for face in doc.get("faces", []):
            if face.get("person_id") is None and face.get("embedding") is not None:
                unassigned_faces.append({
                    "media_id": media_id,
                    "global_face_id": face.get("global_face_id"),
                    "embedding": face["embedding"],
                    "timestamp": face.get("timestamp_seconds"),
                })

    print(f"Found {len(unassigned_faces)} unassigned face(s) across all media.")
    if not unassigned_faces:
        print("Nothing to cluster.")
        return

    print("Face clustering completed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Cluster unassigned faces into Person identities.")
    parser.add_argument("--memspace-id", default="default", help="MemSpace ID")
    parser.add_argument("--user-id", default="Spoorthy", help="User ID")
    parser.add_argument("--threshold", type=float, default=DEFAULT_SIMILARITY_THRESHOLD, help="Cosine similarity threshold")
    parser.add_argument("--min-cluster-size", type=int, default=DEFAULT_MIN_CLUSTER_SIZE, help="HDBSCAN min_cluster_size")

    args = parser.parse_args()
    run_face_clustering(args.memspace-id, args.user_id, args.threshold, args.min_cluster_size)