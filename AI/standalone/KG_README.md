# Knowledge Graph module

Scope: `AI/standalone/kg_ingest.py`, `AI/standalone/kg_queries.py`,
`AI/tests/test_kg_isolation.py`. Nothing outside these files was changed.

This module builds a Neo4j knowledge graph (Person / Event / Media / Place
/ Tag nodes) from the existing MongoDB data (`persons`, `memories`,
`MediaMetadata`). It does not change what MongoDB stores or how the
Node/Express backend or React frontend work - it only reads from MongoDB
and writes to Neo4j.

## The one rule everything else follows

**Every node belongs to exactly one `userId` + `memSpaceId`. Nothing is
ever merged across that boundary**, even when two accounts (or two
MemSpaces in the same account) have a person/event/place/tag with an
identical name or title. See the docstring at the top of `kg_ingest.py`
for the full reasoning; the short version:

- Every node's Neo4j identity is a `graphKey`: `{userId}:{memSpaceId}:{type}:{localId}`.
- Every MERGE and every uniqueness constraint keys on `graphKey`, not on a bare name/id.
- Every node also carries plain `userId`/`memSpaceId` properties, and every query in this module filters on both explicitly, in addition to graphKey.
- MediaMetadata has no `userId`/`memSpaceId` of its own (see "MediaMetadata scoping" below), so media is scoped by which Memory it belongs to, not by a field on the media item itself.
- Sharing (Friendship, MemSpace contributors, a memory's `restrictedUsers`) is a MongoDB visibility concept only. Viewing another account's memory never creates a cross-account graph edge.

## Environment variables

| Variable | Default | Used for |
|---|---|---|
| `NEO4J_URI` | `bolt://localhost:7687` | Neo4j Bolt connection |
| `NEO4J_USER` | `neo4j` | Neo4j auth |
| `NEO4J_PASSWORD` | `neo4j` | Neo4j auth |

These aren't currently set anywhere in the repo's `.env` files - this
module has never been wired into a running environment (per
`Documents/FEATURES.md`, it's `[IMPLEMENTED BUT STANDALONE]`). Add them to
whichever `.env` the AI process loads, or pass `--uri`/`--user`/
`--password` on the CLI.

MongoDB connection reuses the existing `AI/core/db.py` (`MONGO_URI`,
`MONGO_DB_NAME` in that file) - no new Mongo config needed.

## Neo4j setup

No specific Neo4j edition/version is pinned anywhere in this repo
(`AI/requirements.txt` just lists `neo4j`, unpinned). The Cypher in this
module targets **Neo4j 4.4+** (Community or Enterprise) - that was already
the assumption in the pre-existing version of this file (the `CALL {}`
unit-subquery pattern requires it), and is preserved here rather than
assuming 5.x-only syntax. If you're setting up fresh, any current Neo4j
5.x server works fine too.

Constraints/indexes are created automatically by `ensure_constraints()`
(called at the start of `run_ingestion()`) - nothing to run by hand. It
also drops the old global constraints (`person_key`, `place_name`,
`event_id`, `media_id`, `tag_name`) if they exist from a previous version
of this script, since those enforced *global* uniqueness on name/id, which
is exactly what the scoping change below prevents.

## Running ingestion

```bash
python kg_ingest.py --user-id USER_A --memspace-id SPACE_1
```

`--user-id` and `--memspace-id` are both **required** - there is no
"ingest everything" mode. This is deliberate: the graph scope is always
`userId + memSpaceId` together.

To also clear and rebuild that scope's existing graph first (see
"Handling stale data" below):

```bash
python kg_ingest.py --user-id USER_A --memspace-id SPACE_1 --rebuild
```

Optional connection flags (fall back to the env vars above, then to
localhost defaults):

```bash
python kg_ingest.py --user-id USER_A --memspace-id SPACE_1 \
    --uri bolt://localhost:7687 --user neo4j --password yourpassword
```

## Calling it from other code

```python
from kg_ingest import run_ingestion

run_ingestion(
    user_id=str(memory.userId),
    memspace_id=str(memory.memSpaceId),
    uri=os.environ["NEO4J_URI"],
    user=os.environ["NEO4J_USER"],
    password=os.environ["NEO4J_PASSWORD"],
)
```

Both `user_id` and `memspace_id` are required (raises `ValueError`
otherwise). Pass `rebuild=True` to clear-then-rebuild that scope instead
of an incremental ingest.

Public functions in `kg_ingest.py`:

- `run_ingestion(user_id, memspace_id, uri, user, password, rebuild=False)` - the main entry point.
- `ingest_people(driver, user_id, memspace_id)`, `ingest_events(driver, user_id, memspace_id)`, `ingest_media(driver, user_id, memspace_id, event_ids)` - the individual steps, if you need finer-grained control. `ingest_events` returns the set of this scope's Memory ids; pass it straight into `ingest_media`.
- `clear_graph_scope(driver, user_id, memspace_id)` - deletes only this scope's nodes/relationships. Returns the number of nodes deleted.
- `rebuild_graph(driver, user_id, memspace_id)` - `clear_graph_scope` + full re-ingest.
- `make_graph_key(user_id, memspace_id, node_type, local_id)` - the graphKey formula, exported in case another module needs to compute the same key (e.g. to look up a specific node).

## Querying a user's graph safely

Use `kg_queries.py` rather than writing ad-hoc Cypher - every function
there requires `user_id` and `memspace_id` and filters on both:

```python
from kg_ingest import get_driver
from kg_queries import people_in_scope, events_for_person, scope_summary

driver = get_driver(uri, user, password)
people_in_scope(driver, user_id, memspace_id)
events_for_person(driver, user_id, memspace_id, person_key="rahul")
scope_summary(driver, user_id, memspace_id)  # node counts per label, useful after a rebuild
```

If you write a new query, never do this:

```cypher
MATCH (p:Person {name: $name}) RETURN p   -- WRONG: can return another user's data
```

Always filter on graphKey, or on `userId` + `memSpaceId` together:

```cypher
MATCH (p:Person)
WHERE p.userId = $userId AND p.memSpaceId = $memSpaceId AND p.name = $name
RETURN p
```

## Handling stale data

MongoDB stays the source of truth; Neo4j is a derived, disposable graph.
Rather than trying to patch every possible change (a memory deleted, a
person renamed, an event changed, a memory moved to another MemSpace, a
media item's `event_id` changing) individually in the ingest functions,
the recommended approach is:

```python
from kg_ingest import get_driver, rebuild_graph

driver = get_driver(uri, user, password)
rebuild_graph(driver, user_id, memspace_id)
```

or `python kg_ingest.py --user-id USER_A --memspace-id SPACE_1 --rebuild`
from the CLI. This clears **only** that scope (`clear_graph_scope`, which
matches on `userId`+`memSpaceId` and `DETACH DELETE`s) and re-ingests it
from MongoDB. It never touches any other user's or MemSpace's graph.

A memory moving to a different MemSpace is really two scopes changing at
once (it leaves the old scope, joins the new one) - rebuild both:
`rebuild_graph(driver, user_id, old_memspace_id)` and
`rebuild_graph(driver, user_id, new_memspace_id)`.

## MediaMetadata scoping

`persons` and `memories` already carry `userId`/`memSpaceId` in MongoDB
(`server/models/Person.js`, `server/models/Memory.js`), so people/events
ingestion filters on both directly.

`MediaMetadata` (read via `AI/core/db.py`, written by
`AI/standalone/metadata_pipeline.py`) is different: it's the offline
AI-pipeline collection, and it has no `userId`/`memSpaceId` field - only
`uploaded_by`/`owner` (a free-text label, not an account reference) and an
`event_id` that `memory_event_clustering.py` fills in once a media item is
clustered into a Memory document. This is a separate collection/path from
the `ImageMetadata` Mongoose model used by the live per-request upload
pipeline (`AI/pipelines/video_tasks.py`), which does carry a real
`userId`.

No schema or pipeline change was made to fix this. Instead, `ingest_media`
derives scope the same way the rest of the app already establishes a
Memory's ownership - through the Memory document: it only ingests media
whose `event_id` is one of *this scope's* Memory `_id`s (computed by
`ingest_events` immediately beforehand). Media with `event_id: None` -
not yet clustered into any Memory - has no reliable scope yet and is
skipped; a later `kg_ingest.py` run picks it up automatically once
`memory_event_clustering.py` assigns it an `event_id`.

If MediaMetadata later gains its own `userId`/`memSpaceId` field (e.g. if
the offline pipeline starts writing it at capture time), `ingest_media`'s
Mongo query can be simplified to filter on those fields directly instead
of via the event-id set - flagged here rather than done speculatively,
since that's a pipeline change outside this module's scope.

## Graph schema

```
(:Person {graphKey, userId, memSpaceId, key, name, relation})
(:Event  {graphKey, userId, memSpaceId, eventId, title, dateFormatted})
(:Media  {graphKey, userId, memSpaceId, mediaId, file_name, media_type,
          caption, captured_at, aesthetic_score})
(:Place  {graphKey, userId, memSpaceId, name})
(:Tag    {graphKey, userId, memSpaceId, name})

(Person)-[:APPEARS_IN]->(Media)
(Person)-[:FEATURED_IN]->(Event)
(Media)-[:PART_OF]->(Event)
(Media)-[:LOCATED_AT]->(Place)
(Event)-[:LOCATED_AT]->(Place)
(Media)-[:DEPICTS]->(Tag)
```

`graphKey` is `{userId}:{memSpaceId}:{type}:{localId}`, where `localId` is
`Person.key` / the Memory `_id` string / `media_id` / a slugified place
name / a slugified tag name, respectively. Uniqueness constraints are on
`graphKey` (see `KG_README.md` "Neo4j setup" above for why not a composite
node-key constraint).

## Tests

```bash
cd AI/tests
python -m unittest test_kg_isolation.py -v
```

Requires a reachable MongoDB and Neo4j (same env vars as above) - the
suite skips itself with a clear message if either is unreachable, rather
than failing. All fixtures use `TEST_FIXTURE_`-prefixed ids/users and are
cleaned up (Mongo delete + `clear_graph_scope`) in `setUp`/`tearDown`, so
runs never leave test data behind and never touch real data.

Covers: identical person/event/place/tag/media-id across two accounts
never merging; same account across two MemSpaces staying isolated;
idempotent re-ingestion; `clear_graph_scope` on one scope never affecting
another; scoped queries never returning another account's nodes; no
relationship ever crossing a `userId`/`memSpaceId` boundary; and a shared
(`restrictedUsers`) memory not creating a cross-account edge.
