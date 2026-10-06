"""
Independent Celery tasks: Event detection + Neo4j synchronization AND
Neo4j cleanup, run OFF the user-facing critical path (see
sync_memory_graph_task's docstring for why this is a separate task from
process_album). Also home to the two cleanup tasks that fix the
stale-data audit's triggerless cases: media deletion and Memory
deletion never used to reach Neo4j at all - see
delete_media_graph_task / delete_memory_graph_task below, and
server/routes/memories.js's DELETE routes for what enqueues them.
"""

import os
from dotenv import load_dotenv

_HERE = os.path.dirname(os.path.abspath(__file__))
_AI_DIR = os.path.dirname(_HERE)
_ROOT_DIR = os.path.dirname(_AI_DIR)
for _env in [os.path.join(_HERE, ".env"), os.path.join(_AI_DIR, ".env"), os.path.join(_ROOT_DIR, ".env")]:
    if os.path.isfile(_env):
        load_dotenv(_env)

from celery_app import celery_app
from core.mongo_client import (
    fetch_event_detection_context,
    refresh_face_clusters,
    sync_events,
)
from kg import event_detection as ed
from kg import graph_sync

_driver = None


def _get_driver():
    global _driver
    if _driver is not None:
        try:
            _driver.verify_connectivity()
            return _driver
        except Exception:
            _driver = None

    uri = os.environ.get("NEO4J_URI", "bolt://localhost:7687")
    user = os.environ.get("NEO4J_USERNAME") or os.environ.get("NEO4J_USER", "neo4j")
    password = os.environ.get("NEO4J_PASSWORD", "")
    from standalone.kg_ingest import get_driver
    _driver = get_driver(uri, user, password)
    graph_sync.ensure_live_constraints(_driver)
    return _driver



@celery_app.task(name="sync_memory_graph", bind=True, max_retries=1)
def sync_memory_graph_task(self, memory_id, user_id, mem_space_id):
    """
    1. Refresh live face clusters for this MemSpace (reuses
       server/utils/faceClusters.js via one internal HTTP call, so people
       identified anywhere are picked up - not a second clustering impl).
    2. Fetch the canonical event-detection context for this Memory
       (Memory + joined ImageMetadata + resolved person_keys + any
       already-existing Events for this Memory).
    3. Run the configurable multi-signal Event detection algorithm
       (AI/kg/event_detection.py) to get candidate Events.
    4. Reconcile against existing Events for stable, idempotent IDs.
    5. Persist the resolved Events back to MongoDB (Node assigns real
       _ids to brand-new ones, updates existing ones, flags orphans, and
       reports back which event ids are no longer valid - orphaned or
       merge-absorbed - so step 6 can prune them from Neo4j too).
    6. Sync the final Memory/Event/Media/Person/ObjectDetection/
       ObjectConcept graph into Neo4j, reconciling every relationship
       type against the current truth (not just adding to it) and
       DETACH DELETEing any Event that is no longer valid.

    This task is idempotent: re-running it for the same memory_id with
    unchanged upstream data (Mongo) produces zero net changes to Neo4j
    the second time, because every step it calls (reconcile_events,
    sync_memory_graph) is itself convergent, not merely additive.

    Any failure here is logged and swallowed (at most one retry) rather
    than propagated - this task is additive to the user-facing pipeline,
    never blocking.
    """
    try:
        refresh_face_clusters(user_id, mem_space_id)

        context = fetch_event_detection_context(memory_id)
        media_items = context["media"]                 # canonical shape, see event_detection.py docstring
        existing_events = context.get("existingEvents", [])
        memory = {"memory_id": memory_id, "title": context.get("title", "")}

        config = ed.EventDetectionConfig()  # TODO: per-MemSpace overrides could be read from context here
        candidate_events = ed.generate_candidate_events(media_items, config)
        resolved_events, orphaned_ids = ed.reconcile_events(candidate_events, existing_events, config)

        # Node assigns real Mongo _ids to any event with "_id": None,
        # updates the rest, writes Memory.media[].eventId pointers, marks
        # orphans, hard-deletes merge-absorbed docs, and returns BOTH the
        # surviving events (with their final _ids) and the full set of
        # event ids that are no longer valid for this Memory (orphaned +
        # merge-absorbed) - the latter is what lets graph_sync prune
        # ghost Event nodes instead of leaving them (audit cases 6 & 7).
        synced = sync_events(memory_id, resolved_events, orphaned_ids)
        final_events = synced["events"]
        removed_event_ids = synced.get("removedEventIds", [])

        driver = _get_driver()
        graph_sync.ensure_person_nodes(driver, user_id, mem_space_id, context.get("people", []))
        graph_sync.sync_memory_graph(
            driver, user_id, mem_space_id, memory, final_events, media_items,
            removed_event_ids=removed_event_ids,
        )

        return {
            "memory_id": memory_id,
            "event_count": len(final_events),
            "removed_event_count": len(removed_event_ids),
        }
    except Exception as error:
        err_str = str(error).lower()
        if "404" in err_str or "not found" in err_str:
            print(f"[sync_memory_graph_task] Memory {memory_id} was deleted. Skipping graph sync without retry.")
            return {"memory_id": memory_id, "aborted": True, "reason": "Memory not found"}
        print(f"[sync_memory_graph_task] Failed for memory {memory_id}: {error}")
        try:
            raise self.retry(exc=error, countdown=60)
        except self.MaxRetriesExceededError:
            # Swallow after the retry budget is exhausted - the KG is
            # additive; the user's memory is already "Ready" regardless.
            print(f"[sync_memory_graph_task] Giving up on memory {memory_id} after retries: {error}")
            return {"memory_id": memory_id, "error": str(error)}


