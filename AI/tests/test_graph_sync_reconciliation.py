"""
Tests for AI/kg/graph_sync.py's stale-data reconciliation fixes.

No live Neo4j is available in this environment, so these tests run
against FakeGraphDB below: a small in-memory graph that implements the
REAL semantics (MERGE/DELETE/DETACH DELETE/pattern-matching) of exactly
the Cypher operations graph_sync.py issues - each one tagged with a
"// op: <name>" comment in graph_sync.py itself, which FakeSession.run()
dispatches on. This is not a general Cypher interpreter; it is a
hand-written mirror of this module's specific queries, built so that
running graph_sync.py's real functions against it produces a real,
inspectable end-state graph - letting these tests assert on actual
convergence (e.g. "after two syncs, is the stale edge really gone?")
rather than only on what parameters were passed to session.run().

Run with:
    python -m pytest AI/tests/test_graph_sync_reconciliation.py -v
"""

import os
import sys
import unittest

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(TESTS_DIR)
if AI_DIR not in sys.path:
    sys.path.insert(0, AI_DIR)

from kg import graph_sync as gs  # noqa: E402


# =====================================================================
# Fake in-memory Neo4j
# =====================================================================

class FakeGraphDB:
    def __init__(self):
        self.nodes = {}  # graphKey -> {"labels": set, **props}
        self.rels = []   # [{"type", "from", "to", "props"}]

    def merge_node(self, label, graph_key, props):
        node = self.nodes.setdefault(graph_key, {"labels": set(), "graphKey": graph_key})
        node["labels"].add(label)
        node.update({k: v for k, v in props.items() if v is not None or k not in node})
        return node

    def merge_rel(self, rel_type, from_key, to_key, undirected=False):
        if self.rel_exists(rel_type, from_key, to_key, undirected):
            return
        self.rels.append({"type": rel_type, "from": from_key, "to": to_key})

    def delete_rel(self, rel_type, from_key, to_key, undirected=False):
        before = len(self.rels)
        self.rels = [
            r for r in self.rels
            if not (r["type"] == rel_type and (
                (r["from"] == from_key and r["to"] == to_key) or
                (undirected and r["from"] == to_key and r["to"] == from_key)
            ))
        ]
        return before != len(self.rels)

    def rel_exists(self, rel_type, from_key, to_key, undirected=False):
        return any(
            r["type"] == rel_type and (
                (r["from"] == from_key and r["to"] == to_key) or
                (undirected and r["from"] == to_key and r["to"] == from_key)
            )
            for r in self.rels
        )

    def out_neighbors(self, rel_type, from_key):
        return [r["to"] for r in self.rels if r["type"] == rel_type and r["from"] == from_key]

    def in_neighbors(self, rel_type, to_key):
        return [r["from"] for r in self.rels if r["type"] == rel_type and r["to"] == to_key]

    def detach_delete_node(self, graph_key):
        if graph_key is None:
            return
        self.nodes.pop(graph_key, None)
        self.rels = [r for r in self.rels if r["from"] != graph_key and r["to"] != graph_key]

    def node_exists(self, graph_key):
        return graph_key in self.nodes


