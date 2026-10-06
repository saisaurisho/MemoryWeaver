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

=====================================================================
GRAPH SCOPE: every node belongs to exactly one userId + memSpaceId
=====================================================================

Every account must have its own logical knowledge graph, and every
MemSpace within an account is its own boundary inside that - this
mirrors how `Memory`/`Person`/`MemSpace` already work in MongoDB
(server/models/*.js), where every query is scoped by `{ userId }` or
`{ userId, memSpaceId }`, never by a bare name or title.

The graph scope is therefore always the pair:

    userId + memSpaceId

and NOTHING is ever merged across that boundary, even when two accounts
(or two MemSpaces in the same account) have a Person/Event/Place/Tag with
an identical name, title, or key. "User A and User B both have a memory
called 'Goa Trip' with a person named 'Rahul'" must produce two completely
disconnected pairs of nodes, not one shared pair - they may describe the
same real-world trip, but they are two different people's private records
of it, and this module has no way (and no business trying) to know whether
they're really "the same" Rahul or "the same" trip.

Concretely, every node gets a stable `graphKey`:

    {userId}:{memSpaceId}:{type}:{localId}

  userA:space1:person:person123
  userB:space2:person:person123      <- a completely different node

`graphKey` (not a bare name/id) is what every MERGE and every constraint
in this file keys on. Every node also carries plain `userId` and
`memSpaceId` properties (see `make_graph_key` below), so queries can
filter on scope directly instead of having to know the graphKey format -
see kg_queries.py for examples, and the "NEVER do this" query below.

    # NEVER - this can return another user's data:
    MATCH (p:Person {name: $name}) RETURN p

    # Always scope explicitly, via graphKey or via userId+memSpaceId:
    MATCH (p:Person {graphKey: $graphKey}) RETURN p
    # or
    MATCH (p:Person) WHERE p.userId = $userId AND p.memSpaceId = $memSpaceId
      AND p.name = $name
    RETURN p

Sharing (Friendship, MemSpace contributors, restrictedUsers on a Memory)
is a MongoDB-level visibility concept and is intentionally NOT reflected
here - viewing another account's memory never creates a graph edge into
that account's graph. If cross-account graph sharing is wanted later,
it should be a deliberate, separate feature, not a side effect of this
ingestion module.

=====================================================================
MediaMetadata has no userId/memSpaceId of its own
=====================================================================

`persons` and `memories` (Memory documents) already carry `userId` and
`memSpaceId` - see server/models/Person.js and server/models/Memory.js -
so ingest_people()/ingest_events() just filter on both directly.

The MediaMetadata collection this script reads (AI/core/db.py,
populated by metadata_pipeline.py) is different: it's the *offline*
AI-pipeline collection, has no userId/memSpaceId field, and only carries
`uploaded_by`/`owner` (a free-text label, not a real account reference)
plus an `event_id` that memory_event_clustering.py fills in once a media
item has been clustered into a Memory. (This is a separate path from the
`ImageMetadata` Mongoose collection used by the live per-request upload
pipeline in AI/pipelines/video_tasks.py, which does carry userId.)

Rather than guessing at ownership or changing the MediaMetadata schema,
this module derives scope for media the same way the rest of the app
already establishes a Memory's ownership: through the Memory document.
ingest_media() only ever looks at media whose `event_id` matches one of
*this scope's* Memory `_id`s (computed by ingest_events() right before
it). A media item with `event_id: None` - not yet clustered into any
Memory - has no reliable scope yet and is skipped; it will be ingested
automatically on a later run, once memory_event_clustering.py assigns it
to a Memory. This needed no schema/migration changes and never risks
pulling in another account's media.

Every node is MERGEd on its graphKey, so this is safe to re-run after
ingesting more photos or after ingesting another user's scope - it only
adds what's new, and can never touch another scope's nodes. Requires
Neo4j 4.4+ for the CALL {} unit-subquery pattern used to conditionally
link Place/Event/people/tags without dropping rows that have none of
those (a plain WHERE/UNWIND on an empty list would silently drop the row
from the rest of the query) - this project doesn't pin a Neo4j version
anywhere (see AI/requirements.txt), so 4.4+ compatibility is preserved
rather than assuming 5.x-only syntax.

Usage:
    python kg_ingest.py --user-id USER_A --memspace-id SPACE_1
    python kg_ingest.py --user-id USER_A --memspace-id SPACE_1 --rebuild
    python kg_ingest.py --user-id USER_A --memspace-id SPACE_1 \
        --uri bolt://localhost:7687 --user neo4j --password yourpassword

See KG_README.md in this directory for environment variables, setup, and
how another module can call run_ingestion()/rebuild_graph() directly.
"""

import argparse
import os
import re
import sys
from dotenv import load_dotenv

STANDALONE_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(STANDALONE_DIR)
ROOT_DIR = os.path.dirname(AI_DIR)
for _env in [os.path.join(STANDALONE_DIR, ".env"), os.path.join(AI_DIR, ".env"), os.path.join(ROOT_DIR, ".env")]:
    if os.path.isfile(_env):
        load_dotenv(_env)

for d in [AI_DIR, os.path.join(AI_DIR, "core"), os.path.join(AI_DIR, "extractors"), os.path.join(AI_DIR, "pipelines")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

from neo4j import GraphDatabase


try:
    from core.db import db
except ImportError:
    from db import db

person_collection = db["persons"]
memory_collection = db["memories"]
media_collection = db["MediaMetadata"]


# =====================================================
# GRAPH SCOPE / IDENTITY
# =====================================================

def _slugify(value):
    """
    Lowercase + collapse to hyphens so trivial formatting differences
    ("Goa", " goa ", "GOA, India") don't create duplicate Place/Tag nodes
    inside the same scope. Only affects the graphKey's localId - the
    displayed `name` property always keeps the original text.
    """
    slug = re.sub(r"[^a-z0-9]+", "-", value.strip().lower()).strip("-")
    return slug or "unknown"


def make_graph_key(user_id, memspace_id, node_type, local_id):
    """
    The single stable Neo4j identity for every node in this module:

        {userId}:{memSpaceId}:{node_type}:{local_id}

    Two nodes only ever MERGE together if they share userId, memSpaceId,
    type, AND local_id. This is what makes cross-user/cross-MemSpace
    merging structurally impossible rather than merely "unlikely" - see
    the module docstring for the full reasoning.
    """
    return f"{user_id}:{memspace_id}:{node_type}:{local_id}"


# =====================================================
# CONNECTION + SCHEMA
# =====================================================

def get_driver(uri, user, password):
    return GraphDatabase.driver(uri, auth=(user, password))


def ensure_constraints(driver):
    """
    Uniqueness constraints double as indexes, so repeated MERGEs stay fast
    as the graph grows - same rationale as before, but the constraint now
    lives on `graphKey` instead of the bare natural key (name/id), since
    the natural key is no longer globally unique by design (see module
    docstring: same name/title in two accounts must NOT merge).

    A single-property uniqueness constraint on `graphKey` is used rather
    than a composite node-key constraint on (userId, memSpaceId, ...):
    node-key constraint syntax and Enterprise/Community availability
    differ across Neo4j 4.x/5.x, whereas a single-property UNIQUE
    constraint works identically on 4.4+ Community and Enterprise, and
    `graphKey` already encodes the full scope as a string. If this
    project later pins a specific Neo4j version/edition, a composite
    node-key constraint could replace this - not assumed here since
    AI/requirements.txt does not pin one.

    The old global constraints (person_key, place_name, event_id,
    media_id, tag_name) are dropped first, in case an earlier run of this
    script already created them against a live database - leaving them in
    place would keep enforcing global uniqueness on `key`/`name`/etc.
    even after this file stops relying on it.
    """

    drop_statements = [
        "DROP CONSTRAINT person_key IF EXISTS",
        "DROP CONSTRAINT place_name IF EXISTS",
        "DROP CONSTRAINT event_id IF EXISTS",
        "DROP CONSTRAINT media_id IF EXISTS",
        "DROP CONSTRAINT tag_name IF EXISTS",
    ]

    create_statements = [
        "CREATE CONSTRAINT person_graphkey IF NOT EXISTS FOR (p:Person) REQUIRE p.graphKey IS UNIQUE",
        "CREATE CONSTRAINT place_graphkey  IF NOT EXISTS FOR (pl:Place) REQUIRE pl.graphKey IS UNIQUE",
        "CREATE CONSTRAINT event_graphkey  IF NOT EXISTS FOR (e:Event) REQUIRE e.graphKey IS UNIQUE",
        "CREATE CONSTRAINT media_graphkey  IF NOT EXISTS FOR (m:Media) REQUIRE m.graphKey IS UNIQUE",
        "CREATE CONSTRAINT tag_graphkey    IF NOT EXISTS FOR (t:Tag) REQUIRE t.graphKey IS UNIQUE",
        # Plain scope indexes - every scoped query in this module and in
        # kg_queries.py filters on (userId, memSpaceId) together.
        "CREATE INDEX person_scope IF NOT EXISTS FOR (p:Person) ON (p.userId, p.memSpaceId)",
        "CREATE INDEX place_scope  IF NOT EXISTS FOR (pl:Place) ON (pl.userId, pl.memSpaceId)",
        "CREATE INDEX event_scope  IF NOT EXISTS FOR (e:Event) ON (e.userId, e.memSpaceId)",
        "CREATE INDEX media_scope  IF NOT EXISTS FOR (m:Media) ON (m.userId, m.memSpaceId)",
        "CREATE INDEX tag_scope    IF NOT EXISTS FOR (t:Tag) ON (t.userId, t.memSpaceId)",
    ]

    with driver.session() as session:
        for statement in drop_statements:
            try:
                session.run(statement)
            except Exception as e:
                # IF EXISTS already makes this a no-op on modern Neo4j;
                # this catch only guards older servers where the
                # statement itself might not parse. Constraint creation
                # below is what actually matters for correctness.
                print(f"  (skipping '{statement}': {e})")
        for statement in create_statements:
            session.run(statement)


# =====================================================
# INGESTION: people
# =====================================================

def ingest_people(driver, user_id, memspace_id):
    """
    Ingests only Person documents owned by this exact userId + memSpaceId.
    Returns nothing - Person graphKeys are recomputed deterministically
    (make_graph_key) wherever they're needed, so no extra state has to be
    threaded through the other ingest_* functions.
    """

    people = list(person_collection.find({"userId": user_id, "memSpaceId": memspace_id}))

    if not people:
        print("No people to ingest.")
        return

    rows = [
        {
            "graphKey": make_graph_key(user_id, memspace_id, "person", p["key"]),
            "userId": user_id,
            "memSpaceId": memspace_id,
            "key": p["key"],
            "name": p.get("name", p["key"]),
            "relation": p.get("relation", ""),
        }
        for p in people
    ]

    query = """
    UNWIND $rows AS row
    MERGE (p:Person {graphKey: row.graphKey})
    SET p.userId = row.userId, p.memSpaceId = row.memSpaceId,
        p.key = row.key, p.name = row.name, p.relation = row.relation
    """

    with driver.session() as session:
        session.run(query, rows=rows)

    print(f"Ingested {len(rows)} Person node(s) for userId={user_id}, memSpaceId={memspace_id}.")


# =====================================================
# INGESTION: events (Memory documents)
# =====================================================

def ingest_events(driver, user_id, memspace_id):
    """
    Ingests only Memory documents owned by this exact userId + memSpaceId.

    Returns the set of Mongo `_id` strings (i.e. the Memory documents'
    own ids, used as `event_id` elsewhere) that belong to this scope, so
    ingest_media() can safely tell "this media belongs to one of this
    scope's events" apart from "this media's event_id happens to collide
    with an id from another scope" - MediaMetadata has no userId/
    memSpaceId of its own (see module docstring), so this set is the
    actual scope boundary for media ingestion.
    """

    memories = list(memory_collection.find({"userId": user_id, "memSpaceId": memspace_id}))

    if not memories:
        print("No events to ingest.")
        return set()

    rows = []
    event_ids = set()

    for m in memories:
        event_id = str(m["_id"])
        event_ids.add(event_id)

        location = (m.get("location") or "").strip()
        has_place = bool(location) and location.lower() != "unknown"

        rows.append({
            "graphKey": make_graph_key(user_id, memspace_id, "event", event_id),
            "userId": user_id,
            "memSpaceId": memspace_id,
            "eventId": event_id,
            "title": m.get("title", ""),
            "date": m.get("dateFormatted", ""),
            "placeGraphKey": make_graph_key(user_id, memspace_id, "place", _slugify(location)) if has_place else None,
            "placeName": location,
            "personGraphKeys": [
                make_graph_key(user_id, memspace_id, "person", person_key)
                for person_key in m.get("peopleIds", []) if person_key
            ],
        })

    query = """
    UNWIND $rows AS row
    MERGE (e:Event {graphKey: row.graphKey})
    SET e.userId = row.userId, e.memSpaceId = row.memSpaceId,
        e.eventId = row.eventId, e.title = row.title, e.dateFormatted = row.date

    WITH row, e
    CALL {
      WITH row, e
      WITH row, e WHERE row.placeGraphKey IS NOT NULL
      MERGE (pl:Place {graphKey: row.placeGraphKey})
      SET pl.userId = row.userId, pl.memSpaceId = row.memSpaceId, pl.name = row.placeName
      MERGE (e)-[:LOCATED_AT]->(pl)
    }

    WITH row, e
    CALL {
      WITH row, e
      UNWIND row.personGraphKeys AS personGraphKey
      MATCH (p:Person {graphKey: personGraphKey})
      WHERE p.userId = row.userId AND p.memSpaceId = row.memSpaceId
      MERGE (p)-[:FEATURED_IN]->(e)
    }
    """

    with driver.session() as session:
        session.run(query, rows=rows)

    print(f"Ingested {len(rows)} Event node(s) for userId={user_id}, memSpaceId={memspace_id}.")

    return event_ids


# =====================================================
# INGESTION: media (per-item MediaMetadata documents)
# =====================================================

def ingest_media(driver, user_id, memspace_id, event_ids):
    """
    Ingests only MediaMetadata items whose `event_id` is one of THIS
    scope's own Memory ids (see ingest_events and the module docstring
    for why that's the scope boundary for media). `event_ids` must come
    from a prior call to ingest_events() for the same userId+memSpaceId -
    it is not recomputed here so that callers can't accidentally widen
    the scope by passing an unrelated set.
    """

    if not event_ids:
        print("No events in this scope yet, so no media can be safely scoped to it. Skipping media ingestion.")
        return

    media_items = list(media_collection.find({"event_id": {"$in": list(event_ids)}}))

    if not media_items:
        print("No media to ingest.")
        return

    rows = []
    for item in media_items:
        person_keys = sorted({
            f["person_id"] for f in item.get("faces", []) if f.get("person_id")
        })
        tag_names = sorted({o["name"] for o in item.get("objects", []) if o.get("name")})

        location = (item.get("location") or "").strip()
        has_place = bool(location) and location.lower() != "unknown"

        rows.append({
            "graphKey": make_graph_key(user_id, memspace_id, "media", item["media_id"]),
            "userId": user_id,
            "memSpaceId": memspace_id,
            "mediaId": item["media_id"],
            "file_name": item.get("file_name", ""),
            "media_type": item.get("media_type", "Image"),
            "caption": item.get("caption", ""),
            "captured_at": item.get("captured_at"),
            "aesthetic_score": item.get("aesthetic_score"),
            "placeGraphKey": make_graph_key(user_id, memspace_id, "place", _slugify(location)) if has_place else None,
            "placeName": location,
            "eventGraphKey": make_graph_key(user_id, memspace_id, "event", item["event_id"]) if item.get("event_id") else None,
            "personGraphKeys": [
                make_graph_key(user_id, memspace_id, "person", person_key)
                for person_key in person_keys
            ],
            "tagRows": [
                {
                    "graphKey": make_graph_key(user_id, memspace_id, "tag", _slugify(tag_name)),
                    "name": tag_name,
                }
                for tag_name in tag_names
            ],
        })

    query = """
    UNWIND $rows AS row
    MERGE (m:Media {graphKey: row.graphKey})
    SET m.userId = row.userId, m.memSpaceId = row.memSpaceId, m.mediaId = row.mediaId,
        m.file_name = row.file_name, m.media_type = row.media_type,
        m.caption = row.caption, m.captured_at = row.captured_at,
        m.aesthetic_score = row.aesthetic_score

    WITH row, m
    CALL {
      WITH row, m
      WITH row, m WHERE row.placeGraphKey IS NOT NULL
      MERGE (pl:Place {graphKey: row.placeGraphKey})
      SET pl.userId = row.userId, pl.memSpaceId = row.memSpaceId, pl.name = row.placeName
      MERGE (m)-[:LOCATED_AT]->(pl)
    }

    WITH row, m
    CALL {
      WITH row, m
      WITH row, m WHERE row.eventGraphKey IS NOT NULL
      MATCH (e:Event {graphKey: row.eventGraphKey})
      WHERE e.userId = row.userId AND e.memSpaceId = row.memSpaceId
      MERGE (m)-[:PART_OF]->(e)
    }

    WITH row, m
    CALL {
      WITH row, m
      UNWIND row.personGraphKeys AS personGraphKey
      MATCH (p:Person {graphKey: personGraphKey})
      WHERE p.userId = row.userId AND p.memSpaceId = row.memSpaceId
      MERGE (p)-[:APPEARS_IN]->(m)
    }

    WITH row, m
    CALL {
      WITH row, m
      UNWIND row.tagRows AS tagRow
      MERGE (t:Tag {graphKey: tagRow.graphKey})
      SET t.userId = row.userId, t.memSpaceId = row.memSpaceId, t.name = tagRow.name
      MERGE (m)-[:DEPICTS]->(t)
    }
    """

    with driver.session() as session:
        session.run(query, rows=rows)

    print(f"Ingested {len(rows)} Media node(s) for userId={user_id}, memSpaceId={memspace_id}.")


# =====================================================
# SCOPED CLEAR / REBUILD
# =====================================================

def clear_graph_scope(driver, user_id, memspace_id):
    """
    Deletes ONLY the nodes (and their relationships) belonging to this
    exact userId + memSpaceId - every node in this module always carries
    both properties (see ingest_* above), so this can never touch another
    user's graph or another MemSpace belonging to the same user.

    This is the building block for handling deletes/renames/moves (a
    memory deleted, a person renamed, a media item's event_id changed,
    a memory moved to another MemSpace): rather than trying to patch each
    of those cases individually inside the ingest_* functions, clear this
    scope and rebuild it from MongoDB, which is always the source of
    truth. See rebuild_graph().

    Returns the number of nodes deleted.
    """

    query = """
    MATCH (n)
    WHERE n.userId = $userId AND n.memSpaceId = $memSpaceId
    DETACH DELETE n
    """

    with driver.session() as session:
        result = session.run(query, userId=user_id, memSpaceId=memspace_id)
        summary = result.consume()

    deleted = summary.counters.nodes_deleted
    print(f"Cleared {deleted} node(s) for userId={user_id}, memSpaceId={memspace_id}.")

    return deleted


def rebuild_graph(driver, user_id, memspace_id):
    """
    clear_graph_scope() followed by a full re-ingestion of this scope from
    MongoDB. Safe to call any time this scope's data has changed in ways
    the ingest_* functions don't patch in place (deletes, renames, a media
    item's event_id changing, a memory moving to a different MemSpace) -
    MongoDB stays the source of truth, and this scope's slice of the graph
    is fully disposable and rebuilt from it. Never touches any other
    user's or MemSpace's graph.
    """

    clear_graph_scope(driver, user_id, memspace_id)

    ingest_people(driver, user_id, memspace_id)
    event_ids = ingest_events(driver, user_id, memspace_id)
    ingest_media(driver, user_id, memspace_id, event_ids)


# =====================================================
# ORCHESTRATION
# =====================================================

SAMPLE_QUERIES = """
Once ingestion finishes, try these in Neo4j Browser / AuraDB console to
sanity-check the graph - set the $userId/$memSpaceId parameters first
(Browser: :param userId => "..."), and note every query below filters on
both, exactly as it should for any query against this graph:

  // Everyone who appears in memories at a given place, for one scope
  MATCH (p:Person)-[:APPEARS_IN]->(:Media)-[:LOCATED_AT]->(pl:Place)
  WHERE p.userId = $userId AND p.memSpaceId = $memSpaceId
    AND pl.userId = $userId AND pl.memSpaceId = $memSpaceId
    AND pl.name = "Goa, India"
  RETURN DISTINCT p.name

  // Two people who appear together, and where, for one scope
  MATCH (a:Person {userId: $userId, memSpaceId: $memSpaceId, name: "Priya"})
        -[:APPEARS_IN]->(m:Media)<-[:APPEARS_IN]-
        (b:Person {userId: $userId, memSpaceId: $memSpaceId, name: "Rahul"})
  OPTIONAL MATCH (m)-[:LOCATED_AT]->(pl:Place)
  RETURN m.file_name, pl.name

  // Every event a person was featured in, most recent first, for one scope
  MATCH (p:Person {userId: $userId, memSpaceId: $memSpaceId, name: "Priya"})
        -[:FEATURED_IN]->(e:Event)
  RETURN e.title, e.dateFormatted ORDER BY e.dateFormatted DESC

See kg_queries.py for the same patterns as reusable, parameterized Python
functions.
"""


def run_ingestion(user_id, memspace_id, uri=None, user=None, password=None, rebuild=False):
    """
    Public entry point for another module to call directly instead of
    shelling out to the CLI, e.g.:

        from kg_ingest import run_ingestion
        run_ingestion(
            user_id=str(memory.userId),
            memspace_id=str(memory.memSpaceId),
            rebuild=True
        )

    Both user_id and memspace_id are required - there is no "ingest
    everything" mode, by design (see module docstring: the graph scope is
    always userId + memSpaceId together, never memSpaceId alone, and
    never omitted). Pass rebuild=True to clear this scope's existing graph
    first (see rebuild_graph) - useful after deletes/renames/moves.
    """

    if not user_id or not memspace_id:
        raise ValueError(
            "run_ingestion requires both user_id and memspace_id - the graph "
            "scope is userId + memSpaceId, never memSpaceId alone."
        )

    uri = uri or os.environ.get("NEO4J_URI", "bolt://localhost:7687")
    user = user or os.environ.get("NEO4J_USERNAME") or os.environ.get("NEO4J_USER", "neo4j")
    password = password if password is not None else os.environ.get("NEO4J_PASSWORD", "")

    driver = get_driver(uri, user, password)

    try:
        driver.verify_connectivity()

    except Exception as e:
        print(f"Could not connect to Neo4j at {uri}: {e}")
        print("Check that Neo4j is running and the --uri/--user/--password values are correct.")
        driver.close()
        return

    try:
        ensure_constraints(driver)

        if rebuild:
            rebuild_graph(driver, user_id, memspace_id)
        else:
            ingest_people(driver, user_id, memspace_id)
            event_ids = ingest_events(driver, user_id, memspace_id)
            ingest_media(driver, user_id, memspace_id, event_ids)
    finally:
        driver.close()

    print(f"\nKnowledge graph ingestion complete for userId={user_id}, memSpaceId={memspace_id}.")
    print(SAMPLE_QUERIES)


# =====================================================
# REAL-TIME & ALBUM DELETION HOOKS
# =====================================================

def ingest_single_image_to_kg(user_id, memspace_id, memory_id, media_id, url, metadata):
    """
    Real-time Knowledge Graph updater triggered right after image metadata extraction.
    """
    if GraphDatabase is None:
        return False

    neo4j_uri = os.environ.get("NEO4J_URI", "bolt://localhost:7687")
    neo4j_user = os.environ.get("NEO4J_USER", "neo4j")
    neo4j_password = os.environ.get("NEO4J_PASSWORD", "1176Ka97@")

    try:
        driver = get_driver(neo4j_uri, neo4j_user, neo4j_password)
        if not driver:
            return False
        driver.verify_connectivity()
    except Exception:
        return False

    try:
        ensure_constraints(driver)
        caption = metadata.get("caption")
        if isinstance(caption, dict):
            caption = caption.get("caption", "")

        person_keys = sorted({
            f.get("person_id") for f in metadata.get("faces", []) if isinstance(f, dict) and f.get("person_id")
        })
        tag_names = sorted({
            o.get("name") for o in metadata.get("objects", []) if isinstance(o, dict) and o.get("name")
        })
        location = metadata.get("location") or "Unknown"

        row = {
            "graphKey": make_graph_key(user_id, memspace_id, "media", str(media_id)),
            "media_id": str(media_id),
            "file_name": str(url).split("/")[-1] if url else "",
            "caption": str(caption or ""),
            "aesthetic_score": metadata.get("aesthetic_score") or metadata.get("score"),
            "location": location,
            "placeGraphKey": make_graph_key(user_id, memspace_id, "place", location) if location and location != "Unknown" else None,
            "event_id": str(memory_id),
            "eventGraphKey": make_graph_key(user_id, memspace_id, "event", str(memory_id)) if memory_id else None,
            "people": [
                {"key": pk, "graphKey": make_graph_key(user_id, memspace_id, "person", pk)}
                for pk in person_keys
            ],
            "tags": [
                {"name": tn, "graphKey": make_graph_key(user_id, memspace_id, "tag", tn)}
                for tn in tag_names
            ],
            "memSpaceId": str(memspace_id or "default"),
            "userId": str(user_id or ""),
        }

        query = """
        MERGE (m:Media {graphKey: $row.graphKey})
        SET m.mediaId = $row.media_id, m.media_id = $row.media_id,
            m.file_name = $row.file_name, m.caption = $row.caption,
            m.aesthetic_score = $row.aesthetic_score, m.userId = $row.userId,
            m.memSpaceId = $row.memSpaceId

        WITH $row AS row, m
        CALL {
          WITH row, m
          WITH row, m WHERE row.placeGraphKey IS NOT NULL
          MERGE (pl:Place {graphKey: row.placeGraphKey})
          SET pl.userId = row.userId, pl.memSpaceId = row.memSpaceId, pl.name = row.location
          MERGE (m)-[:LOCATED_AT]->(pl)
        }

        WITH row, m
        CALL {
          WITH row, m
          WITH row, m WHERE row.eventGraphKey IS NOT NULL
          MERGE (e:Event {graphKey: row.eventGraphKey})
          SET e.eventId = row.event_id, e.event_id = row.event_id, e.userId = row.userId, e.memSpaceId = row.memSpaceId
          MERGE (m)-[:PART_OF]->(e)
        }

        WITH row, m
        CALL {
          WITH row, m
          UNWIND row.people AS pinfo
          MERGE (p:Person {graphKey: pinfo.graphKey})
          SET p.key = pinfo.key, p.userId = row.userId, p.memSpaceId = row.memSpaceId
          MERGE (p)-[:APPEARS_IN]->(m)
        }

        WITH row, m
        CALL {
          WITH row, m
          UNWIND row.tags AS tinfo
          MERGE (t:Tag {graphKey: tinfo.graphKey})
          SET t.name = tinfo.name, t.userId = row.userId, t.memSpaceId = row.memSpaceId
          MERGE (m)-[:DEPICTS]->(t)
        }
        """

        with driver.session() as session:
            session.run(query, row=row)
        driver.close()
        return True
    except Exception as err:
        print(f"[kg_ingest] Real-time KG update note for '{media_id}': {err}")
        return False


def delete_album_from_kg(user_id, memory_id):
    """
    Deletes all Media and Event nodes associated with a specific album (memory_id) for a user,
    along with their relationships, and cleans up any orphaned Place/Tag nodes.
    """
    if GraphDatabase is None:
        return False

    neo4j_uri = os.environ.get("NEO4J_URI", "bolt://localhost:7687")
    neo4j_user = os.environ.get("NEO4J_USERNAME") or os.environ.get("NEO4J_USER", "neo4j")
    neo4j_password = os.environ.get("NEO4J_PASSWORD", "")

    try:
        driver = get_driver(neo4j_uri, neo4j_user, neo4j_password)
        if not driver:
            return False

        with driver.session() as session:
            # 1. Match Memory node and attached Events and Media
            session.run("""
            MATCH (mem:Memory)
            WHERE (mem.memoryId = $memory_id OR mem.graphKey ENDS WITH (":memory:" + $memory_id))
              AND (mem.userId = $user_id OR $user_id = "" OR mem.userId IS NULL)
            OPTIONAL MATCH (mem)<-[:PART_OF]-(e:Event)
            OPTIONAL MATCH (e)<-[:PART_OF]-(m:Media)
            OPTIONAL MATCH (m)-[:CONTAINS_DETECTION]->(det:ObjectDetection)
            DETACH DELETE det, m, e, mem
            """, memory_id=str(memory_id), user_id=str(user_id or ""))

            # 2. Match any Event nodes keyed by this memory_id
            session.run("""
            MATCH (e:Event)
            WHERE (e.eventId = $memory_id OR e.memoryId = $memory_id OR e.event_id = $memory_id OR e.graphKey ENDS WITH (":event:" + $memory_id))
              AND (e.userId = $user_id OR $user_id = "" OR e.userId IS NULL)
            OPTIONAL MATCH (e)<-[:PART_OF]-(m:Media)
            OPTIONAL MATCH (m)-[:CONTAINS_DETECTION]->(det:ObjectDetection)
            DETACH DELETE det, m, e
            """, memory_id=str(memory_id), user_id=str(user_id or ""))

            # 3. Clean any orphaned Media matching this memory
            session.run("""
            MATCH (m:Media)
            WHERE (m.mediaId = $memory_id OR m.event_id = $memory_id)
              AND (m.userId = $user_id OR $user_id = "" OR m.userId IS NULL)
            OPTIONAL MATCH (m)-[:CONTAINS_DETECTION]->(det:ObjectDetection)
            DETACH DELETE det, m
            """, memory_id=str(memory_id), user_id=str(user_id or ""))

            # 4. Clean truly orphaned Place and Tag nodes
            session.run("""
            MATCH (n)
            WHERE (n:Place OR n:Tag) AND NOT (n)--()
            DELETE n
            """)

        driver.close()
        print(f"[kg_ingest] Successfully deleted album '{memory_id}' nodes & relationships from Knowledge Graph.")
        return True
    except Exception as err:
        print(f"[kg_ingest] Deleting album '{memory_id}' from KG note: {err}")
        return False


if __name__ == "__main__":

    parser = argparse.ArgumentParser(
        description="Ingest one account's MongoDB metadata (persons, memories, MediaMetadata) "
                     "into that account's scoped slice of the Neo4j knowledge graph."
    )
    parser.add_argument("--uri", default=os.environ.get("NEO4J_URI", "bolt://localhost:7687"))
    parser.add_argument("--user", default=os.environ.get("NEO4J_USERNAME") or os.environ.get("NEO4J_USER", "neo4j"))
    parser.add_argument("--password", default=os.environ.get("NEO4J_PASSWORD", ""))
    parser.add_argument("--user-id", required=True, help="MongoDB userId that owns this data - required, no default.")
    parser.add_argument("--memspace-id", required=True, help="MemSpace id to ingest - required, no default.")
    parser.add_argument(
        "--rebuild", action="store_true",
        help="Clear this userId+memSpaceId's existing graph first, then rebuild it from MongoDB. "
             "Use this after deletes/renames/moves so stale nodes/edges don't linger.",
    )

    args = parser.parse_args()

    run_ingestion(
        user_id=args.user_id,
        memspace_id=args.memspace_id,
        uri=args.uri,
        user=args.user,
        password=args.password,
        rebuild=args.rebuild,
    )
