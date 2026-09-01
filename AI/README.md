# MemoryWeaver AI Multimodal Intelligence Engine

This directory contains the background AI processing pipeline, machine learning models, and feature extractors that enrich MemoryWeaver photos and videos with semantic metadata.

---

## Directory Structure

```
AI/
├── trigger_service.py         # Flask HTTP Webhook Service (Port 6001)
├── celery_app.py              # Celery broker configuration & task registration
├── tasks.py                   # Main task orchestrator (process_album)
├── requirements.txt           # Python dependencies
├── README.md                  # Engine documentation
│
├── core/                      # Core infrastructure & client libraries
│   ├── mongo_client.py        # Service-to-service REST client for Node.js API
│   ├── image_loader.py        # In-memory PIL / OpenCV buffer decoders
│   └── db.py                  # PyMongo and Milvus Lite clients (with fallback & locking)
│
├── extractors/                # Specialized Multimodal Vision Extractors
│   ├── agent.py               # 7-model master extractor for single images
│   ├── caption.py             # Microsoft Florence-2 dense scene captioning
│   ├── yolo.py                # Ultralytics YOLOv11 object detection
│   ├── facedemo.py            # InsightFace face detection & embeddings
│   ├── deepFace.py            # DeepFace facial expression & emotion detection
│   ├── ocr.py                 # PaddleOCR on-screen text extraction
│   ├── embed.py               # OpenCLIP ViT-B-32 vector embeddings
│   └── aesthetic.py           # LAION aesthetic predictor
│
├── pipelines/                 # Multi-Item Processing & Deduplication Pipelines
│   ├── cluster.py             # Cosine similarity clustering & photo selection
│   ├── embed_cluster.py       # OpenCLIP batch embedding & dedup grouping
│   ├── video_tasks.py         # Cloudinary smart frame extraction & URL task runner
│   └── video_pipeline.py      # Core video timestamp sampling, candidate pre-dedup & face tracking
│
├── models/                    # Model weights and persistent vector storage
│   ├── yolo11n.pt             # YOLOv11 nano model weights
│   ├── sa_0_4_vit_b_32_linear.pth # Aesthetic linear predictor weights
│   ├── florence2-base/        # Local Florence-2 model weights directory
│   ├── embeddings.npy         # Pre-computed vectors
│   └── memory.db/             # Milvus Lite vector database
│
├── standalone/                # Standalone Batch Scripts & Offline Graph Tools
│   ├── face_clustering.py     # Offline HDBSCAN face clustering
│   ├── memory_event_clustering.py # Offline timeline event clustering
│   ├── kg_ingest.py           # Neo4j Knowledge Graph builder
│   ├── metadata_pipeline.py   # Standalone CLI extractor
│   └── download_florence.py   # Florence-2 local downloader
│
├── assets/                    # Sample test media and outputs
│   └── video1.mp4
│
└── tests/                     # Automated Test Suites
    └── test_video_pipeline.py # Unit tests for video face tracking and pre-deduplication
```

---

## How to Run the AI Services

### 1. Start the HTTP Trigger Service
```bash
python trigger_service.py
# Listens on http://0.0.0.0:6001
```

### 2. Start the Celery Worker
```bash
celery -A celery_app worker --loglevel=info --pool=solo
```

---

## Triggering the Pipeline

Node automatically dispatches tasks upon memory upload to:
`POST http://127.0.0.1:6001/trigger/album`
Header: `X-Service-Key: <SERVICE_API_KEY>`
Body: `{ "memory_id": "<memory_id>" }`