class FakeSession:
    def __init__(self, db: FakeGraphDB):
        self.db = db

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def run(self, query, **params):
        op = None
        for line in query.splitlines():
            line = line.strip()
            if line.startswith("// op:"):
                op = line.split(":", 1)[1].strip()
                break
        if op is None:
            return  # single-statement constraint/index calls (ensure_live_constraints) - no-op for tests
        handler = getattr(self, f"_op_{op}", None)
        if handler is None:
            raise NotImplementedError(f"FakeSession has no handler for op '{op}'")
        handler(params)

    # -- sync_memory_graph ops --

    def _op_merge_memory(self, p):
        self.db.merge_node("Memory", p["graphKey"], {
            "userId": p["userId"], "memSpaceId": p["memSpaceId"],
            "memoryId": p["memoryId"], "title": p["title"],
        })

    def _op_prune_removed_events(self, p):
        for key in p["eventKeys"]:
            self.db.detach_delete_node(key)

    def _op_merge_events(self, p):
        for row in p["rows"]:
            self.db.merge_node("Event", row["graphKey"], {
                k: row[k] for k in ("userId", "memSpaceId", "eventId", "title", "dateStart", "dateEnd",
                                     "algorithmVersion", "confidence")
            })
            self.db.merge_rel("PART_OF", row["graphKey"], row["memoryGraphKey"])
            if row.get("placeGraphKey"):
                self.db.merge_node("Place", row["placeGraphKey"], {
                    "userId": row["userId"], "memSpaceId": row["memSpaceId"],
                    "name": row["placeName"], "latitude": row["placeLatitude"], "longitude": row["placeLongitude"],
                })
                self.db.merge_rel("LOCATED_AT", row["graphKey"], row["placeGraphKey"])

    def _op_reconcile_located_at(self, p):
        for row in p["rows"]:
            current = self.db.out_neighbors("LOCATED_AT", row["graphKey"])
            for target in current:
                if row.get("placeGraphKey") is None or target != row["placeGraphKey"]:
                    self.db.delete_rel("LOCATED_AT", row["graphKey"], target)

    def _op_merge_media(self, p):
        for row in p["rows"]:
            self.db.merge_node("Media", row["graphKey"], {
                k: row[k] for k in ("userId", "memSpaceId", "mediaId", "file_name", "media_type",
                                     "caption", "captured_at", "aesthetic_score", "cameraMake", "cameraModel")
            })
            self.db.merge_rel("PART_OF", row["graphKey"], row["eventGraphKey"])

    def _op_reconcile_part_of(self, p):
        current_by_event = p["currentByEvent"]
        for event_key in p["eventKeys"]:
            current = set(current_by_event.get(event_key, []))
            for media_key in list(self.db.in_neighbors("PART_OF", event_key)):
                if media_key not in current:
                    self.db.delete_rel("PART_OF", media_key, event_key)

    def _op_merge_detections(self, p):
        for row in p["rows"]:
            self.db.merge_node("ObjectConcept", row["conceptGraphKey"], {"name": row["name"]})
            self.db.merge_node("ObjectDetection", row["detectionGraphKey"], {
                "confidence": row["confidence"], "boundingBox": row["boundingBox"],
                "detectionModel": row["detectionModel"],
            })
            self.db.merge_rel("CONTAINS_DETECTION", row["mediaGraphKey"], row["detectionGraphKey"])
            for stale_concept in list(self.db.out_neighbors("INSTANCE_OF", row["detectionGraphKey"])):
                if stale_concept != row["conceptGraphKey"]:
                    self.db.delete_rel("INSTANCE_OF", row["detectionGraphKey"], stale_concept)
            self.db.merge_rel("INSTANCE_OF", row["detectionGraphKey"], row["conceptGraphKey"])

    def _op_reconcile_detections(self, p):
        by_media = p["detectionsByMedia"]
        for media_key, current in by_media.items():
            current_set = set(current)
            for det_key in list(self.db.out_neighbors("CONTAINS_DETECTION", media_key)):
                if det_key not in current_set:
                    self.db.detach_delete_node(det_key)

    def _op_cleanup_appears_with_pre(self, p):
        for media_key in p["appearsInByMedia"].keys():
            people = sorted(set(self.db.in_neighbors("APPEARS_IN", media_key)))
            for i, a in enumerate(people):
                for b in people[i + 1:]:
                    self.db.delete_rel("APPEARS_WITH", a, b, undirected=True)

    def _op_merge_appears_in(self, p):
        for row in p["rows"]:
            self.db.merge_rel("APPEARS_IN", row["personGraphKey"], row["mediaGraphKey"])

    def _op_reconcile_appears_in(self, p):
        for media_key, current in p["appearsInByMedia"].items():
            current_set = set(current)
            for person_key in list(self.db.in_neighbors("APPEARS_IN", media_key)):
                if person_key not in current_set:
                    self.db.delete_rel("APPEARS_IN", person_key, media_key)

    def _op_merge_featured_in(self, p):
        for row in p["rows"]:
            self.db.merge_rel("FEATURED_IN", row["personGraphKey"], row["eventGraphKey"])

    def _op_reconcile_featured_in(self, p):
        for event_key, current in p["featuredInByEvent"].items():
            current_set = set(current)
            for person_key in list(self.db.in_neighbors("FEATURED_IN", event_key)):
                if person_key not in current_set:
                    self.db.delete_rel("FEATURED_IN", person_key, event_key)

    def _op_derive_appears_with(self, p):
        for event_key in p["eventKeys"]:
            for media_key in self.db.in_neighbors("PART_OF", event_key):
                people = sorted(set(self.db.in_neighbors("APPEARS_IN", media_key)))
                for i, a in enumerate(people):
                    for b in people[i + 1:]:
                        self.db.merge_rel("APPEARS_WITH", a, b, undirected=True)

    # -- delete_media / delete_memory_graph ops --

    def _op_delete_media(self, p):
        media_key = p["mediaGraphKey"]
        if not self.db.node_exists(media_key):
            return
        affected_people = sorted(set(self.db.in_neighbors("APPEARS_IN", media_key)))
        for det_key in list(self.db.out_neighbors("CONTAINS_DETECTION", media_key)):
            self.db.detach_delete_node(det_key)
        self.db.detach_delete_node(media_key)
        for i, a in enumerate(affected_people):
            for b in affected_people[i + 1:]:
                self.db.delete_rel("APPEARS_WITH", a, b, undirected=True)
                if set(self.db.out_neighbors("APPEARS_IN", a)) & set(self.db.out_neighbors("APPEARS_IN", b)):
                    self.db.merge_rel("APPEARS_WITH", a, b, undirected=True)

    def _op_delete_memory(self, p):
        memory_key = p["memoryGraphKey"]
        if not self.db.node_exists(memory_key):
            return
        events = list(self.db.in_neighbors("PART_OF", memory_key))
        for event_key in events:
            media_items = list(self.db.in_neighbors("PART_OF", event_key))
            for media_key in media_items:
                for det_key in list(self.db.out_neighbors("CONTAINS_DETECTION", media_key)):
                    self.db.detach_delete_node(det_key)
                self.db.detach_delete_node(media_key)
            self.db.detach_delete_node(event_key)
        self.db.detach_delete_node(memory_key)

    # -- ensure_person_nodes ops --

    def _op_merge_persons(self, p):
        for row in p["rows"]:
            self.db.merge_node("Person", row["graphKey"], {
                "userId": row["userId"], "memSpaceId": row["memSpaceId"],
                "key": row["key"], "name": row["name"], "relation": row["relation"],
            })

    def _op_reconcile_persons(self, p):
        current = set(p["currentGraphKeys"])
        for graph_key, node in list(self.db.nodes.items()):
            if "Person" not in node["labels"]:
                continue
            if node.get("userId") != p["userId"] or node.get("memSpaceId") != p["memSpaceId"]:
                continue
            if graph_key not in current:
                self.db.detach_delete_node(graph_key)


