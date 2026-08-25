"""
Face clustering / person-identity resolution for MemoryWeaver.

Takes the faces already sitting in MediaMetadata (from metadata_pipeline.py
and video_pipeline.py, each currently with person_id: None) and resolves
them into stable Person identities:

  1. Faces are first compared against centroids of ALREADY-KNOWN people
     (cosine similarity). A close enough match gets that person's id
     directly - this is what makes the pipeline incremental: run it
     again after adding 50 new photos and people you've already named
     don't get reshuffled.

  2. Whatever's left (new faces that don't match anyone known) gets
     clustered among itself with HDBSCAN - same tool as hbd_scan.py,
     applied to face embeddings instead of whole-image embeddings.
     Each resulting cluster becomes a brand-new Person; genuine outliers
     (a cluster of one, e.g. a stranger in the background) are left
     unresolved for a future run once more photos of them exist.

  3. person_id is written back onto the exact face via its
     global_face_id (added in the last patch to metadata_pipeline.py /
     video_pipeline.py) - no need to touch the rest of the document.

  4. A lightweight Person profile is upserted into `persons` (matching
     the existing Person.js schema) ONLY on first sighting, so any name/
     avatar/bio a user later adds through the app is never clobbered by
     a re-run of this script.

Usage:
    python face_clustering.py --memspace-id default --user-id Spoorthy
    python face_clustering.py --threshold 0.45 --min-cluster-size 2
"""

import argparse
from datetime import datetime, timezone

import numpy as np
import hdbscan

from db import media_collection, db

person_collection = db["persons"]
person_embeddings_collection = db["person_embeddings"]

DEFAULT_MATCH_THRESHOLD = 0.42   # cosine similarity - same identity if >= this
DEFAULT_MIN_CLUSTER_SIZE = 2     # a person can be "known" from just 2 photos
DEFAULT_MIN_SAMPLES = 1


# =====================================================
# STEP 1: pull every face that hasn't been resolved yet
# =====================================================

def pull_unresolved_faces():
    """
    Returns a list of dicts: {global_face_id, media_id, embedding (np.array)}
    for every face across all media (image + video) with person_id still None.
    """

    unresolved = []

    cursor = media_collection.find(
        {"faces.person_id": None},
        {"media_id": 1, "faces": 1}
    )

    for doc in cursor:
        for face in doc.get("faces", []):
            if face.get("person_id") is not None:
                continue

            embedding = face.get("embedding")
            if not embedding:
                continue

            unresolved.append({
                "global_face_id": face["global_face_id"],
                "media_id": doc["media_id"],
                "embedding": np.array(embedding, dtype=np.float32),
            })

    print(f"Found {len(unresolved)} unresolved face(s).")

    return unresolved


# =====================================================
# STEP 2: load known people
# =====================================================

def load_existing_centroids(memspace_id):

    centroids = {}

    for doc in person_embeddings_collection.find({"memSpaceId": memspace_id}):
        centroids[doc["key"]] = {
            "centroid": np.array(doc["centroid"], dtype=np.float32),
            "embedding_count": doc["embedding_count"],
        }

    print(f"Loaded {len(centroids)} known person centroid(s).")

    return centroids


def _cosine_similarity(a, b):
    denom = (np.linalg.norm(a) * np.linalg.norm(b))
    if denom == 0:
        return 0.0
    return float(np.dot(a, b) / denom)


# =====================================================
# STEP 3: match against known people, queue the rest
# =====================================================

def match_or_queue(unresolved_faces, centroids, threshold):

    matches = []     # (face, person_key, similarity)
    pending = []      # faces with no good match

    for face in unresolved_faces:

        best_key, best_sim = None, -1.0

        for key, info in centroids.items():
            sim = _cosine_similarity(face["embedding"], info["centroid"])
            if sim > best_sim:
                best_key, best_sim = key, sim

        if best_key is not None and best_sim >= threshold:
            matches.append((face, best_key, best_sim))
        else:
            pending.append(face)

    print(f"Matched {len(matches)} face(s) to known people. "
          f"{len(pending)} face(s) remain unmatched.")

    return matches, pending


# =====================================================
# STEP 4: cluster whatever's left into new identities
# =====================================================

def cluster_pending(pending_faces, min_cluster_size, min_samples):

    if len(pending_faces) < min_cluster_size:
        print("Not enough unmatched faces to form a new cluster yet.")
        return {}, pending_faces

    embeddings = np.array([f["embedding"] for f in pending_faces])

    # Normalize so euclidean distance in HDBSCAN behaves like cosine distance
    norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
    norms[norms == 0] = 1
    normalized = embeddings / norms

    clusterer = hdbscan.HDBSCAN(
        min_cluster_size=min_cluster_size,
        min_samples=min_samples,
        metric="euclidean"
    )

    labels = clusterer.fit_predict(normalized)

    clusters = {}
    outliers = []

    for face, label, norm_embedding in zip(pending_faces, labels, normalized):
        if label == -1:
            outliers.append(face)
        else:
            clusters.setdefault(label, {"faces": [], "embeddings": []})
            clusters[label]["faces"].append(face)
            clusters[label]["embeddings"].append(norm_embedding)

    print(f"Formed {len(clusters)} new identity cluster(s) from unmatched faces. "
          f"{len(outliers)} face(s) remain outliers for a future run.")

    return clusters, outliers


