"""
Event clustering for MemoryWeaver - fills in the previously empty cluster.py.

There's no separate "Event" collection in this app - `Memory` (server/models/Memory.js)
already IS the event concept: a title, a location, a date, a media list, a
timeline, and peopleIds. So this script's job is to group MediaMetadata
documents into Memory documents, not invent a new schema.

Clustering approach (deliberately simple and inspectable rather than a
black-box joint optimizer, given the personal-project scale here):

  1. Sort unresolved media (event_id: None) by captured_at.
  2. Walk through in time order. Start a new event whenever either:
       - the gap to the previous item exceeds TIME_GAP_HOURS, or
       - the GPS jump from the previous geotagged item exceeds
         LOCATION_SPLIT_KM (catches e.g. a same-day flight between cities,
         which a pure time-gap split would miss).
  3. Each resulting run of media becomes one Memory: title/location/date
     are derived from the cluster, peopleIds comes from step 3's face
     clustering (this is exactly why step 3 had to happen first), tags
     come from the most frequent detected objects, coverImage is the
     item with the highest aesthetic_score.

This only clusters media that isn't already part of an event. It does NOT
currently try to merge new photos into an existing nearby Memory - only
into brand-new ones. Worth revisiting once you're running this repeatedly
on a growing library rather than a one-time backfill.

Usage:
    python cluster.py --memspace-id default --user-id Spoorthy
    python cluster.py --time-gap-hours 8 --location-split-km 75
"""

import argparse
import math
import uuid
from collections import Counter
from datetime import datetime, timezone

from db import media_collection, db

memory_collection = db["memories"]

DEFAULT_TIME_GAP_HOURS = 6
DEFAULT_LOCATION_SPLIT_KM = 50
MIN_ITEMS_PER_EVENT = 1


# =====================================================
# STEP 1: pull unresolved media, sorted by time
# =====================================================

def pull_unresolved_media():

    cursor = media_collection.find(
        {"event_id": None, "captured_at": {"$ne": None}}
    )

    items = list(cursor)
    items.sort(key=lambda d: d["captured_at"])

    print(f"Found {len(items)} media item(s) without an event yet.")

    return items


# =====================================================
# STEP 2: time + location based segmentation
# =====================================================

def _haversine_km(lat1, lon1, lat2, lon2):

    R = 6371.0

    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)

    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2

    return 2 * R * math.asin(math.sqrt(a))


def segment_into_events(items, time_gap_hours, location_split_km):

    if not items:
        return []

    events = []
    current_event = [items[0]]
    last_geo = (items[0].get("latitude"), items[0].get("longitude"))

    for prev, item in zip(items, items[1:]):

        prev_time = datetime.fromisoformat(prev["captured_at"])
        curr_time = datetime.fromisoformat(item["captured_at"])
        gap_hours = (curr_time - prev_time).total_seconds() / 3600.0

        split = gap_hours > time_gap_hours

        lat, lon = item.get("latitude"), item.get("longitude")

        if not split and lat is not None and lon is not None \
                and last_geo[0] is not None and last_geo[1] is not None:

            distance_km = _haversine_km(last_geo[0], last_geo[1], lat, lon)

            if distance_km > location_split_km:
                split = True

        if split:
            events.append(current_event)
            current_event = [item]
        else:
            current_event.append(item)

        if lat is not None and lon is not None:
            last_geo = (lat, lon)

    events.append(current_event)

    events = [e for e in events if len(e) >= MIN_ITEMS_PER_EVENT]

    print(f"Segmented into {len(events)} event(s).")

    return events


# =====================================================
# STEP 3: build a Memory document from one event's media
# =====================================================

def _most_common_location(items):

    locations = [i["location"] for i in items if i.get("location") and i["location"] != "Unknown"]

    if not locations:
        return "Unknown"

    return Counter(locations).most_common(1)[0][0]


def _format_date_range(items):

    times = sorted(datetime.fromisoformat(i["captured_at"]) for i in items)
    start, end = times[0], times[-1]

    if start.date() == end.date():
        return start.strftime("%B %d, %Y")

    if start.year == end.year and start.month == end.month:
        return f"{start.strftime('%B %d')}-{end.strftime('%d, %Y')}"

    return f"{start.strftime('%b %d, %Y')} - {end.strftime('%b %d, %Y')}"


def _top_tags(items, limit=8):

    counter = Counter()

    for item in items:
        for obj in item.get("objects", []):
            counter[obj["name"]] += 1

    return [name for name, _ in counter.most_common(limit)]


def _collect_people(items):

    people = set()

    for item in items:
        for face in item.get("faces", []):
            if face.get("person_id"):
                people.add(face["person_id"])

    return sorted(people)


def _pick_cover_image(items):

    scored = [i for i in items if i.get("aesthetic_score") is not None]

    if scored:
        return max(scored, key=lambda i: i["aesthetic_score"])

    return items[0]