class FakeDriver:
    def __init__(self):
        self.db = FakeGraphDB()

    def session(self):
        return FakeSession(self.db)


# =====================================================================
# Test fixtures
# =====================================================================

USER, SPACE = "userA", "space1"


def gk(node_type, local_id):
    return gs.make_graph_key(USER, SPACE, node_type, local_id)


def media(media_id, objects=None, person_keys=None, file_name="a.jpg"):
    return {
        "media_id": media_id, "file_name": file_name, "media_type": "Image",
        "caption": "", "captured_at": "2026-01-01T10:00:00", "aesthetic_score": 0.5,
        "camera_make": None, "camera_model": None,
        "objects": objects or [], "person_keys": person_keys or [],
    }


def event(_id, media_ids, location="", latitude=None, longitude=None, person_keys=None, title="Event"):
    return {
        "_id": _id, "media_ids": list(media_ids), "title": title,
        "date_start": None, "date_end": None, "location": location,
        "latitude": latitude, "longitude": longitude,
        "person_keys": person_keys or [], "algorithm_version": "v1", "confidence": None,
    }


MEMORY = {"memory_id": "mem1", "title": "Test Memory"}


# =====================================================================
# 1. Media deleted from a Memory
# =====================================================================

class MediaDeletionTests(unittest.TestCase):
    def test_media_node_and_detections_removed(self):
        driver = FakeDriver()
        m = media("photo1", objects=[{"name": "car", "confidence": 0.9, "bbox": [1, 2, 3, 4]}])
        ev = event("event1", ["photo1"])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev], [m])

        media_key = gk("media", "photo1")
        det_key = gk("objectdetection", "photo1:0")
        self.assertTrue(driver.db.node_exists(media_key))
        self.assertTrue(driver.db.node_exists(det_key))

        gs.delete_media(driver, USER, SPACE, "photo1")

        self.assertFalse(driver.db.node_exists(media_key))
        self.assertFalse(driver.db.node_exists(det_key), "stale ObjectDetection node was not removed")
        self.assertEqual([r for r in driver.db.rels if media_key in (r["from"], r["to"])], [])

    def test_deleting_already_gone_media_is_a_noop(self):
        driver = FakeDriver()
        gs.delete_media(driver, USER, SPACE, "never-existed")  # must not raise
        self.assertEqual(driver.db.nodes, {})

    def test_appears_with_recomputed_after_media_deletion(self):
        driver = FakeDriver()
        m1 = media("photo1", person_keys=["rahul", "priya"])
        ev = event("event1", ["photo1"], person_keys=["rahul", "priya"])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev], [m1])
        gs.ensure_person_nodes(driver, USER, SPACE, [{"key": "rahul", "name": "Rahul"}, {"key": "priya", "name": "Priya"}])

        rahul, priya = gk("person", "rahul"), gk("person", "priya")
        self.assertTrue(driver.db.rel_exists("APPEARS_WITH", rahul, priya, undirected=True))

        gs.delete_media(driver, USER, SPACE, "photo1")
        # They no longer share ANY media -> APPEARS_WITH must be gone.
        self.assertFalse(driver.db.rel_exists("APPEARS_WITH", rahul, priya, undirected=True))


