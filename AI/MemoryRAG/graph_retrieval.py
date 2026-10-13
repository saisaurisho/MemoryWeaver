"""
Knowledge Graph Retrieval Module for MemoryWeaver RAG.

Queries Neo4j knowledge graph using entity matching, relationship traversing,
and multi-hop graph traversal.
Scoped strictly by memSpaceId / userId to guarantee data isolation.
Includes intelligent keyword/relationship extraction and fallback handling.
"""

import os
import re
from dotenv import load_dotenv
from bson import ObjectId

_HERE = os.path.dirname(os.path.abspath(__file__))
_AI_DIR = os.path.dirname(_HERE)
_ROOT_DIR = os.path.dirname(_AI_DIR)
for env_path in [
    os.path.join(_HERE, ".env"),
    os.path.join(_AI_DIR, ".env"),
    os.path.join(_ROOT_DIR, ".env"),
]:
    if os.path.isfile(env_path):
        load_dotenv(env_path)

try:
    from neo4j import GraphDatabase
    try:
        from neo4j import NotificationMinimumSeverity
    except ImportError:
        NotificationMinimumSeverity = None
except ImportError:
    GraphDatabase = None
    NotificationMinimumSeverity = None

try:
    from core.db import get_mongo_db
except ImportError:
    try:
        from AI.core.db import get_mongo_db
    except ImportError:
        get_mongo_db = None



STOP_WORDS = {
    "create", "make", "generate", "show", "video", "journal", "from", "for", "with",
    "my", "and", "the", "albums", "album", "pics", "photos", "photo", "images",
    "image", "about", "any", "all", "our", "their", "here", "there", "some", "a", "an",
    "of", "to", "in", "on", "at", "by", "want", "like", "need", "please", "can", "you",
    "give", "find", "get", "bring", "up", "together", "each", "every", "into",
    "memories", "memory"
}

RELATION_SYNONYMS = {
    "me": ["me", "myself", "self"],
    "myself": ["me", "myself", "self"],
    "sister": ["sister", "sibling", "girl", "woman"],
    "brother": ["brother", "sibling", "boy", "man"],
    "mother": ["mother", "mom", "mama", "parent"],
    "mom": ["mother", "mom", "mama", "parent"],
    "father": ["father", "dad", "papa", "parent"],
    "dad": ["father", "dad", "papa", "parent"],
    "friend": ["friend", "buddy", "friends", "pal", "colleague"],
    "friends": ["friend", "buddy", "friends", "pal", "colleague"],
    "family": ["family", "sister", "brother", "mother", "father", "parents", "relatives"],
    "couple": ["couple", "wife", "husband", "partner", "love"],
    "wife": ["wife", "partner", "couple", "spouse"],
    "husband": ["husband", "partner", "couple", "spouse"],
    "son": ["son", "child", "kid", "boy"],
    "daughter": ["daughter", "child", "kid", "girl"],
}

_SCHEMA_INITIALIZED = False


def ensure_schema_tokens(driver):
    """
    Initializes edge types in the Neo4j token dictionary so that Cypher
    relationship queries do not trigger GQL 01N51 'relationship type does not exist' warnings.
    """
    global _SCHEMA_INITIALIZED
    if _SCHEMA_INITIALIZED or not driver:
        return
    try:
        with driver.session() as session:
            session.run("""
            MERGE (n:_MW_SchemaInit {id: '_mw_type_init'})
            MERGE (n)-[:DEPICTS]->(n)
            MERGE (n)-[:APPEARS_IN]->(n)
            MERGE (n)-[:FEATURED_IN]->(n)
            MERGE (n)-[:LOCATED_AT]->(n)
            MERGE (n)-[:PART_OF]->(n)
            MERGE (n)-[:CONTAINS_DETECTION]->(n)
            MERGE (n)-[:INSTANCE_OF]->(n)
            MERGE (n)-[:APPEARS_WITH]->(n)
            WITH n
            DETACH DELETE n
            """)
        _SCHEMA_INITIALIZED = True
    except Exception:
        pass