@celery_app.task(name="delete_media_graph", bind=True, max_retries=1)
def delete_media_graph_task(self, media_id, user_id, mem_space_id):
    """
    Removes one Media item's Neo4j footprint (see
    graph_sync.delete_media's docstring for exactly what that covers).
    Enqueued by server/routes/memories.js's DELETE /:id/media/:mediaId
    route (audit case 1 - previously had no Neo4j trigger at all).
    Idempotent: deleting an already-gone/never-synced media_id is a
    Neo4j no-op (MATCH finds nothing).
    """
    try:
        driver = _get_driver()
        graph_sync.delete_media(driver, user_id, mem_space_id, media_id)
        return {"media_id": media_id, "deleted": True}
    except Exception as error:
        print(f"[delete_media_graph_task] Failed for media {media_id}: {error}")
        try:
            raise self.retry(exc=error, countdown=60)
        except self.MaxRetriesExceededError:
            print(f"[delete_media_graph_task] Giving up on media {media_id} after retries: {error}")
            return {"media_id": media_id, "error": str(error)}


@celery_app.task(name="delete_memory_graph", bind=True, max_retries=1)
def delete_memory_graph_task(self, memory_id, user_id, mem_space_id):
    """
    Removes a whole Memory's Neo4j footprint (see
    graph_sync.delete_memory_graph's docstring for exactly what that
    covers). Enqueued by server/routes/memories.js's DELETE /:id route,
    AFTER that route has already synchronously deleted the Memory's
    Event MongoDB documents itself (a plain, fast Mongo-only operation -
    see memories.js's delete handler; no need to round-trip it through
    this async task). Idempotent: deleting an already-gone/never-synced
    memory_id is a Neo4j no-op.
    """
    try:
        driver = _get_driver()
        graph_sync.delete_memory_graph(driver, user_id, mem_space_id, memory_id)
        return {"memory_id": memory_id, "deleted": True}
    except Exception as error:
        print(f"[delete_memory_graph_task] Failed for memory {memory_id}: {error}")
        try:
            raise self.retry(exc=error, countdown=60)
        except self.MaxRetriesExceededError:
            print(f"[delete_memory_graph_task] Giving up on memory {memory_id} after retries: {error}")
            return {"memory_id": memory_id, "error": str(error)}


@celery_app.task(name="delete_event_graph", bind=True, max_retries=1)
def delete_event_graph_task(self, event_id, user_id, mem_space_id):
    """
    Removes a single Event's Neo4j footprint.
    Enqueued by server/routes/events.js's DELETE /:id route.
    Idempotent.
    """
    try:
        driver = _get_driver()
        graph_sync.delete_event_graph(driver, user_id, mem_space_id, event_id)
        return {"event_id": event_id, "deleted": True}
    except Exception as error:
        print(f"[delete_event_graph_task] Failed for event {event_id}: {error}")
        try:
            raise self.retry(exc=error, countdown=60)
        except self.MaxRetriesExceededError:
            print(f"[delete_event_graph_task] Giving up on event {event_id} after retries: {error}")
            return {"event_id": event_id, "error": str(error)}

