"""
One-off migration: backfills `captured_at` on MediaMetadata documents that
were written before that field was added to the pipeline.

This is why cluster.py found "0 media items" - it filters on captured_at
existing, and your already-ingested docs predate that field. Re-running the
full metadata_pipeline.py/video_pipeline.py would fix it too, but that
redoes YOLO/InsightFace/DeepFace/OCR/aesthetic/CLIP/captioning all over
again just to add one timestamp field. This does the cheap version:
re-reads EXIF (or falls back to file mtime) directly.

Usage:
    python backfill_captured_at.py
"""

import os
from datetime import datetime, timezone

from PIL import Image

from db import media_collection


def _parse_exif_datetime(raw_value):
    try:
        return datetime.strptime(raw_value, "%Y:%m:%d %H:%M:%S").replace(
            tzinfo=timezone.utc
        ).isoformat()
    except (ValueError, TypeError):
        return None


def _captured_at_for(doc):

    file_path = doc.get("file_path")

    if doc.get("media_type") == "Image" and file_path and os.path.isfile(file_path):
        try:
            with Image.open(file_path) as img:
                exif = img.getexif()

            for tag_id, value in (exif or {}).items():
                # 306 = DateTime, 36867 = DateTimeOriginal (standard EXIF tag ids)
                if tag_id in (306, 36867):
                    parsed = _parse_exif_datetime(str(value))
                    if parsed:
                        return parsed
        except Exception as e:
            print(f"  Could not read EXIF for {file_path}: {e}")

    if file_path and os.path.isfile(file_path):
        return datetime.fromtimestamp(os.path.getmtime(file_path), tz=timezone.utc).isoformat()

    # File no longer on disk - fall back to when the doc was first created
    if doc.get("created_at"):
        return doc["created_at"]

    return datetime.now(timezone.utc).isoformat()


def backfill():

    query = {"$or": [{"captured_at": {"$exists": False}}, {"captured_at": None}]}

    docs = list(media_collection.find(query))

    print(f"Found {len(docs)} document(s) missing captured_at.")

    updated = 0

    for doc in docs:
        captured_at = _captured_at_for(doc)

        update = {"captured_at": captured_at}

        # Also make sure event_id exists so it shows up consistently in
        # queries/exports, even though {"event_id": None} already matches
        # missing fields in Mongo.
        if "event_id" not in doc:
            update["event_id"] = None

        media_collection.update_one({"_id": doc["_id"]}, {"$set": update})
        updated += 1

        print(f"  {doc.get('file_name', doc['_id'])}: captured_at = {captured_at}")

    print(f"\nDone. Backfilled {updated} document(s).")


if __name__ == "__main__":
    backfill()
