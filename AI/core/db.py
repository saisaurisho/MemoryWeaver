"""
Shared MongoDB / Milvus connections.

Pulled out of metadata_pipeline.py so scripts that only need to READ/WRITE
metadata (cluster.py, face_clustering.py) don't drag in YOLO/InsightFace/
DeepFace/OCR/aesthetic/CLIP just to open a database connection - which is
what was happening before, and is why cluster.py's output was dominated
by minutes of model-loading logs before it ever reached the actual
clustering step.
"""

import os
from dotenv import load_dotenv
from pymongo import MongoClient, ASCENDING

load_dotenv()

MONGO_URI = os.getenv("MONGO_URI") or os.getenv("MONGODB_URI") or "mongodb+srv://ramakrishna118g:1176Ka97@cluster0.8zcrjyr.mongodb.net/memoryweaver?appName=Cluster0"
MONGO_DB_NAME = os.getenv("MONGO_DB_NAME", "memoryweaver")
MONGO_COLLECTION_NAME = "MediaMetadata"

MILVUS_DB_PATH = "memory.db"
MILVUS_COLLECTION_NAME = "image_embeddings"
EMBEDDING_DIM = 512

_mongo_client = None

def get_mongo_db():
    global _mongo_client
    if _mongo_client is None:
        uri = os.getenv("MONGO_URI") or os.getenv("MONGODB_URI") or "mongodb+srv://ramakrishna118g:1176Ka97@cluster0.8zcrjyr.mongodb.net/memoryweaver?appName=Cluster0"
        _mongo_client = MongoClient(uri)
    db_name = os.getenv("MONGO_DB_NAME", "memoryweaver")
    return _mongo_client[db_name]

mongo_client = MongoClient(MONGO_URI)
db = mongo_client[MONGO_DB_NAME]

# Existing collection
media_collection = db[MONGO_COLLECTION_NAME]

# ── Video frame metadata collections ─────────────────────────────────────────
# These are written to DIRECTLY by the Python Celery worker — no HTTP round-trip
# through the Node server. This keeps the pipeline durable: if Node is down
# the task can still complete and be retried cleanly from RabbitMQ.
video_frames_collection    = db["videoframes"]
frame_metadata_collection  = db["framemetadatas"]

# Ensure indexes exist (idempotent — safe to call on every worker startup)
def _ensure_video_indexes():
    try:
        video_frames_collection.create_index(
            [("albumId", ASCENDING), ("videoId", ASCENDING)], unique=True, background=True
        )
        video_frames_collection.create_index([("userId", ASCENDING), ("memSpaceId", ASCENDING)], background=True)
        video_frames_collection.create_index([("processingStatus", ASCENDING)], background=True)

        frame_metadata_collection.create_index(
            [("videoFramesId", ASCENDING), ("frameNumber", ASCENDING)], background=True
        )
        frame_metadata_collection.create_index([("videoId", ASCENDING)], background=True)
        frame_metadata_collection.create_index([("albumId", ASCENDING)], background=True)
        frame_metadata_collection.create_index([("userId", ASCENDING), ("memSpaceId", ASCENDING)], background=True)
    except Exception as e:
        print(f"[db] Warning: index creation skipped ({e})")

try:
    _ensure_video_indexes()
except Exception:
    pass  # Non-fatal — indexes are advisory


_milvus_client = None

def get_legacy_milvus_client():
    global _milvus_client
    if _milvus_client is None:
        try:
            from pymilvus import MilvusClient
            _milvus_client = MilvusClient(MILVUS_DB_PATH)
            if not _milvus_client.has_collection(MILVUS_COLLECTION_NAME):
                _milvus_client.create_collection(
                    collection_name=MILVUS_COLLECTION_NAME,
                    dimension=EMBEDDING_DIM,
                    metric_type="COSINE"
                )
        except Exception as e:
            print(f"[db] Warning: MilvusClient initialization failed ({e}). Vector storage will be skipped.")
            class DummyMilvusClient:
                def has_collection(self, name): return False
                def create_collection(self, **kwargs): pass
                def upsert(self, **kwargs): pass
            _milvus_client = DummyMilvusClient()
    return _milvus_client

class _LazyMilvusProxy:
    def __getattr__(self, name):
        client = get_legacy_milvus_client()
        return getattr(client, name)

milvus_client = _LazyMilvusProxy()