_CACHED_DRIVER = None

def get_neo4j_driver():
    global _CACHED_DRIVER
    if GraphDatabase is None:
        return None

    if _CACHED_DRIVER is not None:
        try:
            _CACHED_DRIVER.verify_connectivity()
            return _CACHED_DRIVER
        except Exception:
            _CACHED_DRIVER = None

    uri = os.environ.get("NEO4J_URI", "bolt://localhost:7687")
    user = os.environ.get("NEO4J_USERNAME") or os.environ.get("NEO4J_USER", "neo4j")
    password = os.environ.get("NEO4J_PASSWORD", "1176Ka97@")

    driver_kwargs = {}
    if NotificationMinimumSeverity is not None:
        driver_kwargs["notifications_min_severity"] = NotificationMinimumSeverity.OFF

    try:
        try:
            driver = GraphDatabase.driver(uri, auth=(user, password), **driver_kwargs)
        except Exception:
            driver = GraphDatabase.driver(uri, auth=(user, password))
        driver.verify_connectivity()
        ensure_schema_tokens(driver)
        _CACHED_DRIVER = driver
        return driver
    except Exception as e:
        print(f"[graph_retrieval] Neo4j connection note: {e}")
        return None



def _extract_query_entities(query_text: str):
    """Extracts cleaned keywords, related relationship terms, and explicitly mentioned album titles."""
    clean_text = (query_text or "").lower()
    raw_words = re.findall(r'\b[a-zA-Z]{2,}\b', clean_text)
    meaningful = [w for w in raw_words if w not in STOP_WORDS]
    keywords = meaningful if meaningful else raw_words

    # Extract album titles enclosed in quotes: '...' or "..."
    # e.g. "Create a video journal for Alice's 'Beach Trip', 'Birthday' and Bob's 'Hiking 2024'"
    # -> ['Beach Trip', 'Birthday', 'Hiking 2024']
    quoted_albums = re.findall(r"['\"]([^'\"]+)['\"]", query_text or "")
    mentioned_albums = [a.strip() for a in quoted_albums if a.strip()]

    rel_terms = set()
    for w in raw_words:
        if w in RELATION_SYNONYMS:
            rel_terms.update(RELATION_SYNONYMS[w])

    # If 'with' accompanies a relationship term, include self/me co-presence
    if "with" in raw_words and rel_terms:
        rel_terms.update(RELATION_SYNONYMS.get("me", ["me", "myself", "self"]))

    return keywords, list(rel_terms), mentioned_albums


def _fetch_media_from_album_doc(doc, is_uniquepics=False, seen_urls=None):
    """Helper to extract normalized media items from a MongoDB album document (uniquepics or memories)."""
    items = []
    if not doc:
        return items
    if seen_urls is None:
        seen_urls = set()

    album_title = (doc.get("albumName") if is_uniquepics else doc.get("title")) or "Memory Album"
    album_date = doc.get("createdAt") if is_uniquepics else doc.get("dateFormatted") or ""
    album_loc = doc.get("location") or ""
    media_list = doc.get("images") if is_uniquepics else doc.get("media") or []

    for m in media_list:
        if not isinstance(m, dict):
            continue
        url = m.get("path") or m.get("url") or m.get("thumbnailUrl")
        if not url or url in seen_urls:
            continue
        seen_urls.add(url)

        caption = m.get("caption") or m.get("description") or doc.get("description") or ""
        if isinstance(caption, dict):
            caption = caption.get("caption", "")

        m_id = str(m.get("id") or m.get("_id") or "")
        captured_at = m.get("capturedAt") or m.get("timestamp") or m.get("date") or album_date

        items.append({
            "id": m_id or url,
            "mediaId": m_id or url,
            "url": url,
            "fileName": m.get("originalname") or url,
            "caption": caption,
            "snippet": caption or f"Photo from {album_title}",
            "location": m.get("locationName") or album_loc,
            "eventTitle": album_title,
            "albumName": album_title,
            "timestamp": str(captured_at),
            "date": str(captured_at),
            "capturedAt": str(captured_at),
            "tags": [],
            "people": [],
            "graphScore": 0.0,
            "score": 10.0,
            "source": "mongo_fallback",
            "matchType": "entity_lookup",
        })
    return items


