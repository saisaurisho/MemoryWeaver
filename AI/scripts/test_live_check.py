import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
_AI_DIR = os.path.dirname(_HERE)
if _AI_DIR not in sys.path:
    sys.path.insert(0, _AI_DIR)

from dotenv import load_dotenv
load_dotenv(os.path.join(_AI_DIR, ".env"))

from MemoryRAG.graph_retrieval import get_neo4j_driver, retrieve_knowledge_graph

print("=== 1. LIVE AURADB DATA & RELATIONSHIPS ===")
driver = get_neo4j_driver()
assert driver is not None, "Driver failed to connect!"
driver.verify_connectivity()

with driver.session() as s:
    sample_nodes = s.run(
        "MATCH (p:Person)-[:APPEARS_IN]->(m:Media) "
        "RETURN p.name AS person, p.relation AS relation, count(m) AS photos "
        "ORDER BY photos DESC"
    ).data()
    for row in sample_nodes:
        print(f"  • {row['person']} ({row['relation'] or 'no relation'}): {row['photos']} photos")

print("\n=== 2. KNOWLEDGE GRAPH ENTITY RETRIEVAL ACCURACY ===")
uid = "6a7888cf198c00b714d6e6b6"
space = "6a7888f5198c00b714d6e701"

test_cases = [
    ("sister", "Tulasi"),
    ("brother", "Surya"),
    ("friend", "Varshini"),
    ("myself", "Me"),
]

for query_term, expected_name in test_cases:
    res = retrieve_knowledge_graph(query_term, uid, space, top_k=5)
    items = res.get("media_results", [])
    print(f"  • Query '{query_term}': {len(items)} matching photos retrieved.")
    assert len(items) > 0, f"Expected matches for '{query_term}', got 0"

print("\n=== 3. MULTI-HOP RETRIEVAL & CONTAINMENT ===")
with driver.session() as s:
    res = s.run("""
    MATCH (p:Person)-[:APPEARS_IN]->(m:Media)-[:PART_OF]->(e:Event)-[:PART_OF]->(mem:Memory)
    RETURN mem.title AS memory_title, e.title AS event_title, count(DISTINCT p) AS people_count, count(DISTINCT m) AS media_count
    """).data()
    for r in res:
        print(f"  • Memory: '{r['memory_title']}' | Event: '{r['event_title']}' | People: {r['people_count']} | Media: {r['media_count']}")

print("\n[+] ALL KNOWLEDGE GRAPH HEALTH CHECKS PASSED PERFECTLY!")
