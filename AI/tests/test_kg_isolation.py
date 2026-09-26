"""
Knowledge graph isolation tests for MemoryWeaver.

Tests:
  1. Same person name across two users -> no shared Person node
  2. Same event title across two users -> no shared Event node
  3. Same place across two users -> no shared Place node
  4. Same tag across two users -> no shared Tag node
  5. Same media identifier reused across two users -> no shared Media node
  6. Same user, two different MemSpaces -> still isolated from each other
  7. Re-running ingestion is idempotent (no duplicate nodes/edges)
  8. Clearing one scope's graph never touches another scope's graph
  9. Querying User A's scope never returns User B's nodes
  10. No Neo4j relationship ever crosses a userId/memSpaceId boundary

All fixtures use TEST_FIXTURE_-prefixed ids in MongoDB and are cleaned up
from both MongoDB and Neo4j (via clear_graph_scope) in setUp/tearDown.

Requires a reachable MongoDB (AI/core/db.py) and Neo4j (NEO4J_URI/
NEO4J_USER/NEO4J_PASSWORD, same defaults as kg_ingest.py's CLI). If either
is unreachable, the whole suite is skipped rather than failing, mirroring
how the rest of this project's tests behave when an external service
isn't running locally.
"""

import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "standalone")))

from core.db import db  # noqa: E402

import kg_ingest  # noqa: E402
import kg_queries  # noqa: E402

person_collection = db["persons"]
memory_collection = db["memories"]
media_collection = db["MediaMetadata"]

NEO4J_URI = os.environ.get("NEO4J_URI", "bolt://localhost:7687")
NEO4J_USER = os.environ.get("NEO4J_USER", "neo4j")
NEO4J_PASSWORD = os.environ.get("NEO4J_PASSWORD", "neo4j")

USER_A = "TEST_FIXTURE_USER_A"
USER_B = "TEST_FIXTURE_USER_B"
SPACE_1 = "TEST_FIXTURE_SPACE_1"
SPACE_2 = "TEST_FIXTURE_SPACE_2"

SCOPES = [
    (USER_A, SPACE_1),
    (USER_B, SPACE_2),
    (USER_A, SPACE_2),  # same user, second MemSpace - scenario 6
]


def _clear_mongo_fixtures():
    person_collection.delete_many({"userId": {"$in": [USER_A, USER_B]}})
    memory_collection.delete_many({"userId": {"$in": [USER_A, USER_B]}})
    media_collection.delete_many({"media_id": {"$regex": "^TEST_FIXTURE_"}})


def _clear_neo4j_fixtures(driver):
    for user_id, memspace_id in SCOPES:
        kg_ingest.clear_graph_scope(driver, user_id, memspace_id)


def _seed_scope(user_id, memspace_id, media_suffix):
    """
    Seeds one Person ("Rahul"), one Memory ("Goa Trip", featuring Rahul),
    and one MediaMetadata item (appearing in that memory, with Rahul's
    face and a "beach" tag) for the given scope - deliberately identical
    display names/titles/tags across scopes, since the isolation
    guarantee must hold *despite* that collision, not merely when data
    happens to differ.
    """

    person_collection.insert_one({
        "userId": user_id,
        "memSpaceId": memspace_id,
        "key": "rahul",
        "name": "Rahul",
        "relation": "Friend",
    })

    memory_result = memory_collection.insert_one({
        "userId": user_id,
        "memSpaceId": memspace_id,
        "title": "Goa Trip",
        "location": "Goa, India",
        "dateFormatted": "January 1, 2026",
        "peopleIds": ["rahul"],
        "tags": ["beach"],
    })
    event_id = str(memory_result.inserted_id)

    media_id = f"TEST_FIXTURE_MEDIA_{media_suffix}"
    media_collection.insert_one({
        "media_id": media_id,
        "file_name": f"{media_suffix}.jpg",
        "media_type": "Image",
        "location": "Goa, India",
        "event_id": event_id,
        "faces": [{"person_id": "rahul", "global_face_id": f"{media_id}_face_0"}],
        "objects": [{"name": "beach"}],
    })

    return event_id, media_id