# =====================================================================
# 2. Entire Memory deleted
# =====================================================================

class MemoryDeletionTests(unittest.TestCase):
    def test_memory_subgraph_fully_removed(self):
        driver = FakeDriver()
        m1 = media("photo1", objects=[{"name": "car", "confidence": 0.9, "bbox": [0, 0, 1, 1]}])
        ev = event("event1", ["photo1"], location="Goa", latitude=15.0, longitude=74.0)
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev], [m1])

        memory_key = gk("memory", "mem1")
        event_key = gk("event", "event1")
        media_key = gk("media", "photo1")
        det_key = gk("objectdetection", "photo1:0")
        place_key = gk("place", "goa")
        concept_key = gk("objectconcept", "car")
        self.assertTrue(all(driver.db.node_exists(k) for k in [memory_key, event_key, media_key, det_key]))

        gs.delete_memory_graph(driver, USER, SPACE, "mem1")

        self.assertFalse(driver.db.node_exists(memory_key))
        self.assertFalse(driver.db.node_exists(event_key))
        self.assertFalse(driver.db.node_exists(media_key))
        self.assertFalse(driver.db.node_exists(det_key))
        # Shared/normalized nodes survive - not exclusive to this Memory.
        self.assertTrue(driver.db.node_exists(place_key), "shared Place node was incorrectly deleted")
        self.assertTrue(driver.db.node_exists(concept_key), "shared ObjectConcept node was incorrectly deleted")

    def test_deleting_already_gone_memory_is_a_noop(self):
        driver = FakeDriver()
        gs.delete_memory_graph(driver, USER, SPACE, "never-existed")  # must not raise


# =====================================================================
# 3. Person reassigned/deleted
# =====================================================================