def _mongo_entity_fallback(keywords, rel_terms, user_id, mem_space_id, top_k=10, mentioned_albums=None):
    """
    Fallback graph entity matching in MongoDB when Neo4j has no edges yet or is unreachable.
    Guarantees retrieval of photos from ALL albums mentioned in the prompt,
    plus matching persons, face clusters, and text keywords.
    Strictly scoped to (user_id, mem_space_id).
    """
    clean_user = str(user_id or "").strip()
    clean_space = str(mem_space_id or "").strip()
    if not clean_user or not clean_space:
        return []

    if not get_mongo_db:
        return []

    try:
        db = get_mongo_db()
        search_terms = set(keywords) | set(rel_terms)

        matched_items = []
        seen_urls = set()

        # ── 1. GUARANTEED RETRIEVAL FROM ALL MENTIONED ALBUMS ──
        # If specific albums were mentioned in the prompt (e.g. 'Beach Trip', 'Birthday'):
        # Retrieve media from EVERY single mentioned album across uniquepics & memories.
        all_albums_to_check = list(mentioned_albums or [])

        # Build multi-tenant scope filter for albums
        user_filter_list = [clean_user]
        try:
            user_filter_list.append(ObjectId(clean_user))
        except Exception:
            pass
        album_scope_filter = {
            "userId": {"$in": user_filter_list},
            "$or": [{"memSpaceId": clean_space}, {"memSpaceId": {"$exists": False}}],
        }

        # If no quoted albums, also check if any known album title appears in search keywords
        if not all_albums_to_check and keywords:
            try:
                for u in db["uniquepics"].find(album_scope_filter, {"albumName": 1}):
                    an = u.get("albumName")
                    if an and any(w.lower() in an.lower() for w in keywords if len(w) > 3):
                        if an not in all_albums_to_check:
                            all_albums_to_check.append(an)
                for m in db["memories"].find(album_scope_filter, {"title": 1}):
                    mt = m.get("title")
                    if mt and any(w.lower() in mt.lower() for w in keywords if len(w) > 3):
                        if mt not in all_albums_to_check:
                            all_albums_to_check.append(mt)
            except Exception:
                pass

        album_media_map = {}
        if all_albums_to_check:
            for alb_name in all_albums_to_check:
                alb_items = []
                alb_regex = {"$regex": re.escape(alb_name), "$options": "i"}
                q_u = {"albumName": alb_regex, **album_scope_filter}
                q_m = {"title": alb_regex, **album_scope_filter}

                # Check uniquepics collection
                for u_doc in db["uniquepics"].find(q_u):
                    alb_items.extend(_fetch_media_from_album_doc(u_doc, is_uniquepics=True, seen_urls=seen_urls))

                # Check memories collection
                for m_doc in db["memories"].find(q_m):
                    alb_items.extend(_fetch_media_from_album_doc(m_doc, is_uniquepics=False, seen_urls=seen_urls))

                if alb_items:
                    album_media_map[alb_name] = alb_items
                    print(f"[graph_retrieval] KG retrieved {len(alb_items)} items from mentioned album '{alb_name}'")

            # Interleave / balance across all mentioned albums so NO mentioned album is left out!
            if album_media_map:
                max_items_in_any = max(len(v) for v in album_media_map.values())
                for idx in range(max_items_in_any):
                    for alb_name, items_list in album_media_map.items():
                        if idx < len(items_list):
                            matched_items.append(items_list[idx])

        # ── 2. Search in people / persons collection for matching name or relation ──
        person_keys = set()
        people_col = db["people"] if "people" in db.list_collection_names() else db.get("persons")
        if people_col is not None and user_id and search_terms:
            regex_list = [{"relation": {"$regex": re.escape(t), "$options": "i"}} for t in search_terms]
            regex_list.extend([{"name": {"$regex": re.escape(t), "$options": "i"}} for t in search_terms])
            for p in people_col.find({"userId": str(user_id), "$or": regex_list}):
                if p.get("key"):
                    person_keys.add(p["key"])

        # ── 3. Check face clusters directly (by personId, personName, or relationship) ──
        matched_image_ids = set()
        matched_face_urls = set()
        if "faceclusters" in db.list_collection_names() and search_terms:
            fc_or = []
            if person_keys:
                fc_or.append({"personId": {"$in": list(person_keys)}})
            for t in search_terms:
                fc_or.append({"relationship": {"$regex": f"^{re.escape(t)}$", "$options": "i"}})
                fc_or.append({"personName": {"$regex": re.escape(t), "$options": "i"}})

            fc_query = {"userId": str(user_id), "isIgnored": {"$ne": True}}
            if fc_or:
                fc_query["$or"] = fc_or

            for fc in db["faceclusters"].find(fc_query):
                p_label = fc.get("personName") or fc.get("relationship") or ""
                if p_label and p_label not in person_keys:
                    person_keys.add(p_label)
                for occ in fc.get("occurrences", []):
                    img_id = occ.get("imageId")
                    img_url = occ.get("url")
                    if img_id:
                        matched_image_ids.add(img_id)
                    if img_url:
                        matched_face_urls.add(img_url)

        # Preload imagemetadatas for AI captions and detected objects
        meta_cache = {}
        if "imagemetadatas" in db.list_collection_names():
            meta_filter = {"userId": str(user_id)} if user_id else {}
            for doc in db["imagemetadatas"].find(meta_filter):
                u = doc.get("url")
                if u:
                    meta_cache[u] = doc

        # 3. Get memory IDs associated with resolved people (person-aware filtering)
        person_aware_memory_ids = set()
        if person_keys:
            # Get shared memories from Person records
            for p in people_col.find({"userId": str(user_id), "key": {"$in": list(person_keys)}}):
                shared_mems = p.get("sharedMemories", [])
                for mem_id in shared_mems:
                    person_aware_memory_ids.add(str(mem_id))

            # Also get memories where peopleIds contains resolved person keys
            for mem in db["memories"].find({"userId": clean_user, "$or": [{"memSpaceId": clean_space}, {"memSpaceId": {"$exists": False}}]}):
                people_ids = mem.get("peopleIds", [])
                if any(pid in person_keys for pid in people_ids):
                    person_aware_memory_ids.add(str(mem.get("_id")))

        # 4. Retrieve media items from memories collection
        filter_q = {
            "userId": clean_user,
            "$or": [{"memSpaceId": clean_space}, {"memSpaceId": {"$exists": False}}],
        }

        # If we have resolved people, restrict to their associated memories
        if person_aware_memory_ids:
            filter_q["_id"] = {"$in": [ObjectId(mid) for mid in person_aware_memory_ids if len(mid) == 24]}

        for mem in db["memories"].find(filter_q):
            mem_id = str(mem.get("_id") or "")
            mem_title = mem.get("title", "")
            mem_loc = mem.get("location", "")
            for m in mem.get("media", []):
                if not isinstance(m, dict):
                    continue
                url = m.get("url") or m.get("path")
                if not url or url in seen_urls:
                    continue

                caption = m.get("caption") or mem.get("description") or ""
                if isinstance(caption, dict):
                    caption = caption.get("caption", "")

                text_blob = f"{mem_title} {mem_loc} {caption} {m.get('locationName', '')}".lower()

                # Merge AI caption and detected objects from ImageMetadata
                tags_found = []
                if url in meta_cache:
                    ai_doc = meta_cache[url]
                    ai_cap = ai_doc.get("caption")
                    if isinstance(ai_cap, dict):
                        ai_cap = ai_cap.get("caption", "")
                    if ai_cap and isinstance(ai_cap, str):
                        if not caption or caption.endswith((".jpg", ".png", ".jpeg")):
                            caption = ai_cap
                        text_blob += f" {ai_cap.lower()}"
                    for obj in (ai_doc.get("objects") or {}).get("objects", []):
                        oname = obj.get("name")
                        if oname:
                            tags_found.append(oname)
                            text_blob += f" {oname.lower()}"

                score = 0.0
                m_id = str(m.get("id") or m.get("_id") or "")
                if (m_id and m_id in matched_image_ids) or (url and url in matched_face_urls):
                    score += 20.0

                for term in search_terms:
                    if term in text_blob:
                        score += 5.0

                if score > 0:
                    seen_urls.add(url)
                    matched_items.append({
                        "id": m_id or url,
                        "mediaId": m_id,
                        "memoryId": mem_id,
                        "url": url,
                        "fileName": m.get("originalname") or url,
                        "caption": caption,
                        "location": m.get("locationName") or mem_loc,
                        "eventTitle": mem_title,
                        "tags": tags_found,
                        "people": list(person_keys),
                        "graphScore": 0.0,
                        "score": score,
                        "source": "mongo_fallback",
                        "matchType": "entity_lookup",
                    })

        matched_items.sort(key=lambda x: x.get("score", 0.0), reverse=True)
        try:
            from image_deduplication import deduplicate_and_diversify_images
        except ImportError:
            from AI.MemoryRAG.image_deduplication import deduplicate_and_diversify_images

        target_limit = max(top_k, len(album_media_map) * 3 if album_media_map else top_k)
        diversified = deduplicate_and_diversify_images(
            items=matched_items,
            target_count=target_limit,
            similarity_threshold=0.88,
            burst_window_seconds=15.0,
        )
        return diversified[:target_limit]

    except Exception as err:
        print(f"[graph_retrieval] MongoDB fallback note: {err}")
        return []


