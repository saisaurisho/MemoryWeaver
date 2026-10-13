import sys
import os
from pathlib import Path
from dotenv import load_dotenv

_HERE = Path(__file__).resolve().parent
_ROOT = _HERE.parent.parent
_AI_DIR = _ROOT / "AI"
sys.path.insert(0, str(_AI_DIR))

load_dotenv(_AI_DIR / ".env")

from standalone.kg_ingest import get_driver, delete_album_from_kg

mem_id = sys.argv[1]
user_id = sys.argv[2]

ok = delete_album_from_kg(user_id, mem_id)

uri = os.environ.get("NEO4J_URI")
user = os.environ.get("NEO4J_USERNAME") or os.environ.get("NEO4J_USER") or "neo4j"
pwd = os.environ.get("NEO4J_PASSWORD")
driver = get_driver(uri, user, pwd)

with driver.session() as s:
    res = s.run("""
        MATCH (n)
        WHERE (n:Memory AND (n.memoryId = $mem_id OR n.graphKey ENDS WITH (":memory:" + $mem_id)))
           OR (n:Event AND (n.eventId = $mem_id OR n.memoryId = $mem_id OR n.event_id = $mem_id))
        RETURN count(n) AS c
    """, mem_id=mem_id).single()
    surviving_nodes = res["c"]

driver.close()
print(f"delete_album_from_kg returned {ok}; surviving nodes for {mem_id}: {surviving_nodes}")