# =====================================================
# STEP 5: persist people + centroids
# =====================================================

def _next_person_key(memspace_id):

    count = person_collection.count_documents({"memSpaceId": memspace_id})
    return f"person_{count + 1:04d}"


def upsert_new_person(key, centroid, embedding_count, memspace_id, user_id):

    now = datetime.now(timezone.utc).isoformat()

    person_embeddings_collection.update_one(
        {"key": key, "memSpaceId": memspace_id},
        {"$set": {
            "key": key,
            "memSpaceId": memspace_id,
            "centroid": centroid.tolist(),
            "embedding_count": embedding_count,
            "updated_at": now,
        }},
        upsert=True
    )

    # $setOnInsert so re-running this script never overwrites a name/avatar/
    # bio the user has since set through the app.
    person_collection.update_one(
        {"key": key, "memSpaceId": memspace_id},
        {"$setOnInsert": {
            "userId": user_id,
            "memSpaceId": memspace_id,
            "key": key,
            "name": f"Unknown Person ({key})",
            "relation": "",
            "avatar": "",
            "bio": "",
            "recentMemory": "",
            "sharedMemories": [],
        }},
        upsert=True
    )


def update_matched_centroid(key, existing_centroid, existing_count, new_embeddings, memspace_id):

    total = existing_count + len(new_embeddings)

    running_sum = existing_centroid * existing_count + np.sum(new_embeddings, axis=0)
    new_centroid = running_sum / total

    person_embeddings_collection.update_one(
        {"key": key, "memSpaceId": memspace_id},
        {"$set": {
            "centroid": new_centroid.tolist(),
            "embedding_count": total,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }}
    )


# =====================================================
# STEP 6: write person_id back onto the exact face
# =====================================================

def write_back_person_id(media_id, global_face_id, person_key):

    media_collection.update_one(
        {"media_id": media_id, "faces.global_face_id": global_face_id},
        {"$set": {"faces.$.person_id": person_key}}
    )


# =====================================================
# ORCHESTRATION
# =====================================================

def run_face_clustering(memspace_id="default", user_id="Spoorthy",
                         threshold=DEFAULT_MATCH_THRESHOLD,
                         min_cluster_size=DEFAULT_MIN_CLUSTER_SIZE,
                         min_samples=DEFAULT_MIN_SAMPLES):

    unresolved = pull_unresolved_faces()

    if not unresolved:
        print("Nothing to do.")
        return

    centroids = load_existing_centroids(memspace_id)

    matches, pending = match_or_queue(unresolved, centroids, threshold)

    # --- write back matches, and grow each matched person's centroid ---
    matches_by_key = {}
    for face, key, sim in matches:
        matches_by_key.setdefault(key, []).append(face)

    for key, faces in matches_by_key.items():
        info = centroids[key]
        update_matched_centroid(
            key, info["centroid"], info["embedding_count"],
            [f["embedding"] for f in faces], memspace_id
        )
        for face in faces:
            write_back_person_id(face["media_id"], face["global_face_id"], key)

    # --- cluster the rest into new people ---
    clusters, outliers = cluster_pending(pending, min_cluster_size, min_samples)

    for label, cluster_info in clusters.items():
        centroid = np.mean(cluster_info["embeddings"], axis=0)
        key = _next_person_key(memspace_id)

        upsert_new_person(key, centroid, len(cluster_info["faces"]), memspace_id, user_id)

        for face in cluster_info["faces"]:
            write_back_person_id(face["media_id"], face["global_face_id"], key)

        print(f"  New person '{key}' created from {len(cluster_info['faces'])} face(s).")

    print(f"\nDone. {len(matches)} face(s) matched to existing people, "
          f"{sum(len(c['faces']) for c in clusters.values())} face(s) formed "
          f"{len(clusters)} new people, {len(outliers)} face(s) still unresolved.")


if __name__ == "__main__":

    parser = argparse.ArgumentParser(
        description="Cluster unresolved faces in MediaMetadata into Person identities."
    )
    parser.add_argument("--memspace-id", default="default")
    parser.add_argument("--user-id", default="Spoorthy")
    parser.add_argument("--threshold", type=float, default=DEFAULT_MATCH_THRESHOLD,
                         help="Cosine similarity above which a face is considered the same person (default: 0.42)")
    parser.add_argument("--min-cluster-size", type=int, default=DEFAULT_MIN_CLUSTER_SIZE)
    parser.add_argument("--min-samples", type=int, default=DEFAULT_MIN_SAMPLES)

    args = parser.parse_args()

    run_face_clustering(
        memspace_id=args.memspace_id,
        user_id=args.user_id,
        threshold=args.threshold,
        min_cluster_size=args.min_cluster_size,
        min_samples=args.min_samples,
    )