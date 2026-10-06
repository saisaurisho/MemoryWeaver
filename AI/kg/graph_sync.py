"""
Writes the live Memory -> Event -> Media (-> Person / ObjectDetection /
ObjectConcept) graph into Neo4j, scoped and idempotent, for one Memory at
a time. Called by AI/tasks/graph_tasks.py after event detection has
already resolved Event membership (AI/kg/event_detection.py) and Node
has persisted the result (see server/routes/internal.js's
/memories/:id/events/sync route).

Deliberately reuses AI/standalone/kg_ingest.py's graphKey scheme and
slugify helper rather than reimplementing them - "userId:memSpaceId:
type:localId" is the one identity scheme this whole project uses for
Neo4j, standalone or live, and it must stay the single implementation.

STALE-DATA RECONCILIATION (this revision):
Every write function in this module now follows one rule: for any edge
type (or node) whose "current truth" set is known at write time, MERGE
the current truth AND explicitly remove anything that used to be true
and no longer is. Nodes/edges outside the caller's current scope (other
Memories' data, ObjectConcept/Place nodes possibly shared elsewhere) are
deliberately left untouched - only what THIS call has authoritative
knowledge of gets reconciled. See the stale-data audit this revision
fixes for the case-by-case reasoning.
"""

from __future__ import annotations

import os
import sys

