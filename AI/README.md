# MemoryWeaver AI

The AI subsystem processes photos, videos, and persistent documents for MemoryWeaver, powering visual analysis, document extraction, vector embeddings, semantic retrieval, and grounded question answering.

---

## Runtime Structure

```text
AI/
├── trigger_service.py         # Legacy Flask trigger wrapper
├── celery_app.py              # Celery broker & worker configuration
├── tasks.py                   # Legacy compatibility entry point (process_album)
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
├── tasks/                     # Celery task package
│   ├── album_tasks.py         # Photo/video memory processing task (process_album)
│   └── document_tasks.py      # Document ingestion and indexing task (process_document)
│
├── services/                  # HTTP microservices
│   └── trigger_service.py      # Flask trigger and retrieval microservice (port 6001)
│
├── embeddings/                # Dense embedding helpers
│   └── text/
│       └── text_embeddings.py  # all-MiniLM-L6-v2 dense embeddings (384d)
├── vector_store/
│   └── milvus_store.py        # Milvus Lite document_chunks collection manager
├── retrieval/
│   └── document/
│       └── document_retrieval.py # Scoped dense vector retrieval from Milvus Lite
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
├── tests/                     # Automated Test Suites
│   └── test_video_pipeline.py # Unit tests for video face tracking and pre-deduplication
└── scripts/
    └── download.py            # Zero-download model checker & bootstrap script
```

---

## Running the AI Subsystem

From the repository root (or activate the virtual environment at `AI/.venv`):

### 1. Start the Flask Trigger & Retrieval Microservice
```bash
AI\.venv\Scripts\python.exe -m AI.services.trigger_service
```
*(or `cd AI && .venv\Scripts\python.exe -m services.trigger_service`)*
Listens on port `6001`. Exposes internal endpoints:
- `POST /trigger/album`: Triggers asynchronous image/video analysis (`process_album.delay(memory_id)`).
- `POST /trigger/document`: Triggers asynchronous document ingestion (`process_document.delay(document_id)`).
- `POST /delete/document`: Purges all vector embeddings for a specific `document_id` from Milvus Lite.
- `POST /retrieve/documents`: Performs scoped Milvus Lite vector search for question answering (supports optional pushed-down `document_id` filter).

All requests require the `X-Service-Key` header matching `SERVICE_API_KEY`.
Milvus Lite (`milvus-lite` package) provides local embedded vector storage backed by SQLite (`AI/memory.db`).

### 2. Start the Celery Worker
In a separate terminal:
```bash
cd AI
.venv\Scripts\celery.exe -A celery_app worker --loglevel=info --pool=solo
```

---

## Connected Image / Media Pipeline `[IMPLEMENTED + CONNECTED]`

When `tasks.album_tasks.process_album` executes:
1. **Deduplication / Best Selection**: OpenCLIP `ViT-B-32` (`laion2b_s34b_b79k`) calculates image embeddings to cluster visually similar photos and select representative shots.
2. **Aesthetic Scoring**: OpenCLIP `ViT-B-32` (`openai` backbone) generates features scored by the LAION aesthetic linear predictor (`sa_0_4_vit_b_32_linear.pth`).
3. **Captioning**: Microsoft Florence-2 base generates detailed image captions.
4. **Object Detection**: Ultralytics YOLO11n identifies objects across 80 COCO classes.
5. **Face Detection & Embeddings**: InsightFace (`buffalo_l`) generates 512-dimensional face vectors.
6. **Emotion Analysis**: DeepFace classifies emotions using `facial_expression_model_weights.h5`.
7. **OCR**: PaddleOCR 3.7.0 (`PP-OCRv5_server_det`, `en_PP-OCRv5_mobile_rec`) extracts visible text.
8. **Video Processing**: If video media is present, `pipelines.video_tasks.process_video_from_url` samples frames every 45 frames (~1.5s), runs vision extractors on each frame, and aggregates video-level metadata.

---

## Document Pipeline `[IMPLEMENTED + CONNECTED]`

`tasks.document_tasks.process_document` handles persistent document ingestion:
1. **Fetch & Download**: Retrieves document metadata from the Node API via `GET /api/internal/documents/:id` and downloads the file from object storage or local media store.
2. **Native Extraction**:
   - PDF (`.pdf`): Digital text parsed via `PyPDF2`.
   - Word (`.docx`): Paragraphs parsed via `python-docx`.
   - Presentations (`.pptx`): Slide text parsed via `python-pptx`.
   - Spreadsheets (`.xlsx`): Worksheets parsed via `openpyxl`.
   - Text & CSV (`.txt`, `.csv`): Tabular or plain text parsed directly.
   - Images (`.jpeg`, `.png`, `.webp`): Passed directly to OCR.