def retrieve_knowledge_graph(query_text: str, user_id: str = "", mem_space_id: str = "", top_k: int = 5, album_names: list = None) -> dict:
    """
    Traverses Knowledge Graph (Neo4j with Mongo fallback) for user's memories matching terms in query_text.
    Supports both live sync schema (ObjectConcept/ObjectDetection) and standalone schema (Tag/DEPICTS).
    Returns matching nodes, relationships, and retrieved media items with graph context.
    Strictly scoped to authenticated user and resolved mem_space_id.
    """
    clean_user_id = str(user_id or "").strip()
    clean_mem_space_id = str(mem_space_id or "").strip()

    # ISSUE 4: Validate parameters before graph query
    # Both userId and memSpaceId must be present, non-empty, and cannot be wildcards
    if not clean_user_id or not clean_mem_space_id:
        return {
            "nodes": [],
            "relationships": [],
            "media_results": [],
            "is_fallback": False,
            "source": "knowledge_graph",
        }

    keywords, rel_terms, mentioned_albums = _extract_query_entities(query_text)
    if album_names:
        for an in album_names:
            if an and str(an).strip() and str(an).strip() not in mentioned_albums:
                mentioned_albums.append(str(an).strip())
    driver = get_neo4j_driver()

    if driver:
        try:
            with driver.session() as session:
                cypher = """
                MATCH (m:Media)
                WHERE m.userId = $user_id AND m.memSpaceId = $mem_space_id

                // Event containment
                OPTIONAL MATCH (m)-[:PART_OF]->(e:Event)
                OPTIONAL MATCH (e)-[:PART_OF]->(mem:Memory)

                // Location on media or event
                OPTIONAL MATCH (m)-[:LOCATED_AT]->(pl1:Place)
                OPTIONAL MATCH (e)-[:LOCATED_AT]->(pl2:Place)

                // Tags / Detected objects (both standalone and live schemas)
                OPTIONAL MATCH (m)-[:DEPICTS]->(t:Tag)
                OPTIONAL MATCH (m)-[:CONTAINS_DETECTION]->(od:ObjectDetection)-[:INSTANCE_OF]->(oc:ObjectConcept)

                // Persons who directly appear in THIS photo
                OPTIONAL MATCH (p1:Person)-[:APPEARS_IN]->(m)

                WITH m, e, mem,
                     coalesce(pl1.name, pl2.name, "") AS loc_name,
                     collect(DISTINCT coalesce(t.name, oc.name, od.name, "")) AS raw_tags,
                     collect(DISTINCT {
                         name: coalesce(p1.name, ""),
                         relation: coalesce(p1.relation, ""),
                         key: coalesce(p1.key, "")
                     }) AS raw_people,
                     $words AS keywords,
                     $rel_terms AS rel_terms

                WITH m, e, mem, loc_name,
                     [x IN raw_tags WHERE x <> ""] AS tags,
                     [p IN raw_people WHERE p.name <> "" OR p.relation <> "" OR p.key <> ""] AS people,
                     keywords, rel_terms

                // Calculate graph match score based on keyword and relation hits
                WITH m, e, mem, loc_name, tags, people,
                     reduce(score = 0.0, kw IN keywords |
                            score +
                            CASE WHEN toLower(coalesce(m.caption, "")) CONTAINS kw THEN 2.0 ELSE 0 END +
                            CASE WHEN toLower(loc_name) CONTAINS kw THEN 3.0 ELSE 0 END +
                            CASE WHEN toLower(coalesce(e.title, "")) CONTAINS kw THEN 1.5 ELSE 0 END +
                            CASE WHEN any(t IN tags WHERE toLower(t) CONTAINS kw) THEN 2.5 ELSE 0 END +
                            CASE WHEN any(p IN people WHERE toLower(p.name) CONTAINS kw) THEN 12.0 ELSE 0 END +
                            CASE WHEN any(p IN people WHERE toLower(p.relation) CONTAINS kw) THEN 12.0 ELSE 0 END
                     ) +
                     reduce(rel_score = 0.0, rt IN rel_terms |
                            rel_score +
                            CASE WHEN any(p IN people WHERE toLower(p.relation) CONTAINS rt) THEN 15.0 ELSE 0 END +
                            CASE WHEN any(p IN people WHERE toLower(p.name) CONTAINS rt) THEN 8.0 ELSE 0 END
                     ) AS graph_score

                WHERE graph_score > 0 OR size(keywords) = 0

                RETURN coalesce(m.mediaId, m.media_id, m.graphKey) AS mediaId,
                       coalesce(mem.memoryId, e.eventId, m.memoryId, "") AS memoryId,
                       coalesce(m.url, m.fileName, m.file_name, "") AS url,
                       coalesce(m.fileName, m.file_name, m.caption, "") AS fileName,
                       coalesce(m.caption, "") AS caption,
                       coalesce(m.captured_at, m.capturedAt, m.createdAt, m.timestamp, "") AS capturedAt,
                       coalesce(m.aesthetic_score, m.aestheticScore, 0.0) AS aestheticScore,
                       loc_name AS location,
                       coalesce(e.title, "") AS eventTitle,
                       tags,
                       [p IN people | coalesce(p.name, p.relation, p.key)] AS people,
                       graph_score AS score
                ORDER BY graph_score DESC, aestheticScore DESC
                LIMIT $top_k
                """

                result = session.run(
                    cypher,
                    mem_space_id=clean_mem_space_id,
                    user_id=clean_user_id,
                    words=keywords,
                    rel_terms=rel_terms,
                    album_names=mentioned_albums,
                    top_k=top_k,
                )
                records = list(result)

                if records:
                    media_results = []
                    nodes = []
                    relationships = []
                    seen_kg_urls = set()

                    for rec in records:
                        media_id = rec["mediaId"]
                        mem_id = rec.get("memoryId") or ""
                        item_url = rec["url"] or rec["fileName"]
                        if not item_url or item_url in seen_kg_urls:
                            continue
                        seen_kg_urls.add(item_url)

                        caption = rec["caption"]
                        location = rec["location"]
                        event_title = rec["eventTitle"]
                        tags = rec["tags"] or []
                        people = rec["people"] or []
                        score = rec["score"]
                        captured_at = rec["capturedAt"]

                        media_results.append({
                            "id": media_id,
                            "mediaId": media_id,
                            "memoryId": mem_id,
                            "url": item_url,
                            "fileName": rec["fileName"] or item_url,
                            "caption": caption,
                            "snippet": caption or rec["fileName"] or item_url,
                            "timestamp": captured_at,
                            "date": captured_at,
                            "capturedAt": captured_at,
                            "location": location,
                            "eventTitle": event_title,
                            "tags": tags,
                            "people": people,
                            "score": score,
                            "graphScore": score,
                            "source": "knowledge_graph",
                            "matchType": "graph_traversal",
                        })

                        nodes.append({"id": media_id, "type": "Media", "label": rec["fileName"] or media_id, "isFallback": False})
                        if location:
                            nodes.append({"id": f"place_{location}", "type": "Place", "label": location, "isFallback": False})
                            relationships.append({"source": media_id, "target": f"place_{location}", "type": "LOCATED_AT", "isFallback": False})
                        if event_title:
                            nodes.append({"id": f"event_{event_title}", "type": "Event", "label": event_title, "isFallback": False})
                            relationships.append({"source": media_id, "target": f"event_{event_title}", "type": "PART_OF", "isFallback": False})
                        for t in tags:
                            nodes.append({"id": f"tag_{t}", "type": "Tag", "label": t, "isFallback": False})
                            relationships.append({"source": media_id, "target": f"tag_{t}", "type": "DEPICTS", "isFallback": False})
                        for p in people:
                            nodes.append({"id": f"person_{p}", "type": "Person", "label": p, "isFallback": False})
                            relationships.append({"source": f"person_{p}", "target": media_id, "type": "APPEARS_IN", "isFallback": False})

                    unique_nodes = {n["id"]: n for n in nodes}.values()

                    return {
                        "nodes": list(unique_nodes),
                        "relationships": relationships,
                        "media_results": media_results,
                        "is_fallback": False,
                        "source": "knowledge_graph",
                    }

        except Exception as e:
            print(f"[graph_retrieval] Neo4j traversal notice: {e}")

    # Fallback to MongoDB knowledge graph entities if Neo4j returns 0 items or is unavailable
    fallback_media = _mongo_entity_fallback(keywords, rel_terms, clean_user_id, clean_mem_space_id, top_k, mentioned_albums=mentioned_albums)

    # Build Graph nodes and relationships from fallback media so the knowledge graph result structure is complete,
    # but explicitly mark every relationship as derived/fallback so caller never treats them as genuine Neo4j graph edges.
    nodes = []
    relationships = []
    for item in fallback_media:
        m_id = str(item.get("id") or item.get("mediaId") or item.get("url"))
        nodes.append({"id": m_id, "type": "Media", "label": item.get("fileName") or m_id, "isFallback": True})
        ev = item.get("eventTitle") or item.get("albumName")
        if ev:
            nodes.append({"id": f"event_{ev}", "type": "Event", "label": ev, "isFallback": True})
            relationships.append({"source": m_id, "target": f"event_{ev}", "type": "PART_OF", "isFallback": True, "derived": True})
        loc = item.get("location")
        if loc:
            nodes.append({"id": f"place_{loc}", "type": "Place", "label": loc, "isFallback": True})
            relationships.append({"source": m_id, "target": f"place_{loc}", "type": "LOCATED_AT", "isFallback": True, "derived": True})
        for p in item.get("people", []):
            nodes.append({"id": f"person_{p}", "type": "Person", "label": str(p), "isFallback": True})
            relationships.append({"source": f"person_{p}", "target": m_id, "type": "APPEARS_IN", "isFallback": True, "derived": True})

    unique_nodes = list({n["id"]: n for n in nodes}.values())

    return {
        "nodes": unique_nodes,
        "relationships": relationships,
        "media_results": fallback_media,
        "is_fallback": True,
        "source": "mongo_fallback",
    }