def _build_media_items(items):

    media = []

    for item in items:
        media.append({
            "id": item["media_id"],
            # Placeholder until these are uploaded to actual cloud storage -
            # local file_path for now, swap for the real CDN/storage URL
            # once that step exists in the pipeline.
            "url": item.get("file_path", ""),
            "publicId": item["media_id"],
            "caption": item.get("caption", ""),
            "source": item.get("source", ""),
            "timestamp": item.get("captured_at", ""),
        })

    return media


def _build_timeline(items, chunk_hours=2):
    """
    Light sub-grouping within the event, purely for the Memory.timeline
    field - splits the event's own media by the same time-gap idea, but
    at a finer grain (default 2h) so a full-day event still reads as a
    sequence of moments rather than one flat pile of media.
    """

    if not items:
        return []

    chunks = []
    current = [items[0]]

    for prev, item in zip(items, items[1:]):
        prev_time = datetime.fromisoformat(prev["captured_at"])
        curr_time = datetime.fromisoformat(item["captured_at"])

        if (curr_time - prev_time).total_seconds() / 3600.0 > chunk_hours:
            chunks.append(current)
            current = [item]
        else:
            current.append(item)

    chunks.append(current)

    timeline = []

    for chunk in chunks:
        top_tags = _top_tags(chunk, limit=1)
        chunk_time = datetime.fromisoformat(chunk[0]["captured_at"])

        timeline.append({
            "title": top_tags[0].title() if top_tags else "Moment",
            "time": chunk_time.strftime("%I:%M %p"),
            "location": _most_common_location(chunk),
            "description": chunk[0].get("caption", ""),
            "media": _build_media_items(chunk),
        })

    return timeline


def build_memory_document(event_items, memspace_id, user_id):

    location = _most_common_location(event_items)
    date_str = _format_date_range(event_items)
    cover = _pick_cover_image(event_items)

    title = f"{location} - {date_str}" if location != "Unknown" else f"Memory - {date_str}"

    document = {
        "userId": user_id,
        "memSpaceId": memspace_id,
        "title": title,
        "subtitle": date_str,
        "description": "",
        "coverImage": cover.get("file_path", ""),
        "location": location,
        "dateFormatted": date_str,
        "mediaCount": len(event_items),
        "media": _build_media_items(event_items),
        "aiSummary": "",  # left for a future LLM-summarization step
        "sources": [{"name": "AI Pipeline", "count": len(event_items)}],
        "timeline": _build_timeline(event_items),
        "peopleIds": _collect_people(event_items),
        "tags": _top_tags(event_items),
        "restrictedUsers": [],
        "isFavorite": False,
        "isArchived": False,
        "requestId": str(uuid.uuid4()),
    }

    return document


# =====================================================
# ORCHESTRATION
# =====================================================

def run_event_clustering(memspace_id="default", user_id="Spoorthy",
                          time_gap_hours=DEFAULT_TIME_GAP_HOURS,
                          location_split_km=DEFAULT_LOCATION_SPLIT_KM):

    items = pull_unresolved_media()

    if not items:
        print("Nothing to do.")
        return

    events = segment_into_events(items, time_gap_hours, location_split_km)

    for event_items in events:

        document = build_memory_document(event_items, memspace_id, user_id)

        now = datetime.now(timezone.utc).isoformat()
        document["createdAt"] = now
        document["updatedAt"] = now

        result = memory_collection.insert_one(document)
        event_id = str(result.inserted_id)

        media_ids = [i["media_id"] for i in event_items]

        media_collection.update_many(
            {"media_id": {"$in": media_ids}},
            {"$set": {"event_id": event_id}}
        )

        print(f"  Created Memory '{document['title']}' "
              f"({len(event_items)} media, {len(document['peopleIds'])} people, event_id={event_id})")

    print(f"\nDone. Created {len(events)} Memory document(s).")


if __name__ == "__main__":

    parser = argparse.ArgumentParser(
        description="Cluster unresolved media into Memory (event) documents."
    )
    parser.add_argument("--memspace-id", default="default")
    parser.add_argument("--user-id", default="Spoorthy")
    parser.add_argument("--time-gap-hours", type=float, default=DEFAULT_TIME_GAP_HOURS,
                         help="Start a new event when the gap since the last item exceeds this many hours")
    parser.add_argument("--location-split-km", type=float, default=DEFAULT_LOCATION_SPLIT_KM,
                         help="Start a new event when the GPS jump since the last geotagged item exceeds this many km")

    args = parser.parse_args()

    run_event_clustering(
        memspace_id=args.memspace_id,
        user_id=args.user_id,
        time_gap_hours=args.time_gap_hours,
        location_split_km=args.location_split_km,
    )