class PersonReassignmentTests(unittest.TestCase):
    def test_reassigning_a_face_removes_old_appears_in(self):
        driver = FakeDriver()
        m1 = media("photo1", person_keys=["rahul"])
        ev = event("event1", ["photo1"], person_keys=["rahul"])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev], [m1])

        rahul, priya = gk("person", "rahul"), gk("person", "priya")
        media_key = gk("media", "photo1")
        self.assertTrue(driver.db.rel_exists("APPEARS_IN", rahul, media_key))

        # Re-identified as Priya instead.
        m1_reassigned = media("photo1", person_keys=["priya"])
        ev_reassigned = event("event1", ["photo1"], person_keys=["priya"])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev_reassigned], [m1_reassigned])

        self.assertFalse(driver.db.rel_exists("APPEARS_IN", rahul, media_key), "stale APPEARS_IN not removed")
        self.assertTrue(driver.db.rel_exists("APPEARS_IN", priya, media_key))
        self.assertFalse(driver.db.rel_exists("FEATURED_IN", rahul, gk("event", "event1")))
        self.assertTrue(driver.db.rel_exists("FEATURED_IN", priya, gk("event", "event1")))

    def test_unidentifying_a_face_clears_appears_in_entirely(self):
        driver = FakeDriver()
        m1 = media("photo1", person_keys=["rahul"])
        ev = event("event1", ["photo1"], person_keys=["rahul"])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev], [m1])

        m1_cleared = media("photo1", person_keys=[])
        ev_cleared = event("event1", ["photo1"], person_keys=[])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev_cleared], [m1_cleared])

        rahul, media_key = gk("person", "rahul"), gk("media", "photo1")
        self.assertFalse(driver.db.rel_exists("APPEARS_IN", rahul, media_key))

    def test_deleted_person_and_all_edges_removed(self):
        driver = FakeDriver()
        m1 = media("photo1", person_keys=["rahul", "priya"])
        ev = event("event1", ["photo1"], person_keys=["rahul", "priya"])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev], [m1])
        gs.ensure_person_nodes(driver, USER, SPACE, [{"key": "rahul", "name": "Rahul"}, {"key": "priya", "name": "Priya"}])

        rahul = gk("person", "rahul")
        self.assertTrue(driver.db.node_exists(rahul))

        # Rahul deleted from Mongo entirely - only Priya remains.
        gs.ensure_person_nodes(driver, USER, SPACE, [{"key": "priya", "name": "Priya"}])

        self.assertFalse(driver.db.node_exists(rahul), "deleted Person node was not removed")
        self.assertEqual([r for r in driver.db.rels if rahul in (r["from"], r["to"])], [],
                          "deleted Person's edges were not removed")

    def test_appears_with_updated_when_reassigned(self):
        driver = FakeDriver()
        m1 = media("photo1", person_keys=["rahul", "priya"])
        ev = event("event1", ["photo1"], person_keys=["rahul", "priya"])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev], [m1])

        rahul, priya, arjun = gk("person", "rahul"), gk("person", "priya"), gk("person", "arjun")
        self.assertTrue(driver.db.rel_exists("APPEARS_WITH", rahul, priya, undirected=True))

        # Rahul's face reassigned to Arjun.
        m1_new = media("photo1", person_keys=["arjun", "priya"])
        ev_new = event("event1", ["photo1"], person_keys=["arjun", "priya"])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev_new], [m1_new])

        self.assertFalse(driver.db.rel_exists("APPEARS_WITH", rahul, priya, undirected=True))
        self.assertTrue(driver.db.rel_exists("APPEARS_WITH", arjun, priya, undirected=True))


# =====================================================================
# 4. YOLO object detections change or disappear
# =====================================================================