class TestKnowledgeGraphIsolation(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        try:
            cls.driver = kg_ingest.get_driver(NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD)
            cls.driver.verify_connectivity()
        except Exception as e:
            raise unittest.SkipTest(f"Neo4j not reachable at {NEO4J_URI}: {e}")

        try:
            db.command("ping")
        except Exception as e:
            cls.driver.close()
            raise unittest.SkipTest(f"MongoDB not reachable: {e}")

        kg_ingest.ensure_constraints(cls.driver)
        _clear_mongo_fixtures()
        _clear_neo4j_fixtures(cls.driver)

    @classmethod
    def tearDownClass(cls):
        _clear_mongo_fixtures()
        _clear_neo4j_fixtures(cls.driver)
        cls.driver.close()

    def setUp(self):
        _clear_mongo_fixtures()
        _clear_neo4j_fixtures(self.driver)

    def tearDown(self):
        _clear_mongo_fixtures()
        _clear_neo4j_fixtures(self.driver)

    # -------------------------------------------------
    # helpers
    # -------------------------------------------------

    def _run(self, user_id, memspace_id):
        kg_ingest.ingest_people(self.driver, user_id, memspace_id)
        event_ids = kg_ingest.ingest_events(self.driver, user_id, memspace_id)
        kg_ingest.ingest_media(self.driver, user_id, memspace_id, event_ids)

    def _node_count(self, label, user_id, memspace_id):
        query = f"""
        MATCH (n:{label})
        WHERE n.userId = $userId AND n.memSpaceId = $memSpaceId
        RETURN count(n) AS c
        """
        with self.driver.session() as session:
            return session.run(query, userId=user_id, memSpaceId=memspace_id).single()["c"]

    def _cross_scope_relationship_count(self):
        """Any relationship whose two endpoints disagree on userId or memSpaceId."""
        query = """
        MATCH (a)-[r]->(b)
        WHERE a.userId IS NOT NULL AND b.userId IS NOT NULL
          AND (a.userId = $userA OR a.userId = $userB)
          AND (b.userId = $userA OR b.userId = $userB)
          AND (a.userId <> b.userId OR a.memSpaceId <> b.memSpaceId)
        RETURN count(r) AS c
        """
        with self.driver.session() as session:
            return session.run(query, userA=USER_A, userB=USER_B).single()["c"]

    # -------------------------------------------------
    # 1-5: identical names/titles/places/tags/media ids across users
    # -------------------------------------------------

    def test_same_person_name_across_users_does_not_merge(self):
        _seed_scope(USER_A, SPACE_1, "A1")
        _seed_scope(USER_B, SPACE_2, "B1")
        self._run(USER_A, SPACE_1)
        self._run(USER_B, SPACE_2)

        self.assertEqual(self._node_count("Person", USER_A, SPACE_1), 1)
        self.assertEqual(self._node_count("Person", USER_B, SPACE_2), 1)

        query = "MATCH (p:Person {name: 'Rahul'}) RETURN count(p) AS c"
        with self.driver.session() as session:
            total = session.run(query).single()["c"]
        self.assertEqual(total, 2, "expected two separate Rahul nodes, one per scope")

    def test_same_event_title_across_users_does_not_merge(self):
        _seed_scope(USER_A, SPACE_1, "A2")
        _seed_scope(USER_B, SPACE_2, "B2")
        self._run(USER_A, SPACE_1)
        self._run(USER_B, SPACE_2)

        query = "MATCH (e:Event {title: 'Goa Trip'}) RETURN count(e) AS c"
        with self.driver.session() as session:
            total = session.run(query).single()["c"]
        self.assertEqual(total, 2)

    def test_same_place_across_users_does_not_merge(self):
        _seed_scope(USER_A, SPACE_1, "A3")
        _seed_scope(USER_B, SPACE_2, "B3")
        self._run(USER_A, SPACE_1)
        self._run(USER_B, SPACE_2)

        query = "MATCH (pl:Place {name: 'Goa, India'}) RETURN count(pl) AS c"
        with self.driver.session() as session:
            total = session.run(query).single()["c"]
        self.assertEqual(total, 2)

    def test_same_tag_across_users_does_not_merge(self):
        _seed_scope(USER_A, SPACE_1, "A4")
        _seed_scope(USER_B, SPACE_2, "B4")
        self._run(USER_A, SPACE_1)
        self._run(USER_B, SPACE_2)

        query = "MATCH (t:Tag {name: 'beach'}) RETURN count(t) AS c"
        with self.driver.session() as session:
            total = session.run(query).single()["c"]
        self.assertEqual(total, 2)

    def test_same_media_id_reused_across_users_does_not_merge(self):
        # Same media_id on purpose - simulates an id collision/reuse.
        person_collection.insert_one({"userId": USER_A, "memSpaceId": SPACE_1, "key": "rahul", "name": "Rahul"})
        person_collection.insert_one({"userId": USER_B, "memSpaceId": SPACE_2, "key": "rahul", "name": "Rahul"})

        mem_a = memory_collection.insert_one({
            "userId": USER_A, "memSpaceId": SPACE_1, "title": "Goa Trip",
            "location": "Goa, India", "peopleIds": ["rahul"],
        })
        mem_b = memory_collection.insert_one({
            "userId": USER_B, "memSpaceId": SPACE_2, "title": "Goa Trip",
            "location": "Goa, India", "peopleIds": ["rahul"],
        })

        shared_media_id = "TEST_FIXTURE_MEDIA_SHARED"
        media_collection.insert_one({
            "media_id": shared_media_id, "file_name": "shared_a.jpg",
            "event_id": str(mem_a.inserted_id), "faces": [], "objects": [],
        })
        media_collection.insert_one({
            "media_id": shared_media_id, "file_name": "shared_b.jpg",
            "event_id": str(mem_b.inserted_id), "faces": [], "objects": [],
        })

        self._run(USER_A, SPACE_1)
        self._run(USER_B, SPACE_2)

        query = "MATCH (m:Media {mediaId: $mediaId}) RETURN count(m) AS c"
        with self.driver.session() as session:
            total = session.run(query, mediaId=shared_media_id).single()["c"]
        self.assertEqual(total, 2, "same media_id in two scopes must produce two Media nodes")

    # -------------------------------------------------
    # 6: same user, different MemSpaces
    # -------------------------------------------------

    def test_same_user_different_memspaces_are_isolated(self):
        _seed_scope(USER_A, SPACE_1, "A6")
        _seed_scope(USER_A, SPACE_2, "A6b")
        self._run(USER_A, SPACE_1)
        self._run(USER_A, SPACE_2)

        self.assertEqual(self._node_count("Person", USER_A, SPACE_1), 1)
        self.assertEqual(self._node_count("Person", USER_A, SPACE_2), 1)

        query = "MATCH (p:Person {userId: $userId, key: 'rahul'}) RETURN count(p) AS c"
        with self.driver.session() as session:
            total = session.run(query, userId=USER_A).single()["c"]
        self.assertEqual(total, 2, "same user, two MemSpaces, must be two separate Person nodes")

    # -------------------------------------------------
    # 7: idempotency
    # -------------------------------------------------

    def test_rerunning_ingestion_is_idempotent(self):
        _seed_scope(USER_A, SPACE_1, "A7")
        self._run(USER_A, SPACE_1)

        counts_first = {label: self._node_count(label, USER_A, SPACE_1)
                         for label in ("Person", "Event", "Media", "Place", "Tag")}

        self._run(USER_A, SPACE_1)
        self._run(USER_A, SPACE_1)

        counts_second = {label: self._node_count(label, USER_A, SPACE_1)
                          for label in ("Person", "Event", "Media", "Place", "Tag")}

        self.assertEqual(counts_first, counts_second)

    # -------------------------------------------------
    # 8: clearing one scope leaves others untouched
    # -------------------------------------------------

    def test_clearing_one_scope_does_not_affect_another(self):
        _seed_scope(USER_A, SPACE_1, "A8")
        _seed_scope(USER_B, SPACE_2, "B8")
        self._run(USER_A, SPACE_1)
        self._run(USER_B, SPACE_2)

        self.assertGreater(self._node_count("Person", USER_B, SPACE_2), 0)

        kg_ingest.clear_graph_scope(self.driver, USER_A, SPACE_1)

        self.assertEqual(self._node_count("Person", USER_A, SPACE_1), 0)
        self.assertEqual(self._node_count("Event", USER_A, SPACE_1), 0)
        self.assertEqual(self._node_count("Media", USER_A, SPACE_1), 0)
        # User B's scope must be completely unaffected.
        self.assertEqual(self._node_count("Person", USER_B, SPACE_2), 1)
        self.assertEqual(self._node_count("Event", USER_B, SPACE_2), 1)
        self.assertEqual(self._node_count("Media", USER_B, SPACE_2), 1)

    # -------------------------------------------------
    # 9: querying user A never returns user B's nodes
    # -------------------------------------------------

    def test_querying_user_a_never_returns_user_b_nodes(self):
        _seed_scope(USER_A, SPACE_1, "A9")
        _seed_scope(USER_B, SPACE_2, "B9")
        self._run(USER_A, SPACE_1)
        self._run(USER_B, SPACE_2)

        people = kg_queries.people_in_scope(self.driver, USER_A, SPACE_1)
        self.assertEqual(len(people), 1)
        self.assertEqual(people[0]["key"], "rahul")

        summary = kg_queries.scope_summary(self.driver, USER_A, SPACE_1)
        total_nodes = sum(row["count"] for row in summary)
        # Person + Event + Media + Place + Tag = 5 for this fixture, all User A's.
        self.assertEqual(total_nodes, 5)

    # -------------------------------------------------
    # 10: no relationship ever crosses a scope boundary
    # -------------------------------------------------

    def test_no_relationship_crosses_scope_boundary(self):
        _seed_scope(USER_A, SPACE_1, "A10")
        _seed_scope(USER_B, SPACE_2, "B10")
        self._run(USER_A, SPACE_1)
        self._run(USER_B, SPACE_2)

        self.assertEqual(self._cross_scope_relationship_count(), 0)

    # -------------------------------------------------
    # sharing must not create cross-account edges
    # -------------------------------------------------

    def test_shared_memory_does_not_merge_graphs(self):
        """
        A Memory shared via restrictedUsers/contributors is still owned by
        (and graphed under) its own userId+memSpaceId - restrictedUsers is
        not read by ingest_events at all, so granting User B view access
        to User A's memory cannot create a User A <-> User B graph edge.
        """
        person_collection.insert_one({"userId": USER_A, "memSpaceId": SPACE_1, "key": "rahul", "name": "Rahul"})
        memory_collection.insert_one({
            "userId": USER_A, "memSpaceId": SPACE_1, "title": "Goa Trip",
            "location": "Goa, India", "peopleIds": ["rahul"],
            "restrictedUsers": [USER_B],  # shared with User B for viewing
        })

        self._run(USER_A, SPACE_1)
        self._run(USER_B, SPACE_2)  # User B has nothing of their own yet

        self.assertEqual(self._node_count("Event", USER_A, SPACE_1), 1)
        self.assertEqual(self._node_count("Event", USER_B, SPACE_2), 0)
        self.assertEqual(self._cross_scope_relationship_count(), 0)


if __name__ == "__main__":
    unittest.main()
