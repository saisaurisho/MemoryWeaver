"""
Unified metadata extraction pipeline for MemoryWeaver.

This replaces the previous split between:
  - metadata.py   -> EXIF/GPS only, wrote straight to Mongo
  - agent.py      -> CLIP/YOLO/faces/emotions/OCR/aesthetic, printed to console
  - image_captioning.py -> captioning, never called from agent.py

Every image is now processed once and produces ONE MongoDB document
containing all of the above, plus placeholders (person_id on each face,
event_id on the document) that the later face-clustering and
event-clustering steps will fill in. CLIP embeddings are pushed to the
existing local Milvus Lite store (memory.db) instead of loose .npy files,
keyed by the same media_id used in Mongo so the two stores stay linked.

Usage:
    python metadata_pipeline.py --input uploads/photo.jpg
    python metadata_pipeline.py --input uploads/ --uploaded-by Spoorthy
"""

import argparse
import hashlib
import os
import struct
import traceback
from datetime import datetime, timezone

from PIL import Image
from PIL.ExifTags import TAGS, GPSTAGS
from pymongo.errors import PyMongoError
from geopy.geocoders import Nominatim
from geopy.exc import GeopyError

try:
    from extractors.embed import generate_embedding
    from extractors.yolo import detect_objects
    from extractors.facedemo import detect_faces
    from extractors.deepFace import detect_emotions
    from extractors.ocr import extract_text
    from extractors.aesthetic import calculate_aesthetic_score
    from extractors.caption import generate_caption
    from core.db import (
        db, media_collection, milvus_client,
        MONGO_DB_NAME, MONGO_COLLECTION_NAME,
        MILVUS_DB_PATH, MILVUS_COLLECTION_NAME, EMBEDDING_DIM,
    )
except ImportError:
    from embed import generate_embedding
    from yolo import detect_objects
    from facedemo import detect_faces
    from deepFace import detect_emotions
    from ocr import extract_text
    from aesthetic import calculate_aesthetic_score
    from caption import generate_caption
    from db import (
        db, media_collection, milvus_client,
        MONGO_DB_NAME, MONGO_COLLECTION_NAME,
        MILVUS_DB_PATH, MILVUS_COLLECTION_NAME, EMBEDDING_DIM,
    )


# =====================================================
# CONFIG
# =====================================================

SUPPORTED_IMAGE_EXTENSIONS = (".jpg", ".jpeg", ".png", ".webp")


# =====================================================
# CONNECTIONS
# =====================================================

geolocator = Nominatim(user_agent="MemoryWeaver")


# =====================================================
# IDENTITY: stable media_id derived from file content
# =====================================================

def compute_media_id(file_path):
    """
    Hash the file bytes so re-running the pipeline on the same file
    upserts the same document instead of creating a duplicate with a
    fresh random uuid (the old behaviour in metadata.py).
    """

    hasher = hashlib.sha256()

    with open(file_path, "rb") as f:
        for chunk in iter(lambda: f.read(8192), b""):
            hasher.update(chunk)

    digest = hasher.digest()

    media_id = digest.hex()

    # Milvus primary key here is int64, so also derive a numeric id
    # from the same hash (first 8 bytes) instead of a second random id.
    milvus_id = struct.unpack(">q", digest[:8])[0] & 0x7FFFFFFFFFFFFFFF

    return media_id, milvus_id


# =====================================================
# EXIF / GPS  (refactored from metadata.py)
# =====================================================

def _convert_to_degrees(value):

    d = value[0][0] / value[0][1]
    m = value[1][0] / value[1][1]
    s = value[2][0] / value[2][1]

    return d + (m / 60.0) + (s / 3600.0)


def _parse_exif_datetime(raw_value):
    """EXIF stores 'DateTimeOriginal' as e.g. '2024:05:12 14:23:01'."""

    try:
        return datetime.strptime(raw_value, "%Y:%m:%d %H:%M:%S").replace(
            tzinfo=timezone.utc
        ).isoformat()
    except (ValueError, TypeError):
        return None


