import sys
import os
from pathlib import Path
from dotenv import load_dotenv

_HERE = Path(__file__).resolve().parent
_ROOT = _HERE.parent.parent
_AI_DIR = _ROOT / "AI"
sys.path.insert(0, str(_AI_DIR))

load_dotenv(_AI_DIR / ".env")

from neo4j import GraphDatabase
from standalone.kg_ingest import get_driver, ingest_single_image_to_kg

mem_id = sys.argv[1]
user_id = sys.argv[2]
memspace_id = sys.argv[3]
m1 = sys.argv[4]
m2 = sys.argv[5]
title = sys.argv[6]

metadata = {
    "aesthetic_score": 0.85,
    "location": "Goa",
    "faces": [{"person_id": "tulasi", "name": "Tulasi"}],
    "objects": [{"name": "beach"}],
}

ok1 = ingest_single_image_to_kg(user_id, memspace_id, mem_id, m1, "https://example.com/1.jpg", metadata)
ok2 = ingest_single_image_to_kg(user_id, memspace_id, mem_id, m2, "https://example.com/2.jpg", metadata)

uri = os.environ.get("NEO4J_URI")
user = os.environ.get("NEO4J_USERNAME") or os.environ.get("NEO4J_USER") or "neo4j"
pwd = os.environ.get("NEO4J_PASSWORD")
driver = get_driver(uri, user, pwd)

with driver.session() as s:
    res = s.run("MATCH (m:Media) WHERE m.mediaId IN [$m1, $m2] RETURN count(m) AS c", m1=m1, m2=m2).single()
    media_count = res["c"]
    p_res = s.run("MATCH (p:Person {key: 'tulasi'})-[:APPEARS_IN]->(m:Media) WHERE m.mediaId IN [$m1, $m2] RETURN count(m) AS c", m1=m1, m2=m2).single()
    appears_in_count = p_res["c"]

driver.close()
print(f"Ingested {media_count} media items into Neo4j; tulasi APPEARS_IN: {appears_in_count}")
