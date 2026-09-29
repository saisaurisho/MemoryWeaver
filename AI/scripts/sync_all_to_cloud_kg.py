"""
Sync all MongoDB memories, media items, AI metadata, and identified people / face clusters
into Neo4j AuraDB Cloud Knowledge Graph for the user.
"""

import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
_AI_DIR = os.path.dirname(_HERE)
if _AI_DIR not in sys.path:
    sys.path.insert(0, _AI_DIR)

from dotenv import load_dotenv
load_dotenv(os.path.join(_AI_DIR, ".env"))

from core.db import get_mongo_db
from MemoryRAG.graph_retrieval import get_neo4j_driver
from standalone.kg_ingest import make_graph_key, _slugify
from bson import ObjectId


def sync_user_data_to_aura(user_id="6a7888cf198c00b714d6e6b6", mem_space_id="6a7888f5198c00b714d6e701"):
    print("==================================================")
    print("MIGRATING MONGODB DATA TO NEO4J AURADB CLOUD")
    print(f"Target User: {user_id} | MemSpace: {mem_space_id}")
    print("==================================================")

    db = get_mongo_db()
    driver = get_neo4j_driver()
    if not driver:
        print("[-] FAILED: Could not connect to Neo4j AuraDB.")
        return False

    driver.verify_connectivity()
    print("[+] Connected to AuraDB successfully.")

    # 1. Fetch people and faceclusters from MongoDB
    person_clusters = {}  # imageId / url -> list of (person_name, relation, person_key)
    person_nodes = {}     # person_key -> {name, relation, key}

    # From faceclusters
    fc_cursor = db["faceclusters"].find({"userId": user_id, "isIgnored": {"$ne": True}})
    for fc in fc_cursor:
        name = fc.get("name") or fc.get("personName") or ""
        rel = fc.get("relationship") or ""
        cluster_id = str(fc.get("_id") or fc.get("clusterId"))
        if name or rel:
            p_key = _slugify(name or rel or cluster_id)
            person_nodes[p_key] = {
                "key": p_key,
                "name": name or rel,
                "relation": rel,
            }
            for occ in fc.get("occurrences", []):
                img_id = occ.get("imageId")
                url = occ.get("url")
                if img_id:
                    person_clusters.setdefault(str(img_id), []).append(p_key)
                if url:
                    person_clusters.setdefault(url, []).append(p_key)

    # From people collection
    for p in db["people"].find({"userId": user_id}):
        name = p.get("name")
        rel = p.get("relationship") or ""
        if name:
            p_key = _slugify(name)
            if p_key not in person_nodes:
                person_nodes[p_key] = {"key": p_key, "name": name, "relation": rel}
            elif rel and not person_nodes[p_key].get("relation"):
                person_nodes[p_key]["relation"] = rel

    print(f"[+] Loaded {len(person_nodes)} unique identified people from MongoDB:")
    for k, v in person_nodes.items():
        print(f"    - {v['name']} ({v.get('relation') or 'no relation specified'}) [key: {k}]")

    # 2. Preload imagemetadatas
    meta_by_url = {}
    for im in db["imagemetadatas"].find({"userId": user_id}):
        u = im.get("url")
        if u:
            meta_by_url[u] = im

    print(f"[+] Loaded {len(meta_by_url)} AI image metadata records.")

    # 3. Fetch memories
    memories = list(db["memories"].find({"userId": user_id}))
    print(f"[+] Found {len(memories)} memory album(s) for user.")

    # 4. Ingest everything into AuraDB
    with driver.session() as session:
        # A. Ingest Person Nodes
        for p_key, p_val in person_nodes.items():
            gkey = make_graph_key(user_id, mem_space_id, "person", p_key)
            session.run("""
            MERGE (p:Person {graphKey: $gkey})
            SET p.userId = $uid, p.memSpaceId = $space, p.key = $key,
                p.name = $name, p.relation = $relation
            """, gkey=gkey, uid=user_id, space=mem_space_id, key=p_val["key"], name=p_val["name"], relation=p_val.get("relation", ""))

        total_media_ingested = 0
        total_places = 0
        total_tags = 0

        # B. Ingest Memories, Events, Media
        for mem in memories:
            mem_id = str(mem["_id"])
            mem_title = mem.get("title", "Untitled Memory")
            mem_date = mem.get("capturedAt") or mem.get("dateFormatted") or mem.get("createdAt") or ""
            mem_loc = (mem.get("location") or "").strip()

            mem_gkey = make_graph_key(user_id, mem_space_id, "memory", mem_id)
            event_gkey = make_graph_key(user_id, mem_space_id, "event", mem_id)

            # Memory + Event node
            session.run("""
            MERGE (mem:Memory {graphKey: $mem_gkey})
            SET mem.userId = $uid, mem.memSpaceId = $space, mem.memoryId = $mem_id,
                mem.title = $title

            MERGE (e:Event {graphKey: $event_gkey})
            SET e.userId = $uid, e.memSpaceId = $space, e.eventId = $mem_id,
                e.title = $title, e.dateFormatted = $date

            MERGE (e)-[:PART_OF]->(mem)
            """, mem_gkey=mem_gkey, event_gkey=event_gkey, uid=user_id, space=mem_space_id, mem_id=mem_id, title=mem_title, date=str(mem_date))

            # Location on Event
            if mem_loc and mem_loc.lower() != "unknown":
                place_key = _slugify(mem_loc)
                pl_gkey = make_graph_key(user_id, mem_space_id, "place", place_key)
                session.run("""
                MERGE (pl:Place {graphKey: $pl_gkey})
                SET pl.userId = $uid, pl.memSpaceId = $space, pl.name = $name
                WITH pl
                MATCH (e:Event {graphKey: $event_gkey})
                MERGE (e)-[:LOCATED_AT]->(pl)
                """, pl_gkey=pl_gkey, uid=user_id, space=mem_space_id, name=mem_loc, event_gkey=event_gkey)
                total_places += 1

            # Ingest media items in this memory
            for m in mem.get("media", []):
                if not isinstance(m, dict):
                    continue
                url = m.get("url") or m.get("path")
                if not url:
                    continue

                media_id = str(m.get("id") or m.get("_id") or url.split("/")[-1])
                file_name = m.get("caption") or url.split("/")[-1]
                m_gkey = make_graph_key(user_id, mem_space_id, "media", media_id)

                ai_meta = meta_by_url.get(url, {})
                caption = m.get("caption") or ""
                ai_caption = ai_meta.get("caption")
                if isinstance(ai_caption, dict):
                    ai_caption = ai_caption.get("caption", "")
                if ai_caption and (not caption or caption.endswith((".jpg", ".png", ".jpeg"))):
                    caption = ai_caption

                aesthetic_score = ai_meta.get("aesthetic", {}).get("score") if isinstance(ai_meta.get("aesthetic"), dict) else 0.8
                loc_name = m.get("locationName") or mem_loc or ""

                session.run("""
                MERGE (m:Media {graphKey: $m_gkey})
                SET m.userId = $uid, m.memSpaceId = $space, m.mediaId = $mid,
                    m.url = $url, m.fileName = $file_name, m.caption = $caption,
                    m.aestheticScore = $score
                WITH m
                MATCH (e:Event {graphKey: $event_gkey})
                MERGE (m)-[:PART_OF]->(e)
                """, m_gkey=m_gkey, uid=user_id, space=mem_space_id, mid=media_id, url=url, file_name=file_name, caption=str(caption), score=float(aesthetic_score or 0.8), event_gkey=event_gkey)
                total_media_ingested += 1

                # Location on Media
                if loc_name and loc_name.lower() != "unknown":
                    pl_gkey = make_graph_key(user_id, mem_space_id, "place", _slugify(loc_name))
                    session.run("""
                    MERGE (pl:Place {graphKey: $pl_gkey})
                    SET pl.userId = $uid, pl.memSpaceId = $space, pl.name = $name
                    WITH pl
                    MATCH (m:Media {graphKey: $m_gkey})
                    MERGE (m)-[:LOCATED_AT]->(pl)
                    """, pl_gkey=pl_gkey, uid=user_id, space=mem_space_id, name=loc_name, m_gkey=m_gkey)

                # Link People to this Media
                associated_people = set()
                if media_id in person_clusters:
                    associated_people.update(person_clusters[media_id])
                if url in person_clusters:
                    associated_people.update(person_clusters[url])

                for p_key in associated_people:
                    p_gkey = make_graph_key(user_id, mem_space_id, "person", p_key)
                    session.run("""
                    MATCH (p:Person {graphKey: $p_gkey})
                    MATCH (m:Media {graphKey: $m_gkey})
                    MATCH (e:Event {graphKey: $event_gkey})
                    MERGE (p)-[:APPEARS_IN]->(m)
                    MERGE (p)-[:FEATURED_IN]->(e)
                    """, p_gkey=p_gkey, m_gkey=m_gkey, event_gkey=event_gkey)

                # Link Detected Object / Tag nodes
                obj_data = ai_meta.get("objects")
                detected_tags = []
                if isinstance(obj_data, dict):
                    detected_tags = obj_data.get("objects", [])
                elif isinstance(obj_data, list):
                    detected_tags = obj_data

                for tag_name in detected_tags[:8]:
                    if isinstance(tag_name, str) and len(tag_name) >= 3:
                        t_gkey = make_graph_key(user_id, mem_space_id, "tag", _slugify(tag_name))
                        session.run("""
                        MERGE (t:Tag {graphKey: $t_gkey})
                        SET t.userId = $uid, t.memSpaceId = $space, t.name = $tname
                        WITH t
                        MATCH (m:Media {graphKey: $m_gkey})
                        MERGE (m)-[:DEPICTS]->(t)
                        """, t_gkey=t_gkey, uid=user_id, space=mem_space_id, tname=tag_name, m_gkey=m_gkey)
                        total_tags += 1

        # Summary check
        res = session.run("""
        MATCH (n {userId: $uid})
        RETURN labels(n)[0] AS type, count(n) AS count
        """, uid=user_id).data()

        rels = session.run("""
        MATCH (a {userId: $uid})-[r]->(b {userId: $uid})
        RETURN type(r) AS relType, count(r) AS count
        """, uid=user_id).data()

        print("\n==================================================")
        print("MIGRATION TO NEO4J AURADB COMPLETED SUCCESSFULLY!")
        print("==================================================")
        print("Node summary in AuraDB:")
        for r in res:
            print(f"  - {r['type']}: {r['count']} nodes")
        print("\nRelationship summary in AuraDB:")
        for r in rels:
            print(f"  - [:{r['relType']}]: {r['count']} relationships")
        print("==================================================")

    driver.close()
    return True


if __name__ == "__main__":
    sync_user_data_to_aura()