def extract_file_and_exif(image_path, pil_image):
    """Returns (file_info, exif_tags, location_info) for one image."""

    file_info = {
        "file_name": os.path.basename(image_path),
        "file_path": os.path.abspath(image_path),
        "file_size": os.path.getsize(image_path),
        "resolution": f"{pil_image.width} x {pil_image.height}",
        "media_type": "Image",
    }

    exif_tags = {}
    location_info = {
        "location": "Unknown",
        "latitude": None,
        "longitude": None,
    }

    exif = pil_image.getexif()

    if not exif:
        # No EXIF at all - fall back to file modification time so this
        # media item can still be placed on the timeline for event clustering.
        file_info["captured_at"] = datetime.fromtimestamp(
            os.path.getmtime(image_path), tz=timezone.utc
        ).isoformat()
        return file_info, exif_tags, location_info

    gps_data = {}
    captured_at = None

    for tag_id, value in exif.items():

        tag = TAGS.get(tag_id, tag_id)

        if tag == "GPSInfo":
            for key in value:
                gps_tag = GPSTAGS.get(key, key)
                gps_data[gps_tag] = value[key]
        else:
            exif_tags[str(tag)] = str(value)

            if tag in ("DateTimeOriginal", "DateTime") and captured_at is None:
                captured_at = _parse_exif_datetime(str(value))

    file_info["captured_at"] = captured_at or datetime.fromtimestamp(
        os.path.getmtime(image_path), tz=timezone.utc
    ).isoformat()

    if not gps_data:
        return file_info, exif_tags, location_info

    try:
        lat = _convert_to_degrees(gps_data["GPSLatitude"])

        if gps_data.get("GPSLatitudeRef") != "N":
            lat = -lat

        lon = _convert_to_degrees(gps_data["GPSLongitude"])

        if gps_data.get("GPSLongitudeRef") != "E":
            lon = -lon

        location_info["latitude"] = lat
        location_info["longitude"] = lon

        try:
            place = geolocator.reverse((lat, lon), timeout=5)

            if place:
                location_info["location"] = place.address

        except GeopyError as geo_err:
            location_info["location"] = f"Lookup failed: {geo_err}"

    except (KeyError, ZeroDivisionError, TypeError):
        # Malformed GPS block - keep lat/lon as None, don't crash the item
        pass

    return file_info, exif_tags, location_info


# =====================================================
# PER-MODULE RUNNER
#
# Every AI module gets the same try/except treatment as agent.py did,
# but results now land in a shared `status` dict instead of just being
# printed, so a partial failure (e.g. no face in frame) is visible in
# the stored document rather than silently dropped.
# =====================================================

def _run_module(name, fn, *args):

    try:
        return fn(*args), "ok"

    except Exception as e:
        print(f"  [{name}] failed: {e}")
        return {"error": str(e)}, "error"


# =====================================================
# MAIN: process a single image end-to-end
# =====================================================