KG_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(KG_DIR)
for d in [AI_DIR, os.path.join(AI_DIR, "standalone")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

from standalone.kg_ingest import make_graph_key, _slugify  # noqa: E402  (reused, not reimplemented)


def ensure_live_constraints(driver):
    """
    Same idea as kg_ingest.py::ensure_constraints, plus the one new node
    type this design adds (Memory) and its containment edge. Safe to call
    repeatedly (IF NOT EXISTS).
    """
    statements = [
        "CREATE CONSTRAINT live_memory_graphkey IF NOT EXISTS FOR (mem:Memory) REQUIRE mem.graphKey IS UNIQUE",
        "CREATE CONSTRAINT live_event_graphkey  IF NOT EXISTS FOR (e:Event) REQUIRE e.graphKey IS UNIQUE",
        "CREATE CONSTRAINT live_media_graphkey  IF NOT EXISTS FOR (m:Media) REQUIRE m.graphKey IS UNIQUE",
        "CREATE CONSTRAINT live_person_graphkey IF NOT EXISTS FOR (p:Person) REQUIRE p.graphKey IS UNIQUE",
        "CREATE CONSTRAINT live_place_graphkey  IF NOT EXISTS FOR (pl:Place) REQUIRE pl.graphKey IS UNIQUE",
        "CREATE CONSTRAINT live_objectconcept_graphkey   IF NOT EXISTS FOR (oc:ObjectConcept) REQUIRE oc.graphKey IS UNIQUE",
        "CREATE CONSTRAINT live_objectdetection_graphkey IF NOT EXISTS FOR (od:ObjectDetection) REQUIRE od.graphKey IS UNIQUE",
        "CREATE INDEX live_memory_scope IF NOT EXISTS FOR (mem:Memory) ON (mem.userId, mem.memSpaceId)",
        "CREATE INDEX live_event_scope  IF NOT EXISTS FOR (e:Event) ON (e.userId, e.memSpaceId)",
        "CREATE INDEX live_media_scope  IF NOT EXISTS FOR (m:Media) ON (m.userId, m.memSpaceId)",
    ]
    with driver.session() as session:
        for stmt in statements:
            session.run(stmt)
        # Seed edge types into Neo4j's catalog so query planners don't warn
        try:
            session.run("""
            MERGE (n:_MW_SchemaInit {id: '_mw_type_init'})
            MERGE (n)-[:DEPICTS]->(n)
            MERGE (n)-[:APPEARS_IN]->(n)
            MERGE (n)-[:FEATURED_IN]->(n)
            MERGE (n)-[:LOCATED_AT]->(n)
            MERGE (n)-[:PART_OF]->(n)
            MERGE (n)-[:CONTAINS_DETECTION]->(n)
            MERGE (n)-[:INSTANCE_OF]->(n)
            MERGE (n)-[:APPEARS_WITH]->(n)
            WITH n
            DETACH DELETE n
            """)
        except Exception:
            pass


def sync_memory_graph(driver, user_id, mem_space_id, memory, events, media_items, removed_event_ids=None):
    """
    Writes/updates the full graph for ONE Memory, and reconciles every
    relationship type against the CURRENT truth passed in - not just
    Media-[:PART_OF]->Event as in the previous revision.

      (Memory)<-[:PART_OF]-(Event)<-[:PART_OF]-(Media)
      (Event)-[:LOCATED_AT]->(Place)
      (Person)-[:APPEARS_IN]->(Media)
      (Person)-[:FEATURED_IN]->(Event)
      (Media)-[:CONTAINS_DETECTION]->(ObjectDetection)-[:INSTANCE_OF]->(ObjectConcept)
      (Person)-[:APPEARS_WITH]-(Person)          [derived]

    Parameters
    ----------
    memory : {"memory_id", "title"}
    events : list of CURRENT (surviving) Event dicts - see
             event_detection.reconcile_events(). Each already has a
             stable "_id".
    media_items : canonical media dicts, one per Memory.media[] item -
             see event_detection.py's module docstring for the shape.
    removed_event_ids : Mongo _ids of Event documents that are no longer
             valid for this Memory as of this run - i.e. every id in
             reconcile_events()'s orphaned_ids PLUS every id absorbed by
             a merge (event["merged_from"]). Their Neo4j Event nodes,
             and every relationship touching them, are removed entirely
             (DETACH DELETE) - "orphaned in Mongo" is treated as "no
             longer part of the graph" (Mongo keeps the soft-deleted
             record for review; Neo4j does not carry ghosts).

    Idempotent: running this twice with an unchanged `events`/
    `media_items`/`removed_event_ids` produces zero net changes on the
    second run - every MERGE reapplies identical values, and every
    reconciliation DELETE finds nothing left to remove, because the
    first run already converged the graph to that same truth.
    """

    media_by_id = {m["media_id"]: m for m in media_items}

    memory_row = {
        "graphKey": make_graph_key(user_id, mem_space_id, "memory", memory["memory_id"]),
        "userId": user_id, "memSpaceId": mem_space_id,
        "memoryId": memory["memory_id"], "title": memory.get("title", ""),
    }

    event_rows = []
    media_rows = []
    detection_rows = []
    person_appears_in_rows = []
    person_featured_in_rows = []
    part_of_event_media_ids = {}   # eventGraphKey -> [mediaGraphKey, ...]      (current truth)
    appears_in_by_media = {}       # mediaGraphKey -> [personGraphKey, ...]     (current truth, incl. empty)
    featured_in_by_event = {}      # eventGraphKey -> [personGraphKey, ...]     (current truth, incl. empty)
    detections_by_media = {}       # mediaGraphKey -> [detectionGraphKey, ...]  (current truth, incl. empty)

    for event in events:
        if not event.get("_id"):
            # Caller error - every event reaching this function must
            # already have a stable Mongo _id from reconcile_events().
            raise ValueError(f"sync_memory_graph received an event with no _id: {event}")

        event_graph_key = make_graph_key(user_id, mem_space_id, "event", str(event["_id"]))
        location = (event.get("location") or "").strip()
        has_place = bool(location) and location.lower() != "unknown"

        event_rows.append({
            "graphKey": event_graph_key,
            "userId": user_id, "memSpaceId": mem_space_id,
            "eventId": str(event["_id"]),
            "title": event.get("title", ""),
            "dateStart": event.get("date_start"),
            "dateEnd": event.get("date_end"),
            "algorithmVersion": event.get("algorithm_version"),
            "confidence": event.get("confidence"),
            "memoryGraphKey": memory_row["graphKey"],
            "placeGraphKey": make_graph_key(user_id, mem_space_id, "place", _slugify(location)) if has_place else None,
            "placeName": location,
            "placeLatitude": event.get("latitude"),
            "placeLongitude": event.get("longitude"),
        })

        current_media_graph_keys = []
        for media_id in event["media_ids"]:
            media_graph_key = make_graph_key(user_id, mem_space_id, "media", media_id)
            current_media_graph_keys.append(media_graph_key)
            item = media_by_id.get(media_id, {})

            media_rows.append({
                "graphKey": media_graph_key,
                "userId": user_id, "memSpaceId": mem_space_id,
                "mediaId": media_id,
                "eventGraphKey": event_graph_key,
                "file_name": item.get("file_name", ""),
                "url": item.get("url") or item.get("path") or "",
                "media_type": item.get("media_type", "Image"),
                "caption": item.get("caption", ""),
                "captured_at": item.get("captured_at"),
                "aesthetic_score": item.get("aesthetic_score"),
                "cameraMake": item.get("camera_make"),
                "cameraModel": item.get("camera_model"),
            })

            current_detection_keys = []
            for idx, obj in enumerate(item.get("objects") or []):
                name = obj.get("name")
                if not name:
                    continue
                detection_graph_key = make_graph_key(user_id, mem_space_id, "objectdetection", f"{media_id}:{idx}")
                current_detection_keys.append(detection_graph_key)
                detection_rows.append({
                    "mediaGraphKey": media_graph_key,
                    "detectionGraphKey": detection_graph_key,
                    "conceptGraphKey": make_graph_key(user_id, mem_space_id, "objectconcept", _slugify(name)),
                    "name": name,
                    "confidence": obj.get("confidence"),
                    "boundingBox": obj.get("bbox"),
                    "detectionModel": obj.get("detection_model", "yolo11n"),
                })
            detections_by_media[media_graph_key] = current_detection_keys

            person_keys_for_media = [
                make_graph_key(user_id, mem_space_id, "person", pk)
                for pk in (item.get("person_keys") or [])
            ]
            appears_in_by_media[media_graph_key] = person_keys_for_media
            for person_graph_key in person_keys_for_media:
                person_appears_in_rows.append({
                    "personGraphKey": person_graph_key,
                    "mediaGraphKey": media_graph_key,
                })

        part_of_event_media_ids[event_graph_key] = current_media_graph_keys

        event_person_keys = [
            make_graph_key(user_id, mem_space_id, "person", pk)
            for pk in event.get("person_keys", [])
        ]
        featured_in_by_event[event_graph_key] = event_person_keys
        for person_graph_key in event_person_keys:
            person_featured_in_rows.append({
                "personGraphKey": person_graph_key,
                "eventGraphKey": event_graph_key,
            })

    removed_event_graph_keys = [
        make_graph_key(user_id, mem_space_id, "event", str(eid))
        for eid in (removed_event_ids or [])
    ]

    with driver.session() as session:

        # --- 0. Prune Events that are no longer valid (orphaned or
        #     absorbed by a merge) BEFORE writing current truth, so a
        #     media item that moved from a removed event to a surviving
        #     one never has both edges at once, even transiently. See
        #     case 6 (orphaned) and case 7 (merged) of the stale-data
        #     audit this fixes - both previously left a permanent ghost
        #     Event node with all its original edges intact.
        if removed_event_graph_keys:
            session.run(
                """
                // op: prune_removed_events
                UNWIND $eventKeys AS eventKey
                MATCH (e:Event {graphKey: eventKey})
                DETACH DELETE e
                """,
                eventKeys=removed_event_graph_keys,
            )

        session.run(
            "// op: merge_memory\n"
            "MERGE (mem:Memory {graphKey: $graphKey}) "
            "SET mem.userId = $userId, mem.memSpaceId = $memSpaceId, "
            "mem.memoryId = $memoryId, mem.title = $title",
            **memory_row,
        )

        session.run(
            """
            // op: merge_events
            UNWIND $rows AS row
            MERGE (e:Event {graphKey: row.graphKey})
            SET e.userId = row.userId, e.memSpaceId = row.memSpaceId, e.eventId = row.eventId,
                e.title = row.title, e.dateStart = row.dateStart, e.dateEnd = row.dateEnd,
                e.algorithmVersion = row.algorithmVersion, e.confidence = row.confidence
            WITH row, e
            MATCH (mem:Memory {graphKey: row.memoryGraphKey})
            MERGE (e)-[:PART_OF]->(mem)
            WITH row, e
            CALL {
              WITH row, e
              WITH row, e WHERE row.placeGraphKey IS NOT NULL
              MERGE (pl:Place {graphKey: row.placeGraphKey})
              SET pl.userId = row.userId, pl.memSpaceId = row.memSpaceId, pl.name = row.placeName,
                  pl.latitude = row.placeLatitude, pl.longitude = row.placeLongitude
              MERGE (e)-[:LOCATED_AT]->(pl)
            }
            """,
            rows=event_rows,
        )

        # --- Reconcile Event-[:LOCATED_AT]->Place: an Event's location
        #     can change between runs (case 5 of the audit). MERGE alone
        #     only ever ADDS a new LOCATED_AT edge for the new Place; the
        #     old one was never removed. Delete any LOCATED_AT edge from
        #     this run's Events that does NOT point at this run's current
        #     Place (including removing it entirely when the Event no
        #     longer resolves to any place at all).
        if event_rows:
            session.run(
                """
                // op: reconcile_located_at
                UNWIND $rows AS row
                MATCH (e:Event {graphKey: row.graphKey})
                OPTIONAL MATCH (e)-[r:LOCATED_AT]->(pl:Place)
                WHERE pl IS NULL OR row.placeGraphKey IS NULL OR pl.graphKey <> row.placeGraphKey
                DELETE r
                """,
                rows=event_rows,
            )

        session.run(
            """
            // op: merge_media
            UNWIND $rows AS row
            MERGE (m:Media {graphKey: row.graphKey})
            SET m.userId = row.userId, m.memSpaceId = row.memSpaceId, m.mediaId = row.mediaId,
                m.file_name = row.file_name, m.url = row.url, m.media_type = row.media_type, m.caption = row.caption,
                m.captured_at = row.captured_at, m.aesthetic_score = row.aesthetic_score,
                m.cameraMake = row.cameraMake, m.cameraModel = row.cameraModel
            WITH row, m
            MATCH (e:Event {graphKey: row.eventGraphKey})
            MERGE (m)-[:PART_OF]->(e)
            """,
            rows=media_rows,
        )

        # Reconcile Media-[:PART_OF]->Event membership (unchanged from
        # the previous revision - this one was already correct): remove
        # any stale PART_OF edge to a media item no longer in this
        # Event's current mediaIds.
        if part_of_event_media_ids:
            session.run(
                """
                // op: reconcile_part_of
                UNWIND $eventKeys AS eventKey
                MATCH (e:Event {graphKey: eventKey})<-[r:PART_OF]-(m:Media)
                WHERE NOT m.graphKey IN $currentByEvent[eventKey]
                DELETE r
                """,
                eventKeys=list(part_of_event_media_ids.keys()),
                currentByEvent=part_of_event_media_ids,
            )

        if detection_rows:
            session.run(
                """
                // op: merge_detections
                UNWIND $rows AS row
                MATCH (m:Media {graphKey: row.mediaGraphKey})
                MERGE (concept:ObjectConcept {graphKey: row.conceptGraphKey})
                SET concept.userId = m.userId, concept.memSpaceId = m.memSpaceId, concept.name = row.name
                MERGE (det:ObjectDetection {graphKey: row.detectionGraphKey})
                SET det.userId = m.userId, det.memSpaceId = m.memSpaceId,
                    det.confidence = row.confidence, det.boundingBox = row.boundingBox,
                    det.detectionModel = row.detectionModel
                MERGE (m)-[:CONTAINS_DETECTION]->(det)
                WITH det, concept
                OPTIONAL MATCH (det)-[staleRel:INSTANCE_OF]->(staleConcept:ObjectConcept)
                WHERE staleConcept.graphKey <> concept.graphKey
                DELETE staleRel
                WITH det, concept
                MERGE (det)-[:INSTANCE_OF]->(concept)
                """,
                rows=detection_rows,
            )

        # Reconcile Media-[:CONTAINS_DETECTION]->ObjectDetection: this
        # fixes TWO distinct staleness bugs from the audit (case 4):
        #   (a) the INSTANCE_OF cleanup above stops one detection node
        #       from pointing at two different ObjectConcepts when its
        #       object class changes between runs at the SAME index;
        #   (b) this step handles the object COUNT shrinking (e.g. 3
        #       detections -> 1) by removing ObjectDetection nodes that
        #       are no longer produced for this media at all. A
        #       detection node has no meaning outside its one Media, so
        #       it is DETACH DELETEd outright (not just unlinked).
        if detections_by_media:
            session.run(
                """
                // op: reconcile_detections
                UNWIND keys($detectionsByMedia) AS mediaKey
                MATCH (m:Media {graphKey: mediaKey})-[:CONTAINS_DETECTION]->(det:ObjectDetection)
                WHERE NOT det.graphKey IN $detectionsByMedia[mediaKey]
                DETACH DELETE det
                """,
                detectionsByMedia=detections_by_media,
            )

        # Capture PRE-update co-occurrence for the media touched this run
        # (i.e. the OLD APPEARS_IN state), so any now-stale derived
        # APPEARS_WITH edge tied to a person who is about to lose an
        # APPEARS_IN edge on this media can be identified and removed
        # below, before we overwrite APPEARS_IN with current truth.
        if appears_in_by_media:
            session.run(
                """
                // op: cleanup_appears_with_pre
                UNWIND keys($appearsInByMedia) AS mediaKey
                MATCH (m:Media {graphKey: mediaKey})<-[:APPEARS_IN]-(p:Person)
                WITH mediaKey, collect(DISTINCT p) AS people
                UNWIND people AS a
                UNWIND people AS b
                WITH a, b WHERE a.graphKey < b.graphKey
                MATCH (a)-[r:APPEARS_WITH]-(b)
                DELETE r
                """,
                appearsInByMedia=appears_in_by_media,
            )

        if person_appears_in_rows:
            session.run(
                """
                // op: merge_appears_in
                UNWIND $rows AS row
                MATCH (p:Person {graphKey: row.personGraphKey})
                MATCH (m:Media {graphKey: row.mediaGraphKey})
                WHERE p.userId = m.userId AND p.memSpaceId = m.memSpaceId
                MERGE (p)-[:APPEARS_IN]->(m)
                """,
                rows=person_appears_in_rows,
            )

        # Reconcile Person-[:APPEARS_IN]->Media (case 3 of the audit:
        # face reassignment/removal). Remove any APPEARS_IN edge into
        # this run's media from a Person no longer among that media's
        # current person_keys - this dict includes media with ZERO
        # current people too, so a photo whose only identified face was
        # un-identified correctly loses its APPEARS_IN edge entirely.
        if appears_in_by_media:
            session.run(
                """
                // op: reconcile_appears_in
                UNWIND keys($appearsInByMedia) AS mediaKey
                MATCH (m:Media {graphKey: mediaKey})<-[r:APPEARS_IN]-(p:Person)
                WHERE NOT p.graphKey IN $appearsInByMedia[mediaKey]
                DELETE r
                """,
                appearsInByMedia=appears_in_by_media,
            )

        if person_featured_in_rows:
            session.run(
                """
                // op: merge_featured_in
                UNWIND $rows AS row
                MATCH (p:Person {graphKey: row.personGraphKey})
                MATCH (e:Event {graphKey: row.eventGraphKey})
                WHERE p.userId = e.userId AND p.memSpaceId = e.memSpaceId
                MERGE (p)-[:FEATURED_IN]->(e)
                """,
                rows=person_featured_in_rows,
            )

        # Reconcile Person-[:FEATURED_IN]->Event, same reasoning as
        # APPEARS_IN above.
        if featured_in_by_event:
            session.run(
                """
                // op: reconcile_featured_in
                UNWIND keys($featuredInByEvent) AS eventKey
                MATCH (e:Event {graphKey: eventKey})<-[r:FEATURED_IN]-(p:Person)
                WHERE NOT p.graphKey IN $featuredInByEvent[eventKey]
                DELETE r
                """,
                featuredInByEvent=featured_in_by_event,
            )

        # Re-derive APPEARS_WITH from the now-corrected APPEARS_IN state.
        # Combined with the pre-update cleanup above, this converges
        # APPEARS_WITH to exactly the current co-occurrence truth: pairs
        # that stopped co-occurring were already deleted; pairs that are
        # newly co-occurring are created here; pairs that still co-occur
        # were deleted then immediately recreated (harmless, still
        # convergent).
        if part_of_event_media_ids:
            session.run(
                """
                // op: derive_appears_with
                UNWIND $eventKeys AS eventKey
                MATCH (a:Person)-[:APPEARS_IN]->(m:Media)-[:PART_OF]->(e:Event {graphKey: eventKey})
                MATCH (b:Person)-[:APPEARS_IN]->(m)
                WHERE a.graphKey < b.graphKey
                MERGE (a)-[r:APPEARS_WITH]-(b)
                ON CREATE SET r.userId = a.userId, r.memSpaceId = a.memSpaceId
                """,
                eventKeys=list(part_of_event_media_ids.keys()),
            )


def delete_media(driver, user_id, mem_space_id, media_id):
    """
    Removes a single Media item and everything that exists ONLY because
    of it: the :Media node itself, its ObjectDetection nodes (a
    detection has no meaning outside its one Media), and every
    relationship touching either (PART_OF->Event, CONTAINS_DETECTION,
    INSTANCE_OF, and incoming APPEARS_IN from Person). ObjectConcept and
    Place nodes are NOT touched - they are normalized/shared and may
    still be valid for other Media. Also re-derives APPEARS_WITH for any
    Person who appeared in this Media, since that derived edge has no
    pointer back to which Media justified it and would otherwise survive
    stale (audit case 1).

    Call when a media item is deleted from a Memory (see
    server/routes/memories.js's DELETE /:id/media/:mediaId route and
    AI/tasks/graph_tasks.py's delete_media_graph_task). Idempotent -
    deleting an already-deleted/never-synced media_id is a no-op.
    """
    media_graph_key = make_graph_key(user_id, mem_space_id, "media", media_id)

    with driver.session() as session:
        session.run(
            """
            // op: delete_media
            MATCH (m:Media {graphKey: $mediaGraphKey})
            OPTIONAL MATCH (m)<-[:APPEARS_IN]-(p:Person)
            WITH m, collect(DISTINCT p) AS affectedPeople
            OPTIONAL MATCH (m)-[:CONTAINS_DETECTION]->(det:ObjectDetection)
            DETACH DELETE m, det
            WITH affectedPeople
            UNWIND affectedPeople AS a
            UNWIND affectedPeople AS b
            WITH DISTINCT a, b WHERE a.graphKey < b.graphKey
            OPTIONAL MATCH (a)-[staleRel:APPEARS_WITH]-(b)
            DELETE staleRel
            WITH a, b
            WHERE (a)-[:APPEARS_IN]->(:Media)<-[:APPEARS_IN]-(b)
            MERGE (a)-[r:APPEARS_WITH]-(b)
            ON CREATE SET r.userId = a.userId, r.memSpaceId = a.memSpaceId
            """,
            mediaGraphKey=media_graph_key,
        )


def delete_memory_graph(driver, user_id, mem_space_id, memory_id):
    """
    Removes an entire Memory's subgraph: the :Memory node, every :Event
    that was PART_OF it, every :Media that was PART_OF one of those
    Events, and every :ObjectDetection those Media contained - plus
    every relationship touching any of them (PART_OF, LOCATED_AT,
    CONTAINS_DETECTION, INSTANCE_OF, incoming APPEARS_IN/FEATURED_IN
    from Person).

    Deliberately does NOT delete :Person, :Place, or :ObjectConcept
    nodes - all three are normalized/shared across the whole MemSpace
    (a Person or a Place can legitimately be referenced by other
    Memories; an ObjectConcept like "car" almost certainly is), so
    deleting them here on this Memory's account alone would be
    incorrect, not just cautious.

    Call when a Memory is deleted (see server/routes/memories.js's
    DELETE /:id route and AI/tasks/graph_tasks.py's
    delete_memory_graph_task). Idempotent - deleting an
    already-deleted/never-synced memory_id is a no-op. Mongo-side
    cleanup of the Event documents themselves (case 2 of the audit)
    happens in the Node route directly, not here - this function only
    ever touches Neo4j.
    """
    memory_graph_key = make_graph_key(user_id, mem_space_id, "memory", memory_id)

    with driver.session() as session:
        session.run(
            """
            // op: delete_memory
            MATCH (mem:Memory)
            WHERE mem.graphKey = $memoryGraphKey OR (mem.memoryId = $memoryId AND (mem.userId = $userId OR $userId = ""))
            OPTIONAL MATCH (mem)<-[:PART_OF]-(e:Event)
            OPTIONAL MATCH (e)<-[:PART_OF]-(m:Media)
            OPTIONAL MATCH (m)-[:CONTAINS_DETECTION]->(det:ObjectDetection)
            DETACH DELETE det, m, e, mem
            """,
            memoryGraphKey=memory_graph_key,
            memoryId=str(memory_id),
            userId=str(user_id or ""),
        )


def delete_event_graph(driver, user_id, mem_space_id, event_id):
    """
    Removes a single Event node and relationships touching it (PART_OF->Memory,
    Media-[:PART_OF]->Event, Person-[:FEATURED_IN]->Event, Event-[:LOCATED_AT]->Place).
    Does NOT delete Media, Memory, Place, or Person nodes.
    Idempotent.
    """
    event_graph_key = make_graph_key(user_id, mem_space_id, "event", str(event_id))

    with driver.session() as session:
        session.run(
            """
            // op: delete_event
            MATCH (e:Event)
            WHERE e.graphKey = $eventGraphKey OR (e.eventId = $eventId AND (e.userId = $userId OR $userId = ""))
            DETACH DELETE e
            """,
            eventGraphKey=event_graph_key,
            eventId=str(event_id),
            userId=str(user_id or ""),
        )


def ensure_person_nodes(driver, user_id, mem_space_id, people):
    """
    people: [{"key": ..., "name": ..., "relation": ...}, ...] - the
    CURRENT, complete list of Person documents for this MemSpace (straight
    from AI/tasks/graph_tasks.py, which reads server's Person collection
    scoped by userId+memSpaceId). Kept as its own small function (rather
    than folded into sync_memory_graph) since Person nodes are scoped to
    the whole MemSpace, not one Memory.

    Reconciles as well as merges: any existing Person node in this
    (userId, memSpaceId) scope whose graphKey is NOT in the current
    `people` list is DETACH DELETEd - this is what actually removes a
    Person who was deleted in Mongo (audit case 3's "Person ... deleted"
    half), including every stale APPEARS_IN/FEATURED_IN/APPEARS_WITH
    edge that Person had, anywhere in this MemSpace.
    """
    rows = [{
        "graphKey": make_graph_key(user_id, mem_space_id, "person", p["key"]),
        "userId": user_id, "memSpaceId": mem_space_id,
        "key": p["key"], "name": p.get("name", ""), "relation": p.get("relation", ""),
    } for p in (people or [])]

    current_graph_keys = [r["graphKey"] for r in rows]

    with driver.session() as session:
        if rows:
            session.run(
                """
                // op: merge_persons
                UNWIND $rows AS row
                MERGE (p:Person {graphKey: row.graphKey})
                SET p.userId = row.userId, p.memSpaceId = row.memSpaceId,
                    p.key = row.key, p.name = row.name, p.relation = row.relation
                """,
                rows=rows,
            )

        session.run(
            """
            // op: reconcile_persons
            MATCH (p:Person {userId: $userId, memSpaceId: $memSpaceId})
            WHERE NOT p.graphKey IN $currentGraphKeys
            DETACH DELETE p
            """,
            userId=user_id, memSpaceId=mem_space_id, currentGraphKeys=current_graph_keys,
        )
