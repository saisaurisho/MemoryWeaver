"""
Shared MongoDB / Milvus connections.

Pulled out of metadata_pipeline.py so scripts that only need to READ/WRITE
metadata (cluster.py, face_clustering.py) don't drag in YOLO/InsightFace/
DeepFace/OCR/aesthetic/CLIP just to open a database connection - which is
what was happening before, and is why cluster.py's output was dominated
by minutes of model-loading logs before it ever reached the actual
clustering step.

metadata_pipeline.py and video_pipeline.py still need those heavy imports
themselves, since they actually run the extractors - this file just stops
that cost from leaking into scripts that don't.
"""

from pymongo import MongoClient
from pymilvus import MilvusClient

MONGO_URI = "mongodb://localhost:27017/"
MONGO_DB_NAME = "VideoJournal"
MONGO_COLLECTION_NAME = "MediaMetadata"

MILVUS_DB_PATH = "memory.db"
MILVUS_COLLECTION_NAME = "image_embeddings"
EMBEDDING_DIM = 512

mongo_client = MongoClient(MONGO_URI)
db = mongo_client[MONGO_DB_NAME]
media_collection = db[MONGO_COLLECTION_NAME]

milvus_client = MilvusClient(MILVUS_DB_PATH)

if not milvus_client.has_collection(MILVUS_COLLECTION_NAME):
    milvus_client.create_collection(
        collection_name=MILVUS_COLLECTION_NAME,
        dimension=EMBEDDING_DIM,
        metric_type="COSINE"
    )