def process_image(image_path, uploaded_by="Spoorthy", source="Local Upload"):

    print(f"\n=== Processing {image_path} ===")

    pil_image = Image.open(image_path)

    media_id, milvus_id = compute_media_id(image_path)

    file_info, exif_tags, location_info = extract_file_and_exif(image_path, pil_image)

    status = {}

    embedding_result, status["embedding"] = _run_module(
        "CLIP", generate_embedding, image_path
    )
    caption_result, status["caption"] = _run_module(
        "Caption", generate_caption, image_path
    )
    objects_result, status["objects"] = _run_module(
        "YOLO", detect_objects, image_path
    )
    faces_result, status["faces"] = _run_module(
        "InsightFace", detect_faces, image_path
    )
    emotions_result, status["emotions"] = _run_module(
        "DeepFace", detect_emotions, image_path
    )
    ocr_result, status["ocr"] = _run_module(
        "OCR", extract_text, image_path
    )
    aesthetic_result, status["aesthetic"] = _run_module(
        "Aesthetic", calculate_aesthetic_score, image_path
    )

    # Attach a person_id placeholder to every detected face. Step 3
    # (face clustering) will fill these in; leaving them here now means
    # the schema doesn't change shape later.
    faces_list = []
    if status["faces"] == "ok":
        for face in faces_result.get("faces", []):
            face_copy = dict(face)
            face_copy["person_id"] = None
            # Stable id so face_clustering.py can update this exact face later
            # via arrayFilters, instead of rewriting the whole faces array.
            face_copy["global_face_id"] = f"{media_id}_face_{face['face_id']}"
            faces_list.append(face_copy)

    now = datetime.now(timezone.utc).isoformat()

    document = {
        "media_id": media_id,
        **file_info,
        "exif": exif_tags,
        "location": location_info["location"],
        "latitude": location_info["latitude"],
        "longitude": location_info["longitude"],
        "uploaded_by": uploaded_by,
        "owner": uploaded_by,
        "source": source,
        "caption": caption_result.get("caption", "") if status["caption"] == "ok" else "",
        "objects": objects_result.get("objects", []) if status["objects"] == "ok" else [],
        "faces": faces_list,
        "face_count": len(faces_list),
        "emotions": emotions_result.get("emotions", []) if status["emotions"] == "ok" else [],
        "ocr_text": ocr_result.get("text", []) if status["ocr"] == "ok" else [],
        "aesthetic_score": aesthetic_result.get("score") if status["aesthetic"] == "ok" else None,
        "embedding_stored": status["embedding"] == "ok",
        # Filled in by later pipeline steps:
        "event_id": None,
        # Per-module success/error, so partial failures are visible
        # in the stored doc instead of only in console output:
        "processing_status": status,
        "updated_at": now,
    }

    # Preserve original created_at across re-runs of the same file
    existing = media_collection.find_one({"media_id": media_id}, {"created_at": 1})
    document["created_at"] = existing["created_at"] if existing else now

    try:
        media_collection.update_one(
            {"media_id": media_id},
            {"$set": document},
            upsert=True
        )
        print(f"  Stored Mongo doc for {file_info['file_name']} (media_id={media_id[:12]}...)")

    except PyMongoError as e:
        print(f"  Mongo write failed for {image_path}: {e}")
        return None

    if status["embedding"] == "ok":
        try:
            milvus_client.upsert(
                collection_name=MILVUS_COLLECTION_NAME,
                data=[{
                    "id": milvus_id,
                    # generate_embedding() returns {"embedding": [...], "dimension": N} -
                    # unwrap it, don't push the whole dict as the vector.
                    "vector": embedding_result["embedding"],
                    "media_id": media_id,
                    "file_name": file_info["file_name"],
                }]
            )
            print(f"  Stored embedding in Milvus (id={milvus_id})")

        except Exception as e:
            print(f"  Milvus write failed for {image_path}: {e}")

    return document


# =====================================================
# BATCH DRIVER
# =====================================================

def process_path(input_path, uploaded_by="Spoorthy"):

    results = []

    if os.path.isdir(input_path):
        files = sorted(os.listdir(input_path))

        for file_name in files:
            if not file_name.lower().endswith(SUPPORTED_IMAGE_EXTENSIONS):
                continue

            full_path = os.path.join(input_path, file_name)

            try:
                doc = process_image(full_path, uploaded_by=uploaded_by)
                if doc:
                    results.append(doc)

            except Exception:
                print(f"Skipping {full_path} due to unexpected error:")
                traceback.print_exc()

    elif os.path.isfile(input_path):
        doc = process_image(input_path, uploaded_by=uploaded_by)
        if doc:
            results.append(doc)

    else:
        raise FileNotFoundError(f"No such file or directory: {input_path}")

    return results


# =====================================================
# CLI
# =====================================================

if __name__ == "__main__":

    parser = argparse.ArgumentParser(
        description="Run the unified metadata extraction pipeline on an image or a folder of images."
    )
    parser.add_argument("--input", required=True, help="Path to an image file or a folder of images")
    parser.add_argument("--uploaded-by", default="Spoorthy", help="Value to store in uploaded_by / owner")

    args = parser.parse_args()

    docs = process_path(args.input, uploaded_by=args.uploaded_by)

    print(f"\nDone. Processed {len(docs)} item(s).")