class DetectionChangeTests(unittest.TestCase):
    def test_changed_detection_at_same_index_does_not_point_to_two_concepts(self):
        driver = FakeDriver()
        m1 = media("photo1", objects=[{"name": "car", "confidence": 0.9, "bbox": [0, 0, 1, 1]}])
        ev = event("event1", ["photo1"])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev], [m1])

        det_key = gk("objectdetection", "photo1:0")
        car_key, dog_key = gk("objectconcept", "car"), gk("objectconcept", "dog")
        self.assertEqual(driver.db.out_neighbors("INSTANCE_OF", det_key), [car_key])

        # Reprocessing now says index 0 is a dog, not a car.
        m1_changed = media("photo1", objects=[{"name": "dog", "confidence": 0.7, "bbox": [0, 0, 1, 1]}])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev], [m1_changed])

        self.assertEqual(driver.db.out_neighbors("INSTANCE_OF", det_key), [dog_key],
                          "detection node points at more than one concept, or the wrong one")

    def test_shrinking_object_count_removes_stale_detection_nodes(self):
        driver = FakeDriver()
        m1 = media("photo1", objects=[
            {"name": "car", "confidence": 0.9, "bbox": [0, 0, 1, 1]},
            {"name": "dog", "confidence": 0.7, "bbox": [1, 1, 2, 2]},
            {"name": "tree", "confidence": 0.6, "bbox": [2, 2, 3, 3]},
        ])
        ev = event("event1", ["photo1"])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev], [m1])

        det0, det1, det2 = (gk("objectdetection", f"photo1:{i}") for i in range(3))
        self.assertTrue(all(driver.db.node_exists(k) for k in [det0, det1, det2]))

        # Reprocessing now finds only 1 object.
        m1_shrunk = media("photo1", objects=[{"name": "car", "confidence": 0.95, "bbox": [0, 0, 1, 1]}])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev], [m1_shrunk])

        self.assertTrue(driver.db.node_exists(det0))
        self.assertFalse(driver.db.node_exists(det1), "stale detection node not removed after count shrank")
        self.assertFalse(driver.db.node_exists(det2), "stale detection node not removed after count shrank")


# =====================================================================
# 5. Event location changed
# =====================================================================

class LocationChangeTests(unittest.TestCase):
    def test_old_located_at_edge_removed_when_location_changes(self):
        driver = FakeDriver()
        m1 = media("photo1")
        ev_goa = event("event1", ["photo1"], location="Goa", latitude=15.0, longitude=74.0)
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev_goa], [m1])

        event_key = gk("event", "event1")
        goa_key, mumbai_key = gk("place", "goa"), gk("place", "mumbai")
        self.assertEqual(driver.db.out_neighbors("LOCATED_AT", event_key), [goa_key])

        ev_mumbai = event("event1", ["photo1"], location="Mumbai", latitude=19.0, longitude=72.8)
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev_mumbai], [m1])

        self.assertEqual(driver.db.out_neighbors("LOCATED_AT", event_key), [mumbai_key],
                          "Event ended up LOCATED_AT more than one Place, or the old one wasn't removed")

    def test_located_at_removed_entirely_when_location_becomes_unknown(self):
        driver = FakeDriver()
        m1 = media("photo1")
        ev_goa = event("event1", ["photo1"], location="Goa", latitude=15.0, longitude=74.0)
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev_goa], [m1])

        ev_unknown = event("event1", ["photo1"], location="")
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev_unknown], [m1])

        event_key = gk("event", "event1")
        self.assertEqual(driver.db.out_neighbors("LOCATED_AT", event_key), [])


# =====================================================================
# 6. Event becomes orphaned during reconciliation
# =====================================================================

class OrphanedEventTests(unittest.TestCase):
    def test_orphaned_event_node_and_edges_removed(self):
        driver = FakeDriver()
        m1 = media("photo1", person_keys=["rahul"])
        ev = event("event1", ["photo1"], location="Goa", latitude=15.0, longitude=74.0, person_keys=["rahul"])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev], [m1])

        event_key = gk("event", "event1")
        self.assertTrue(driver.db.node_exists(event_key))

        # event1 is now orphaned (no surviving candidate); replaced by a
        # brand-new event2 covering the same media.
        ev2 = event("event2", ["photo1"], location="Goa", latitude=15.0, longitude=74.0, person_keys=["rahul"])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev2], [m1], removed_event_ids=["event1"])

        self.assertFalse(driver.db.node_exists(event_key), "orphaned Event node was left behind")
        media_key = gk("media", "photo1")
        self.assertEqual(driver.db.out_neighbors("PART_OF", media_key), [gk("event", "event2")],
                          "media ended up PART_OF both the ghost orphaned event and the new one")


# =====================================================================
# 7. Two Events merge
# =====================================================================

