"""
Safe, scoped read helpers for the MemoryWeaver knowledge graph.

Every function here takes user_id and memspace_id as required arguments
and filters on both in the Cypher itself - see kg_ingest.py's module
docstring for why that boundary exists and must never be skipped. None of
these functions accept a bare name/title/id without scope, on purpose:
that shape of query is exactly what could leak another account's data.

These are examples/building blocks for whoever integrates this module
(e.g. a future `GET /api/knowledge-graph/...` backend route) - they are
plain functions returning lists of dicts, no framework dependency, so
they can be called directly from a script, a notebook, or wrapped by a
web route.
"""

from neo4j import GraphDatabase


def get_driver(uri, user, password):
    return GraphDatabase.driver(uri, auth=(user, password))


def people_in_scope(driver, user_id, memspace_id):
    """All Person nodes for this account's MemSpace."""

    query = """
    MATCH (p:Person)
    WHERE p.userId = $userId AND p.memSpaceId = $memSpaceId
    RETURN p.key AS key, p.name AS name, p.relation AS relation
    ORDER BY p.name
    """

    with driver.session() as session:
        return [record.data() for record in session.run(query, userId=user_id, memSpaceId=memspace_id)]


def events_for_person(driver, user_id, memspace_id, person_key):
    """Every Event a given Person (by their Person.key) was featured in, most recent first."""

    query = """
    MATCH (p:Person {userId: $userId, memSpaceId: $memSpaceId, key: $personKey})
          -[:FEATURED_IN]->(e:Event)
    WHERE e.userId = $userId AND e.memSpaceId = $memSpaceId
    RETURN e.eventId AS eventId, e.title AS title, e.dateFormatted AS date
    ORDER BY e.dateFormatted DESC
    """

    with driver.session() as session:
        return [
            record.data()
            for record in session.run(
                query, userId=user_id, memSpaceId=memspace_id, personKey=person_key
            )
        ]


def people_who_appear_together(driver, user_id, memspace_id, person_key_a, person_key_b):
    """Media items where two Persons (by Person.key) both appear, for one scope."""

    query = """
    MATCH (a:Person {userId: $userId, memSpaceId: $memSpaceId, key: $keyA})
          -[:APPEARS_IN]->(m:Media)<-[:APPEARS_IN]-
          (b:Person {userId: $userId, memSpaceId: $memSpaceId, key: $keyB})
    WHERE m.userId = $userId AND m.memSpaceId = $memSpaceId
    OPTIONAL MATCH (m)-[:LOCATED_AT]->(pl:Place)
    RETURN m.mediaId AS mediaId, m.file_name AS fileName, pl.name AS place
    """

    with driver.session() as session:
        return [
            record.data()
            for record in session.run(
                query, userId=user_id, memSpaceId=memspace_id, keyA=person_key_a, keyB=person_key_b
            )
        ]


def media_at_place(driver, user_id, memspace_id, place_name):
    """Every Media item located at a given place name, for one scope."""

    query = """
    MATCH (m:Media)-[:LOCATED_AT]->(pl:Place)
    WHERE m.userId = $userId AND m.memSpaceId = $memSpaceId
      AND pl.userId = $userId AND pl.memSpaceId = $memSpaceId
      AND pl.name = $placeName
    RETURN m.mediaId AS mediaId, m.file_name AS fileName, m.captured_at AS capturedAt
    ORDER BY m.captured_at
    """

    with driver.session() as session:
        return [
            record.data()
            for record in session.run(
                query, userId=user_id, memSpaceId=memspace_id, placeName=place_name
            )
        ]


def media_with_tag(driver, user_id, memspace_id, tag_name):
    """Every Media item DEPICTS-ing a given tag name, for one scope."""

    query = """
    MATCH (m:Media)-[:DEPICTS]->(t:Tag)
    WHERE m.userId = $userId AND m.memSpaceId = $memSpaceId
      AND t.userId = $userId AND t.memSpaceId = $memSpaceId
      AND t.name = $tagName
    RETURN m.mediaId AS mediaId, m.file_name AS fileName
    ORDER BY m.captured_at
    """

    with driver.session() as session:
        return [
            record.data()
            for record in session.run(
                query, userId=user_id, memSpaceId=memspace_id, tagName=tag_name
            )
        ]


def scope_summary(driver, user_id, memspace_id):
    """Quick node-count sanity check for one scope - useful after ingestion/rebuild."""

    query = """
    MATCH (n)
    WHERE n.userId = $userId AND n.memSpaceId = $memSpaceId
    RETURN labels(n)[0] AS label, count(n) AS count
    ORDER BY label
    """

    with driver.session() as session:
        return [record.data() for record in session.run(query, userId=user_id, memSpaceId=memspace_id)]
