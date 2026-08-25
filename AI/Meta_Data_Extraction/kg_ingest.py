"""
Knowledge graph ingestion for MemoryWeaver - step 6.

Reads the now-resolved MongoDB collections - persons, memories (= events),
and per-item MediaMetadata - and builds a Neo4j graph out of them:

  Nodes:  Person, Place, Event, Media, Tag
  Edges:  (Person)-[:APPEARS_IN]->(Media)
          (Person)-[:FEATURED_IN]->(Event)
          (Media)-[:PART_OF]->(Event)
          (Media)-[:LOCATED_AT]->(Place)
          (Media)-[:DEPICTS]->(Tag)
          (Event)-[:LOCATED_AT]->(Place)

This only produces a genuinely connected graph once steps 3 (face
clustering) and 4 (event clustering) have actually run - a Media item
without a resolved person_id/event_id still becomes a Media node, it just
won't have APPEARS_IN/PART_OF edges yet until those are filled in.

Every node is MERGEd on a stable key (media_id, person key, event_id, or
place name), so this is safe to re-run after ingesting more photos - it
only adds what's new. Requires Neo4j 4.4+ for the CALL {} unit-subquery
pattern used to conditionally link Place/Event/people/tags without
dropping rows that have none of those (a plain WHERE/UNWIND on an empty
list would silently drop the row from the rest of the query).

Usage:
    python kg_ingest.py --memspace-id default
    python kg_ingest.py --uri bolt://localhost:7687 --user neo4j --password yourpassword
"""

import argparse
import os

from neo4j import GraphDatabase

from db import db

person_collection = db["persons"]
memory_collection = db["memories"]
media_collection = db["MediaMetadata"]


# =====================================================
# CONNECTION + SCHEMA
# =====================================================

def get_driver(uri, user, password):
    return GraphDatabase.driver(uri, auth=(user, password))


def ensure_constraints(driver):
    """Uniqueness constraints double as indexes, so repeated MERGEs stay fast as the graph grows."""

    statements = [
        "CREATE CONSTRAINT person_key IF NOT EXISTS FOR (p:Person) REQUIRE p.key IS UNIQUE",
        "CREATE CONSTRAINT place_name IF NOT EXISTS FOR (pl:Place) REQUIRE pl.name IS UNIQUE",
        "CREATE CONSTRAINT event_id IF NOT EXISTS FOR (e:Event) REQUIRE e.event_id IS UNIQUE",
        "CREATE CONSTRAINT media_id IF NOT EXISTS FOR (m:Media) REQUIRE m.media_id IS UNIQUE",
        "CREATE CONSTRAINT tag_name IF NOT EXISTS FOR (t:Tag) REQUIRE t.name IS UNIQUE",
    ]

    with driver.session() as session:
        for statement in statements:
            session.run(statement)


# =====================================================
# INGESTION: people
# =====================================================

def ingest_people(driver, memspace_id):

    people = list(person_collection.find({"memSpaceId": memspace_id}))

    if not people:
        print("No people to ingest.")
        return

    rows = [
        {"key": p["key"], "name": p.get("name", p["key"]), "relation": p.get("relation", "")}
        for p in people
    ]

    query = """
    UNWIND $rows AS row
    MERGE (p:Person {key: row.key})
    SET p.name = row.name, p.relation = row.relation
    """

    with driver.session() as session:
        session.run(query, rows=rows)

    print(f"Ingested {len(rows)} Person node(s).")


# =====================================================
# INGESTION: events (Memory documents)
# =====================================================

def ingest_events(driver, memspace_id):

    memories = list(memory_collection.find({"memSpaceId": memspace_id}))

    if not memories:
        print("No events to ingest.")
        return

    rows = [
        {
            "event_id": str(m["_id"]),
            "title": m.get("title", ""),
            "date": m.get("dateFormatted", ""),
            "location": m.get("location", "Unknown"),
            "people": m.get("peopleIds", []),
        }
        for m in memories
    ]

    query = """
    UNWIND $rows AS row
    MERGE (e:Event {event_id: row.event_id})
    SET e.title = row.title, e.dateFormatted = row.date

    WITH row, e
    CALL {
      WITH row, e
      WITH row, e WHERE row.location IS NOT NULL AND row.location <> "Unknown"
      MERGE (pl:Place {name: row.location})
      MERGE (e)-[:LOCATED_AT]->(pl)
    }

    WITH row, e
    CALL {
      WITH row, e
      UNWIND row.people AS person_key
      MATCH (p:Person {key: person_key})
      MERGE (p)-[:FEATURED_IN]->(e)
    }
    """

    with driver.session() as session:
        session.run(query, rows=rows)

    print(f"Ingested {len(rows)} Event node(s).")