class EventMergeTests(unittest.TestCase):
    def test_absorbed_event_removed_no_duplicate_part_of(self):
        driver = FakeDriver()
        m1, m2 = media("photo1"), media("photo2")
        ev_a = event("eventA", ["photo1"])
        ev_b = event("eventB", ["photo2"])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev_a, ev_b], [m1, m2])

        eventA_key, eventB_key = gk("event", "eventA"), gk("event", "eventB")
        self.assertTrue(driver.db.node_exists(eventA_key))
        self.assertTrue(driver.db.node_exists(eventB_key))

        # eventA absorbs eventB's media; eventB is removed.
        merged = event("eventA", ["photo1", "photo2"])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [merged], [m1, m2], removed_event_ids=["eventB"])

        self.assertFalse(driver.db.node_exists(eventB_key), "absorbed Event node was left behind")
        photo2_key = gk("media", "photo2")
        self.assertEqual(driver.db.out_neighbors("PART_OF", photo2_key), [eventA_key],
                          "photo2 ended up PART_OF both the ghost absorbed event and the survivor")


# =====================================================================
# 8. One Event splits into two Events
# =====================================================================

class EventSplitTests(unittest.TestCase):
    def test_split_removes_old_event_media_edges_correctly(self):
        driver = FakeDriver()
        m1, m2 = media("photo1"), media("photo2")
        ev = event("event1", ["photo1", "photo2"])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev], [m1, m2])

        event_key = gk("event", "event1")
        photo1_key, photo2_key = gk("media", "photo1"), gk("media", "photo2")
        self.assertEqual(set(driver.db.in_neighbors("PART_OF", event_key)), {photo1_key, photo2_key})

        # Decisive split: event1 retains photo1, event2 (new) gets photo2.
        ev1_retained = event("event1", ["photo1"])
        ev2_new = event("event2", ["photo2"])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev1_retained, ev2_new], [m1, m2])

        self.assertEqual(driver.db.in_neighbors("PART_OF", event_key), [photo1_key])
        self.assertEqual(driver.db.in_neighbors("PART_OF", gk("event", "event2")), [photo2_key])
        self.assertEqual(driver.db.out_neighbors("PART_OF", photo2_key), [gk("event", "event2")],
                          "photo2 still PART_OF the original event after splitting away")


# =====================================================================
# 9. Idempotency
# =====================================================================

class IdempotencyTests(unittest.TestCase):
    def test_running_sync_twice_with_unchanged_state_produces_same_graph(self):
        driver = FakeDriver()
        m1 = media("photo1", objects=[{"name": "car", "confidence": 0.9, "bbox": [0, 0, 1, 1]}],
                   person_keys=["rahul"])
        ev = event("event1", ["photo1"], location="Goa", latitude=15.0, longitude=74.0, person_keys=["rahul"])
        gs.ensure_person_nodes(driver, USER, SPACE, [{"key": "rahul", "name": "Rahul"}])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev], [m1])

        nodes_after_first = {k: dict(v) for k, v in driver.db.nodes.items()}
        rels_after_first = sorted(
            (r["type"], r["from"], r["to"]) for r in driver.db.rels
        )

        gs.ensure_person_nodes(driver, USER, SPACE, [{"key": "rahul", "name": "Rahul"}])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev], [m1])

        nodes_after_second = {k: dict(v) for k, v in driver.db.nodes.items()}
        rels_after_second = sorted(
            (r["type"], r["from"], r["to"]) for r in driver.db.rels
        )

        self.assertEqual(nodes_after_first.keys(), nodes_after_second.keys())
        self.assertEqual(rels_after_first, rels_after_second, "second run changed the relationship set")

    def test_running_delete_media_twice_is_safe(self):
        driver = FakeDriver()
        m1 = media("photo1")
        ev = event("event1", ["photo1"])
        gs.sync_memory_graph(driver, USER, SPACE, MEMORY, [ev], [m1])

        gs.delete_media(driver, USER, SPACE, "photo1")
        gs.delete_media(driver, USER, SPACE, "photo1")  # must not raise, must not resurrect anything

        self.assertFalse(driver.db.node_exists(gk("media", "photo1")))


if __name__ == "__main__":
    unittest.main()