3. **Scanned PDF & OCR Fallback**: For any PDF page lacking native text, PyMuPDF (`fitz`) renders the page at 2x resolution (`Matrix(2, 2)`) to a temporary PNG. PaddleOCR extracts the text, marking `origin: "ocr"`.
4. **Legacy Office Rejection**: `.doc`, `.ppt`, and `.xls` files are rejected with an explicit error asking the user to convert them to OpenXML or PDF.
5. **Normalization**: Strips noise, normalizes line breaks and whitespace, and maps text into page representations.
6. **Page-Aware Chunking**: Bounded chunks (~500 characters, min 100, max 1000) preserve page boundaries and track `chunkIndex`, `pageStart`, and `pageEnd`.
7. **Dense Embeddings**: `all-MiniLM-L6-v2` generates 384-dimensional dense vectors for all chunks.
8. **Idempotent Milvus Lite Indexing**: Deletes any pre-existing vectors for the `document_id` before upserting the new chunk set, guaranteeing that reindexing or chunk shrinkage leaves no orphaned stale vectors. If a document yields 0 chunks, all vectors are removed and `indexedChunkCount` is recorded as 0.
9. **Status Persistence**: Calls `PUT /api/internal/documents/:id/status` to record extraction, chunking, OCR, and embedding status.
10. **Vector Lifecycle Cleanup**: When a document or parent memory is deleted, `delete_document_vectors` purges all chunk vectors from Milvus Lite.

---

## Document-Grounded Ask MemoryWeaver `[IMPLEMENTED + CONNECTED]`

- **Backend Flow**: `POST /api/ask` on the Express server receives `{ question, memSpaceId, limit, documentId }`.
- **Authorization**: Verifies `memSpaceId` and optional `documentId` belong to the authenticated user.
- **Pushed-Down Retrieval**: Calls Flask service `POST /retrieve/documents` with `{ query, user_id, mem_space_id, limit, document_id }`. The `document_id` filter is pushed directly into the Milvus Lite vector query expression, preventing result starvation from unrelated documents in the same MemSpace.
- **Context Construction**: `server/services/documentContext.js` builds a bounded context (top-k default 8, max chars default 16,000) and formats source metadata with document names, page ranges, and chunk indices.
- **Honest No-Context Response**: If no relevant document chunks are retrieved, the API returns `{ status: "no_context" }` and the UI presents an honest no-information state without substituting fake memories or photo/video suggestions.
- **LLM Grounding**: `server/services/llmProvider.js` invokes the configured provider (OpenAI or Ollama). The model is strictly instructed to answer only from context and never invent citations.
- **Provider Status**: `GET /api/system/llm` returns the active provider and model without exposing secrets.
- **Provider Failure**: If the LLM provider is offline, the API returns HTTP 503 rather than fabricating an answer.

---

## Verified Model Inventory

All locally required application models were successfully verified by the model checker in the audited development environment:

```text
MemoryWeaver Model Check
========================
  OK           OpenCLIP ViT-B-32 / laion2b_s34b_b79k - verified cache
  OK           OpenCLIP ViT-B-32 / openai - verified cache
  OK           LAION aesthetic predictor - AI/models/sa_0_4_vit_b_32_linear.pth
  OK           Florence-2 base - local: AI/florence2-base
  OK           Ultralytics YOLO11 nano - AI/models/yolo11n.pt
  OK           InsightFace buffalo_l model pack - ~/.insightface/models/buffalo_l
  OK           DeepFace emotion analysis model - ~/.deepface/weights/facial_expression_model_weights.h5
  OK           PaddleOCR English OCR defaults - ~/.paddlex/official_models (PP-OCRv5_server_det, en_PP-OCRv5_mobile_rec)
  OK           all-MiniLM-L6-v2 - verified cache (embedding dimension=384)
  CLOUD        Whisper - cloud model; credential (OPENAI_API_KEY) dependent

LLM Provider
  OK           Ollama (local) - configured model installed: gpt-oss:20b
```

### Model Check Command
Run zero-download verification from the repository root:
```bash
AI\.venv\Scripts\python.exe AI\scripts\download.py --check
```

To download any missing framework-managed models:
```bash
AI\.venv\Scripts\python.exe AI\scripts\download.py
```

---

## Standalone & Offline Modules

The following tools exist in the repository but operate independently of the active request/worker flow:

- **`AI/standalone/face_clustering.py`** `[IMPLEMENTED BUT STANDALONE]`: Offline DBSCAN clustering of 512-dimensional face vectors to discover and group identity clusters across memories.
- **`AI/standalone/memory_event_clustering.py`** `[IMPLEMENTED BUT STANDALONE]`: Spatio-temporal event clustering script for memory grouping.
- **`AI/standalone/kg_ingest.py`** `[IMPLEMENTED BUT STANDALONE]`: Neo4j graph ingestion script populating nodes and edges for people, places, and memories.
- **`AI/pipelines/video_pipeline.py`** `[IMPLEMENTED BUT STANDALONE]`: Standalone CLI utility for offline video frame extraction and analysis (note: live in-worker video analysis runs through `pipelines/video_tasks.py`).