# =====================================================
# INGESTION: media (per-item MediaMetadata documents)
# =====================================================

def ingest_media(driver):

    # MediaMetadata docs are keyed by uploaded_by, not memSpaceId, today -
    # ingest everything for now; scope this by memspace once that field
    # exists on MediaMetadata too.
    media_items = list(media_collection.find({}))

    if not media_items:
        print("No media to ingest.")
        return

    rows = []
    for item in media_items:
        person_keys = sorted({
            f["person_id"] for f in item.get("faces", []) if f.get("person_id")
        })
        tag_names = sorted({o["name"] for o in item.get("objects", [])})

        rows.append({
            "media_id": item["media_id"],
            "file_name": item.get("file_name", ""),
            "media_type": item.get("media_type", "Image"),
            "caption": item.get("caption", ""),
            "captured_at": item.get("captured_at"),
            "aesthetic_score": item.get("aesthetic_score"),
            "location": item.get("location", "Unknown"),
            "event_id": item.get("event_id"),
            "people": person_keys,
            "tags": tag_names,
        })

    query = """
    UNWIND $rows AS row
    MERGE (m:Media {media_id: row.media_id})
    SET m.file_name = row.file_name, m.media_type = row.media_type,
        m.caption = row.caption, m.captured_at = row.captured_at,
        m.aesthetic_score = row.aesthetic_score

    WITH row, m
    CALL {
      WITH row, m
      WITH row, m WHERE row.location IS NOT NULL AND row.location <> "Unknown"
      MERGE (pl:Place {name: row.location})
      MERGE (m)-[:LOCATED_AT]->(pl)
    }

    WITH row, m
    CALL {
      WITH row, m
      WITH row, m WHERE row.event_id IS NOT NULL
      MERGE (e:Event {event_id: row.event_id})
      MERGE (m)-[:PART_OF]->(e)
    }

    WITH row, m
    CALL {
      WITH row, m
      UNWIND row.people AS person_key
      MERGE (p:Person {key: person_key})
      MERGE (p)-[:APPEARS_IN]->(m)
    }

    WITH row, m
    CALL {
      WITH row, m
      UNWIND row.tags AS tag_name
      MERGE (t:Tag {name: tag_name})
      MERGE (m)-[:DEPICTS]->(t)
    }
    """

    with driver.session() as session:
        session.run(query, rows=rows)

    print(f"Ingested {len(rows)} Media node(s).")


# =====================================================
# ORCHESTRATION
# =====================================================

SAMPLE_QUERIES = """
Once ingestion finishes, try these in Neo4j Browser / AuraDB console to sanity-check the graph:

  // Everyone who appears in memories at a given place
  MATCH (p:Person)-[:APPEARS_IN]->(:Media)-[:LOCATED_AT]->(pl:Place {name: "Goa, India"})
  RETURN DISTINCT p.name

  // Two people who appear together, and where
  MATCH (a:Person {name: "Priya"})-[:APPEARS_IN]->(m:Media)<-[:APPEARS_IN]-(b:Person {name: "Rahul"})
  OPTIONAL MATCH (m)-[:LOCATED_AT]->(pl:Place)
  RETURN m.file_name, pl.name

  // Every event a person was featured in, most recent first
  MATCH (p:Person {name: "Priya"})-[:FEATURED_IN]->(e:Event)
  RETURN e.title, e.dateFormatted ORDER BY e.dateFormatted DESC
"""


def run_ingestion(uri, user, password, memspace_id):

    driver = get_driver(uri, user, password)

    try:
        driver.verify_connectivity()
    except Exception as e:
        print(f"Could not connect to Neo4j at {uri}: {e}")
        print("Check that Neo4j is running and the --uri/--user/--password values are correct.")
        return

    ensure_constraints(driver)

    ingest_people(driver, memspace_id)
    ingest_events(driver, memspace_id)
    ingest_media(driver)

    driver.close()

    print("\nKnowledge graph ingestion complete.")
    print(SAMPLE_QUERIES)


if __name__ == "__main__":

    parser = argparse.ArgumentParser(
        description="Ingest MongoDB metadata (persons, memories, MediaMetadata) into the Neo4j knowledge graph."
    )
    parser.add_argument("--uri", default=os.environ.get("NEO4J_URI", "bolt://localhost:7687"))
    parser.add_argument("--user", default=os.environ.get("NEO4J_USER", "neo4j"))
    parser.add_argument("--password", default=os.environ.get("NEO4J_PASSWORD", "neo4j"))
    parser.add_argument("--memspace-id", default="default")

    args = parser.parse_args()

    run_ingestion(args.uri, args.user, args.password, args.memspace_id)
