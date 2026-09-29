"""
Shared MongoDB / Milvus connections.

Pulled out of metadata_pipeline.py so scripts that only need to READ/WRITE
metadata (cluster.py, face_clustering.py) don't drag in YOLO/InsightFace/
DeepFace/OCR/aesthetic/CLIP just to open a database connection - which is
what was happening before, and is why cluster.py's output was dominated
by minutes of model-loading logs before it ever reached the actual
clustering step.
"""

from pymongo import MongoClient

MONGODB_URI="mongodb+srv://ramakrishna118g:1176Ka97@cluster0.8zcrjyr.mongodb.net/memoryweaver?appName=Cluster0"
MONGO_DB_NAME = "VideoJournal"
MONGO_COLLECTION_NAME = "MediaMetadata"

MILVUS_DB_PATH = "memory.db"
MILVUS_COLLECTION_NAME = "image_embeddings"
EMBEDDING_DIM = 512

mongo_client = MongoClient(MONGODB_URI)
db = mongo_client[MONGO_DB_NAME]
media_collection = db[MONGO_COLLECTION_NAME]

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
