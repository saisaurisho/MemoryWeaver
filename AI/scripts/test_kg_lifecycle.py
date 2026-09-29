"""
End-to-End Lifecycle Test for Cloud Neo4j AuraDB:
1. Insert / Create test nodes & relationships (Person, Place, Tag, Event, Media)
2. Retrieve via Knowledge Graph Traversal (retrieve_knowledge_graph)
3. Update node properties & relations
4. Delete and verify complete cleanup
"""

import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
_AI_DIR = os.path.dirname(_HERE)
if _AI_DIR not in sys.path:
    sys.path.insert(0, _AI_DIR)

from dotenv import load_dotenv
load_dotenv(os.path.join(_AI_DIR, ".env"))

from MemoryRAG.graph_retrieval import get_neo4j_driver, retrieve_knowledge_graph
from standalone.kg_ingest import make_graph_key

TEST_USER_ID = "test_user_lifecycle_88"
TEST_MEMSPACE_ID = "test_space_lifecycle_88"
TEST_EVENT_ID = "test_event_goa_2026"
TEST_MEDIA_ID = "test_media_photo_101"


def run_lifecycle_test():
    print("==================================================")
    print("NEO4J AURADB KNOWLEDGE GRAPH LIFECYCLE TEST")
    print("==================================================")

    driver = get_neo4j_driver()
    if not driver:
        print("[-] FAILED: Could not obtain Neo4j AuraDB driver.")
        sys.exit(1)

    print("[+] Step 0: Driver connected to AuraDB successfully.")

    # -------------------------------------------------------------------------
    # PHASE 1: INSERTION / CREATION
    # -------------------------------------------------------------------------
    print("\n[+] Step 1: Inserting test entities into AuraDB...")

    media_key = make_graph_key(TEST_USER_ID, TEST_MEMSPACE_ID, "media", TEST_MEDIA_ID)
    event_key = make_graph_key(TEST_USER_ID, TEST_MEMSPACE_ID, "event", TEST_EVENT_ID)
    person_key = make_graph_key(TEST_USER_ID, TEST_MEMSPACE_ID, "person", "alex_99")
    place_key = make_graph_key(TEST_USER_ID, TEST_MEMSPACE_ID, "place", "baga-beach-goa")
    tag_key = make_graph_key(TEST_USER_ID, TEST_MEMSPACE_ID, "tag", "team-outing")

    with driver.session() as session:
        # Clean any leftovers first
        session.run("MATCH (n {userId: $uid}) DETACH DELETE n", uid=TEST_USER_ID)

        cypher_insert = """
        MERGE (m:Media {graphKey: $media_key})
        SET m.userId = $uid, m.memSpaceId = $space, m.mediaId = $mid,
            m.url = 'https://memoryweaver.test/photos/team_beach.jpg',
            m.caption = 'Team celebration at the beach with colleagues',
            m.aestheticScore = 0.88

        MERGE (e:Event {graphKey: $event_key})
        SET e.userId = $uid, e.memSpaceId = $space, e.eventId = $eid,
            e.title = 'Goa Team Offsite 2026', e.dateFormatted = '2026-09-30'

        MERGE (p:Person {graphKey: $person_key})
        SET p.userId = $uid, p.memSpaceId = $space, p.name = 'Alex Rivera',
            p.relation = 'colleague', p.key = 'alex_99'

        MERGE (pl:Place {graphKey: $place_key})
        SET pl.userId = $uid, pl.memSpaceId = $space, pl.name = 'Baga Beach, Goa'

        MERGE (t:Tag {graphKey: $tag_key})
        SET t.userId = $uid, t.memSpaceId = $space, t.name = 'team outing'

        // Connect graph edges
        MERGE (m)-[:PART_OF]->(e)
        MERGE (e)-[:LOCATED_AT]->(pl)
        MERGE (p)-[:APPEARS_IN]->(m)
        MERGE (p)-[:FEATURED_IN]->(e)
        MERGE (m)-[:DEPICTS]->(t)
        """
        session.run(
            cypher_insert,
            media_key=media_key,
            event_key=event_key,
            person_key=person_key,
            place_key=place_key,
            tag_key=tag_key,
            uid=TEST_USER_ID,
            space=TEST_MEMSPACE_ID,
            mid=TEST_MEDIA_ID,
            eid=TEST_EVENT_ID
        )

        res = session.run("MATCH (n {userId: $uid}) RETURN count(n) AS cnt", uid=TEST_USER_ID).single()
        print(f"    Created {res['cnt']} test nodes with relationships in AuraDB!")
        assert res['cnt'] >= 5, f"Expected at least 5 nodes, got {res['cnt']}"

    # -------------------------------------------------------------------------
    # PHASE 2: RETRIEVAL
    # -------------------------------------------------------------------------
    print("\n[+] Step 2: Testing Graph-RAG Retrieval from AuraDB...")
    query = "Alex at beach in Goa"
    retrieval_res = retrieve_knowledge_graph(
        query_text=query,
        user_id=TEST_USER_ID,
        mem_space_id=TEST_MEMSPACE_ID,
        top_k=5
    )

    media_items = retrieval_res.get("media_results", [])
    print(f"    Query: '{query}' -> Retrieved {len(media_items)} media items.")
    for item in media_items:
        print(f"     - Media ID: {item.get('id')}")
        print(f"     - URL: {item.get('url')}")
        print(f"     - Caption: {item.get('snippet')}")
        print(f"     - Location: {item.get('location')}")
        print(f"     - Score: {item.get('score')}")

    assert len(media_items) > 0, "Retrieval returned 0 items from AuraDB!"
    top_hit = media_items[0]
    assert "team_beach.jpg" in top_hit["url"], "Retrieved wrong photo URL"
    assert "Baga Beach" in (top_hit.get("location") or ""), "Location did not match"
    print("    [OK] Retrieval verified successfully!")

    # -------------------------------------------------------------------------
    # PHASE 3: UPDATION
    # -------------------------------------------------------------------------
    print("\n[+] Step 3: Testing node and relationship update...")
    with driver.session() as session:
        update_cypher = """
        MATCH (m:Media {graphKey: $media_key})
        SET m.caption = 'Sunset celebration with the team in Goa',
            m.aestheticScore = 0.95
        WITH m
        MERGE (new_tag:Tag {graphKey: $new_tag_key})
        SET new_tag.userId = $uid, new_tag.memSpaceId = $space, new_tag.name = 'sunset party'
        MERGE (m)-[:DEPICTS]->(new_tag)
        """
        new_tag_key = make_graph_key(TEST_USER_ID, TEST_MEMSPACE_ID, "tag", "sunset-party")
        session.run(
            update_cypher,
            media_key=media_key,
            new_tag_key=new_tag_key,
            uid=TEST_USER_ID,
            space=TEST_MEMSPACE_ID
        )

    # Verify update through retrieval with new keywords
    updated_query = "sunset party Alex"
    updated_res = retrieve_knowledge_graph(
        query_text=updated_query,
        user_id=TEST_USER_ID,
        mem_space_id=TEST_MEMSPACE_ID,
        top_k=5
    )
    updated_items = updated_res.get("media_results", [])
    print(f"    Updated Query: '{updated_query}' -> Retrieved {len(updated_items)} items.")
    assert len(updated_items) > 0, "Failed to retrieve updated node"
    assert "Sunset celebration" in updated_items[0].get("snippet", ""), "Updated caption not reflected"
    print(f"    Updated Caption reflected: '{updated_items[0].get('snippet')}'")
    print("    [OK] Updation verified successfully!")

    # -------------------------------------------------------------------------
    # PHASE 4: DELETION
    # -------------------------------------------------------------------------
    print("\n[+] Step 4: Testing deletion and cleanup from AuraDB...")
    with driver.session() as session:
        # Delete test scope
        session.run("MATCH (n {userId: $uid}) DETACH DELETE n", uid=TEST_USER_ID)
        post_del = session.run("MATCH (n {userId: $uid}) RETURN count(n) AS cnt", uid=TEST_USER_ID).single()
        print(f"    Remaining nodes for test user: {post_del['cnt']}")
        assert post_del['cnt'] == 0, f"Expected 0 nodes after deletion, found {post_del['cnt']}"

    # Verify retrieval returns 0 items now
    post_del_res = retrieve_knowledge_graph(
        query_text="Alex at beach in Goa",
        user_id=TEST_USER_ID,
        mem_space_id=TEST_MEMSPACE_ID,
        top_k=5
    )
    assert len(post_del_res.get("media_results", [])) == 0, "Nodes still retrievable after deletion"
    print("    [OK] Deletion and cleanup verified successfully!")

    print("\n==================================================")
    print("ALL 4 PHASES (INSERT -> RETRIEVE -> UPDATE -> DELETE) PASSED!")
    print("Neo4j AuraDB Cloud Knowledge Graph is 100% operational.")
    print("==================================================")


if __name__ == "__main__":
    run_lifecycle_test()
