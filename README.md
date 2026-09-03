# MemoryWeaver

MemoryWeaver is a personal memory platform for collecting, organizing, connecting, and rediscovering life moments across photos, videos, people, places, sources, documents, and stories.

The product is built on a foundational premise:

> **Memories should feel connected, not scattered.**

Every interface adheres strictly to the **No Fake Data Rule**: empty database states are presented honestly, and user data, statistics, search results, stories, or AI citations are never fabricated.

---

## Status Legend

Throughout this documentation, system capabilities are classified with explicit statuses:

| Status Tag | Definition |
|---|---|
| `[IMPLEMENTED + CONNECTED]` | Fully implemented and wired into the active application runtime. |
| `[IMPLEMENTED BUT STANDALONE]` | Functional code exists in the repository, but runs as an offline/manual script or is not wired into the live application flow. |
| `[IN PROGRESS]` | Partially implemented, operating with client heuristics/simulation, or actively undergoing integration. |
| `[PLANNED / FUTURE]` | Architectural intent or roadmap item not yet implemented. |
| `[EXTERNAL DEPENDENCY]` | Dependent on a third-party cloud service or external API configuration. |
| `[BLOCKED / NOT CONFIGURED]` | Implementation exists in the codebase but cannot execute because required environment variables or services are absent. |

---

## 1. Project Overview

MemoryWeaver brings together personal media (photos, videos), interpersonal relationships (people), physical journeys (places), and written records (documents) into unified, private memory workspaces termed **MemSpaces**.

### Core Product Experiences
- **Dashboard**: Primary memory creation CTA, story spotlight, secondary overview statistics, and recent memories.
- **Memories**: Grid and list views of preserved moments with real media previews, custom cover selection, favorites, and tag/source filtering.
- **Timeline**: Chronological exploration of moments across dates and life chapters.
- **People**: Person-centric discovery, relationship states, and face-associated memories.
- **Places**: Geographic organization and location-linked moments.
- **MemSpaces**: Strict isolation boundaries ensuring private, compartmentalized memory contexts (e.g., Personal, Family, Work).
- **Documents & Document RAG**: Native ingestion, OCR, chunking, embedding, vector storage, and document-grounded question answering.
- **Ask MemoryWeaver**: Natural language conversational interface grounded in indexed documents with source provenance.
- **Search / Command Palette (`Ctrl + K`)**: Instant access to memories, people, places, and system actions.

---

## 2. Current Architecture

MemoryWeaver operates as a multi-tier architecture coordinating web clients, an application server, an AI worker/service cluster, and specialized datastores:

```text
┌─────────────────────────────────────────────────────────┐
│              React Frontend (Vite / SPA)                │
│    Warm Ivory + Purple/Lavender UI (DESIGN_RULES.md)   │
└────────────┬───────────────────────────────┬────────────┘
             │ HTTP / REST                   │ Document Upload / Query
             ▼                               ▼
┌─────────────────────────────────────────────────────────┐
│               Express Application Server                │
│       Authentication, MemSpace Scoping, Business Ops    │
│            llmProvider.js (OpenAI / Ollama)             │
└──────┬───────────────────┬───────────────────────┬──────┘
       │                   │ Internal Dispatch     │
       ▼                   ▼                       ▼
┌──────────────┐   ┌─────────────────────┐   ┌───────────────────────────┐
│   MongoDB    │   │  Flask AI Service   │   │     RabbitMQ Broker       │
│  (Mongoose)  │   │  /trigger/* routes  │   └─────────────┬─────────────┘
│ User, Memory,│   │  /retrieve/documents│                 │ Task Queue
│ Document, etc│   └──────────┬──────────┘                 ▼
└──────────────┘              │ Retrieval    ┌───────────────────────────┐
                              ▼              │    Celery AI Workers      │
                   ┌─────────────────────┐   │ - album_tasks (Images/Vid)│
                   │     Milvus Lite     │   │ - document_tasks (Docs)   │
                   │   (document_chunks  │   └───────────────────────────┘
                   │    vector store)    │
                   └─────────────────────┘
```

- **Frontend**: Single-page application built with React and Vite. Presents a warm ivory + purple/lavender design system with soft glass surfaces and editorial typography (see [DESIGN_RULES.md](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/DESIGN_RULES.md)).
- **Backend API**: Node.js/Express server handling JWT authentication, MemSpace access boundaries, media/document upload routing, document metadata lifecycle, and LLM provider coordination.
- **AI Trigger & Retrieval Service**: Flask microservice running on port 6001 exposing service-key-authenticated endpoints for Celery task dispatch and low-latency Milvus Lite vector retrieval.
- **AI Task Workers**: Celery background workers consuming tasks via RabbitMQ (or RPC broker) for CPU/GPU-intensive tasks: media feature extraction, frame analysis, OCR, text chunking, and embedding generation.
- **Vector Database**: Milvus Lite storing dense 384-dimensional text embeddings in the `document_chunks` collection for semantic retrieval.
- **Primary Database**: MongoDB storing persistent documents, memories, media metadata, user profiles, and MemSpace boundaries.

---

## 3. Current Technology Stack

| Layer | Technologies | Version / Notes |
|---|---|---|
| **Frontend** | React, Vite, React Router, Lucide React, Tailwind / Vanilla CSS | Node.js `20.19+` or `22.12+` |
| **Backend** | Node.js, Express, Mongoose, Multer, Cloudinary SDK, OpenAI SDK | Express 4.x, MongoDB 6.x+ |
| **AI Runtime** | Python, Flask, Celery, PyTorch, torchvision, torchaudio | Python `3.11.x` |
| **Vision & Extraction** | OpenCLIP, Florence-2 base, Ultralytics YOLO11n, InsightFace, DeepFace, PaddleOCR, PyMuPDF, PyPDF2, python-docx, openpyxl, python-pptx | GPU acceleration where available (CUDA) |
| **Embeddings & Vector Store** | sentence-transformers (`all-MiniLM-L6-v2`), pymilvus (Milvus Lite) | 384-dimensional dense vectors |
| **LLM Inference** | OpenAI API (`gpt-4o`, etc.) OR Local Ollama (`gpt-oss:20b`) | Swappable provider abstraction |
| **Message Broker** | RabbitMQ / Celery RPC | AMQP broker for task queues |
| **Media Storage** | Cloudinary (cloud) / Local multipart buffer | Configured via environment variables |

---

## 4. Current Implemented Functionality

- **Authentication & User Management** `[IMPLEMENTED + CONNECTED]`: JWT-based register, login, profile management, and password validation.
- **MemSpace Boundaries** `[IMPLEMENTED + CONNECTED]`: Complete isolation of all entities (memories, documents, people, places, search) to the active MemSpace.
- **Memory Creation & Media Upload** `[IMPLEMENTED + CONNECTED]`: Unified single-flow memory creation supporting photo/video/document uploads, drag-and-drop, real-time client previews, custom cover selection, and upload error recovery.
- **Media Previews & Covers** `[IMPLEMENTED + CONNECTED]`: Real media rendering with fallback branded placecards; custom cover persistence without placeholder images.
- **Global Search (`Ctrl + K`)** `[IMPLEMENTED + CONNECTED]`: Modal search overlay with grouped results across Memories, People, and Places.
- **Document Management** `[IMPLEMENTED + CONNECTED]`: Upload, list, detail, and filter views for documents inside the Memories UI with status tracking (`uploaded`, `processing`, `ready`, `failed`).
- **Google Drive Import** `[IMPLEMENTED + CONNECTED]`: Client-side Google Picker integration (OAuth consent) exporting Google Docs/Sheets/Slides to OpenXML/PDF and ingesting via the unified document pipeline.
- **Global Toast Feedback** `[IMPLEMENTED + CONNECTED]`: Non-blocking bottom-right notifications for all mutations (creations, edits, deletions, errors).
- **Destructive Action Protection** `[IMPLEMENTED + CONNECTED]`: Confirmation dialogs before irreversible deletions.

---

## 5. Image/Media AI Pipeline

When an album or memory with visual media is processed, `tasks.album_tasks.process_album` executes an automated pipeline `[IMPLEMENTED + CONNECTED]`:

1. **Deduplication & Best Selection**: OpenCLIP `ViT-B-32` (`laion2b_s34b_b79k`) extracts 512-dimensional image embeddings; cosine similarity clustering selects the best representative media.
2. **Aesthetic Scoring**: OpenCLIP `ViT-B-32` (`openai` backbone) feeds features into the trained LAION aesthetic linear predictor (`sa_0_4_vit_b_32_linear.pth`) to score image quality.
3. **Image Captioning**: Microsoft Florence-2 base generates descriptive English captions and dense regional visual tags.
4. **Object Detection**: Ultralytics YOLO11 nano (`yolo11n.pt`) detects 80 standard COCO object classes with bounding boxes and confidence scores.
5. **Face Detection & Embeddings**: InsightFace (`buffalo_l` pack) detects human faces and computes 512-dimensional facial recognition vectors.
6. **Emotion Analysis**: DeepFace inspects detected facial crops to classify primary emotional expressions (happy, neutral, sad, etc.) using `facial_expression_model_weights.h5`.
7. **Text Extraction (OCR)**: PaddleOCR 3.7.0 (`PP-OCRv5_server_det` + `en_PP-OCRv5_mobile_rec`) extracts detected text strings from photos, signs, and labels.
8. **Persistence**: Extracted multimodal metadata is saved via `POST /api/internal/imagemetadata` to MongoDB.

---

## 6. Video Processing Status

- **Connected In-Worker Video Processing** `[IMPLEMENTED + CONNECTED]`: When video files (`.mp4`, `.mov`, `.avi`, `.mkv`, `.webm`) are ingested, `tasks.album_tasks.process_album` dispatches `pipelines.video_tasks.process_video_from_url`. This downloads the video to a temporary scratch directory, samples representative frames at fixed intervals (every 45 frames / ~1.5 seconds), runs each sampled frame through the vision extractor pipeline (Florence-2 captions, YOLO11 objects, InsightFace faces, PaddleOCR text), aggregates frame metadata, and records the video analysis into MongoDB.
- **Standalone Video Pipeline CLI** `[IMPLEMENTED BUT STANDALONE]`: The offline CLI script `AI/pipelines/video_pipeline.py` (and its legacy copy in `AI/standalone/video_pipeline.py`) provides offline frame-sampling and metadata aggregation for manual local processing.
- **Video / Story Synthesis** `[IN PROGRESS]`: End-to-end AI video highlight reel rendering remains in development; UI stage progression components are present in the frontend.

---

## 7. Document Processing Pipeline

MemoryWeaver provides a native, end-to-end document ingestion and semantic indexing pipeline `[IMPLEMENTED + CONNECTED]`:

```text
Local File Upload / Google Drive Import
                 ↓
      Document Ingestion Task
       (tasks.document_tasks)
                 ↓
      Native Text Extraction
                 ↓
     Scanned Page / Image Check
                 ↓
     PaddleOCR Engine (PyMuPDF)
                 ↓
         Text Normalization
                 ↓
    Page-Aware Structured Chunks
                 ↓
   Dense Embeddings (all-MiniLM-L6-v2)
                 ↓
      Milvus Lite Vector Store
     (document_chunks collection)
                 ↓
    Fast Scoped Semantic Retrieval
                 ↓
     Document-Grounded Ask QA
                 ↓
       Configured LLM Provider
         (OpenAI or Ollama)
```

### Supported Document Formats
The document pipeline natively processes the following formats:
- **PDF** (`.pdf`): Native digital text extracted via `PyPDF2`. If a page contains no extractable text, `PyMuPDF` (`fitz`) renders the page at 2x resolution (`Matrix(2, 2)`) to an image, and PaddleOCR extracts the text, marking `origin: "ocr"`.
- **Word Documents** (`.docx`): Extracted via `python-docx`.
- **PowerPoint Presentations** (`.pptx`): Extracted via `python-pptx` with per-slide page mapping.
- **Excel Spreadsheets** (`.xlsx`): Extracted via `openpyxl` with per-sheet page representations.
- **Plain Text** (`.txt`): Raw text ingestion.
- **Comma-Separated Values** (`.csv`): Tab-delimited tabular conversion.
- **Images** (`.jpeg`, `.jpg`, `.png`, `.webp`): Extracted directly using PaddleOCR.

### Intentional Legacy Format Rejection
Legacy binary Office formats are **not** supported:
- `.doc` (`application/msword`)
- `.ppt` (`application/vnd.ms-powerpoint`)
- `.xls` (`application/vnd.ms-excel`)

The extractor explicitly rejects these formats with an informative error instructing the user to convert them to modern OpenXML (`.docx`, `.pptx`, `.xlsx`) or PDF before uploading.

### Chunking and Indexing Strategy
- **Normalization**: Collapses excessive whitespace, normalizes Unicode artifacts, and preserves paragraph breaks.
- **Page-Aware Chunks**: Structured chunks respect page boundaries with metadata (`chunkIndex`, `pageStart`, `pageEnd`, `characterCount`). Uses word-boundary snapping with a maximum chunk length of 1,800 characters and 200 characters overlap.
- **Dense Embeddings**: `all-MiniLM-L6-v2` encodes chunk texts into 384-dimensional dense vectors.
- **Idempotent Milvus Storage**: Chunks and embeddings are stored in the Milvus Lite `document_chunks` collection. Reindexing automatically deletes previous vectors for the document before inserting the new chunk set, guaranteeing no orphaned chunks remain. Zero-chunk documents purge prior vectors and set `indexedChunkCount: 0`.
- **Vector Lifecycle Deletion**: When a document or parent memory is deleted, vector embeddings in Milvus Lite are purged via `delete_document_vectors`, preventing stale ghost citations.
- **Stale Processing Recovery**: In `POST /api/documents/:id/retry`, failed documents or jobs stuck in `processing` for longer than 5 minutes can be retried. Active jobs (<5 minutes) are rejected to prevent duplicate execution. Transitions are applied atomically.
- **Cloudinary Cleanup**: Deleting document assets correctly specifies `resource_type: "raw"`, ensuring PDFs, DOCX, and spreadsheets are cleanly removed from cloud storage alongside images and videos.

---

## 8. Ask MemoryWeaver / Document RAG

### Document-Grounded QA `[IMPLEMENTED + CONNECTED]`
- **Endpoint**: `POST /api/ask`
- **Scoping**: Answers can be scoped to an entire active MemSpace or narrowed to a single document via `documentId` (or query parameter `?document=<documentId>`). Ownership of the MemSpace and document is verified in Node prior to search.
- **Pushed-Down Retrieval**: Queries retrieve top-matching document chunks via `POST /retrieve/documents` on the Flask AI service. When `documentId` is provided, the filter is pushed down directly into the Milvus vector search (`user_id == ... and mem_space_id == ... and document_id == ...`), preventing cross-document result starvation.
- **Bounded Context**: Retrieved context is bounded by configurable limits:
  - `DOCUMENT_CONTEXT_TOP_K` (default: 8 chunks)
  - `DOCUMENT_CONTEXT_MAX_CHARS` (default: 16,000 characters)
- **Source Citations**: The backend constructs explicit citation metadata from retrieval results (Document Name, Page Numbers, Chunk Index, Source Provenance). The LLM is strictly instructed never to fabricate citation labels; the application generates sources from verified retrieved chunks.
- **Zero Hallucination On Failure**: If the LLM provider is offline or unconfigured, the API returns an explicit HTTP 503 error (`"LLM provider is currently unavailable"`). It **never** fabricates answers when the provider cannot run.
- **No Context Response**: If search returns no relevant chunks, the API responds with `{ status: "no_context", answer: "I couldn't find enough information in your documents to answer that.", sources: [] }`. For document-grounded queries, the UI displays this honest no-information message and never falls back to photo/video heuristics or fake memories.

### General Memory / Photo / Video Ask `[IN PROGRESS]`
- In the current frontend (`AskMemoryWeaverPage.jsx`), questions directed at general photos, albums, or memories utilize a client-side heuristic/simulated memory retrieval layer (`simulateRAGRetrieval`).
- Photos and videos are **not** yet indexed into the Milvus vector store for unified natural language RAG. Connecting visual/media embeddings to conversational RAG is active in-progress work.

### Temporary Ask Attachment RAG `[PLANNED / FUTURE]`
- Documents attached in the Ask interface must be saved to a persistent Memory to be ingested and indexed. Unsaved ephemeral document RAG is planned for future releases.

---

## 9. LLM Provider Architecture

The backend isolates all language model interactions within a clean, swappable provider abstraction in `server/services/llmProvider.js` `[IMPLEMENTED + CONNECTED]`:

```text
               POST /api/ask
                     │
                     ▼
          server/services/llmProvider.js
                     │
        ┌────────────┴────────────┐
        ▼                         ▼
   LLM_PROVIDER=openai       LLM_PROVIDER=local
   OpenAI Chat API           Ollama HTTP API (/api/chat)
   (e.g., gpt-4o)            (e.g., gpt-oss:20b)
```

- **OpenAI Provider**: Uses official `openai` SDK with `OPENAI_API_KEY` and `OPENAI_CHAT_MODEL`.
- **Local Ollama Provider**: Calls Ollama's local HTTP endpoint `http://localhost:11434/api/chat` using native fetch with `LOCAL_LLM_MODEL`.
- **System Status Endpoint**: `GET /api/system/llm` returns `{ provider: "...", model: "..." }`. It requires authentication and never exposes API keys or secrets.

---

## 10. Local Ollama Setup

MemoryWeaver fully supports 100% offline, local LLM inference using [Ollama](https://ollama.com).

### Configuration (`server/.env` or root `.env`)
```bash
LLM_PROVIDER=local
LOCAL_LLM_BASE_URL=http://localhost:11434
LOCAL_LLM_MODEL=gpt-oss:20b
```

### Important Notes on Local Inference
1. **Ollama Manages Its Own Storage**: The MemoryWeaver application does **not** download or store Ollama weights. Models reside in Ollama's dedicated directory (e.g., `~/.ollama/models`).
2. **Model Identity**: `gpt-oss:20b` is an open-weight model served locally by Ollama. It is **not** an OpenAI cloud API call and is not GPT-4/GPT-5.
3. **Hardware Requirements**: Local inference with 20B parameter models requires adequate hardware (minimum 16GB–32GB RAM, ideally an NVIDIA GPU with 12GB+ VRAM).
4. **Pulling the Model**: Install Ollama, start the service, and pull the model manually before running:
   ```bash
   ollama pull gpt-oss:20b
   ```
   Alternatively, running `python AI/scripts/download.py` will trigger `ollama pull` for the configured model when `LLM_PROVIDER=local`.

---

## 11. Model Inventory

The authoritative model registry is defined in `AI/models/model_manifest.json`.

> **Environment Verification Note:** All locally required application models were successfully verified by the model checker in the audited development environment.

| # | Model / Dependency | Pipeline | Framework / Loader | Storage / Cache Location | Verified Status |
|---|---|---|---|---|---|
| 1 | **OpenCLIP ViT-B-32** (`laion2b_s34b_b79k`) | Image embeddings & clustering | `open_clip` | Hugging Face cache (`~/.cache/huggingface/hub/models--laion--...`) | `OK` |
| 2 | **OpenCLIP ViT-B-32** (`openai`) | Aesthetic scoring backbone | `open_clip` | Hugging Face cache (`~/.cache/huggingface/hub/models--timm--...`) | `OK` |
| 3 | **LAION Aesthetic Predictor** | Aesthetic quality scoring | PyTorch linear (`torch.load`) | `AI/models/sa_0_4_vit_b_32_linear.pth` (tracked file) | `OK` |
| 4 | **Florence-2 base** (`microsoft/Florence-2-base`) | Image captioning & tagging | Hugging Face `transformers` | Local directory: `AI/florence2-base/` | `OK` |
| 5 | **Ultralytics YOLO11 nano** (`yolo11n.pt`) | Object detection | `ultralytics.YOLO` | Local file: `AI/models/yolo11n.pt` (tracked file) | `OK` |
| 6 | **InsightFace** (`buffalo_l` pack) | Face detection & recognition | `insightface.app.FaceAnalysis` | InsightFace user cache (`~/.insightface/models/buffalo_l`) | `OK` |
| 7 | **DeepFace Emotion Model** | Facial emotion analysis | `deepface` (`facial_expression_model_weights.h5`) | DeepFace user cache (`~/.deepface/weights/`) | `OK` |
| 8 | **PaddleOCR English OCR** | Image & scanned-PDF OCR | `paddleocr` 3.7.0 (`PP-OCRv5_server_det`, `en_PP-OCRv5_mobile_rec`) | PaddleX cache (`~/.paddlex/official_models/`) | `OK` |
| 9 | **all-MiniLM-L6-v2** | Document text embeddings (384d) | `sentence-transformers` | Hugging Face cache (`~/.cache/huggingface/hub/models--sentence-transformers--...`) | `OK` |

### Provider / Cloud Dependencies (Documented Separately)
- **10. OpenAI Whisper (`whisper-1`)** `[EXTERNAL DEPENDENCY]`: Cloud-only speech-to-text API for voice prompt transcription. Requires `OPENAI_API_KEY`. No local model weights.
- **11. Local LLM (`gpt-oss:20b`)** `[LOCAL / OLLAMA]`: Managed independently by Ollama. Verified installed and responsive via Ollama CLI.

### Model Weight Storage Policy
- **Do NOT commit model weights to Git.** Large model checkpoints must never be newly added to version control.
- Existing historical checkpoints already tracked in the repository (`AI/models/yolo11n.pt`, `AI/models/sa_0_4_vit_b_32_linear.pth`, and local `AI/florence2-base/`) are preserved for reproducibility and are verified in place by the bootstrap tools.

---

## 12. Environment Variables

Create `.env` in the project root or in `server/` and `AI/`.

### Backend Configuration (`server/.env` or root `.env`)
```bash
# Server & Port
PORT=5000
NODE_ENV=development

# MongoDB
MONGODB_URI=mongodb://localhost:27017/memoryweaver

# Authentication
JWT_SECRET=your_jwt_secret_here

# Service-to-Service Secret (Shared between Node API and Flask AI)
SERVICE_API_KEY=your_shared_service_key_here

# Cloudinary (Media Assets)
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_key
CLOUDINARY_API_SECRET=your_cloudinary_secret

# AI Flask Trigger URL
PYTHON_TRIGGER_URL=http://127.0.0.1:6001

# LLM Provider Configuration: 'local' (Ollama) or 'openai'
LLM_PROVIDER=local
LOCAL_LLM_BASE_URL=http://localhost:11434
LOCAL_LLM_MODEL=gpt-oss:20b

# OpenAI (Required only when LLM_PROVIDER=openai or for Whisper voice transcription)
# OPENAI_API_KEY=sk-...
# OPENAI_CHAT_MODEL=gpt-4o

# Document Context Limits (Optional)
DOCUMENT_CONTEXT_TOP_K=8
DOCUMENT_CONTEXT_MAX_CHARS=16000

# Google Drive Picker (Optional)
# VITE_GOOGLE_CLIENT_ID=your_google_client_id.apps.googleusercontent.com
```

### AI Configuration (`AI/.env`)
```bash
API_BASE_URL=http://localhost:5000/api
SERVICE_API_KEY=your_shared_service_key_here
CELERY_BROKER_URL=amqp://guest:guest@localhost:5672//
MONGODB_URI=mongodb://localhost:27017/memoryweaver
MILVUS_DB_PATH=vector_store/milvus_demo.db
```

---

## 13. Running the Project

### Prerequisites
- Node.js `20.19+` (or `22.12+`)
- Python `3.11.x`
- MongoDB running locally or reachable via network
- RabbitMQ running locally (e.g. via Docker or Windows service)
- Ollama running locally (if using `LLM_PROVIDER=local`)

### 1. Start the React Frontend
From repository root:
```bash
npm install
npm run dev
```
Accessible at `http://localhost:5173`.

### 2. Start the Express Backend
From `server/` directory:
```bash
cd server
npm install
npm run dev
```
Listening on `http://localhost:5000`.

### 3. Start the AI Flask Trigger & Retrieval Service
From repository root:
```bash
AI\.venv\Scripts\python.exe -m AI.services.trigger_service
```
*(or `cd AI && .venv\Scripts\python.exe -m services.trigger_service`)*
Listening on `http://127.0.0.1:6001`.

### 4. Start the Celery AI Worker
In a separate terminal, from the `AI/` directory:
```bash
cd AI
.venv\Scripts\celery.exe -A celery_app worker --loglevel=info --pool=solo
```

---

## 14. Model Verification

MemoryWeaver provides a zero-download verification script that inspects actual runtime frameworks, caches, and checkpoints without making network downloads or paid API calls:

```bash
AI\.venv\Scripts\python.exe AI\scripts\download.py --check
```

### What `--check` Does
- **OpenCLIP**: Verifies local Hugging Face snapshot cache and instantiates the model without downloading.
- **all-MiniLM-L6-v2**: Verifies Hugging Face cache and validates that the embedding dimension is exactly 384.
- **DeepFace**: Inspects `facial_expression_model_weights.h5` in `~/.deepface/weights/`.
- **PaddleOCR**: Verifies that `PP-OCRv5_server_det` and `en_PP-OCRv5_mobile_rec` exist in the PaddleX cache.
- **Florence-2 & YOLO**: Verifies local directory `AI/florence2-base` and local checkpoint `AI/models/yolo11n.pt`.
- **Ollama**: Queries `ollama list` to verify the configured model (`gpt-oss:20b`) is installed and the daemon is active.
- **Whisper**: Reports status as `CLOUD` (external API dependency; zero local weights needed).

To download any missing manifest dependencies:
```bash
AI\.venv\Scripts\python.exe AI\scripts\download.py
```

---

## 15. Testing / Verification Commands

### Frontend Validation
```bash
# Lint checks
npm run lint

# Production build test
npm run build
```

### Backend Document Backfill
To backfill legacy document media items into first-class `Document` MongoDB records:
```bash
cd server
npm run backfill:documents
```

### Model Check
```bash
AI\.venv\Scripts\python.exe AI\scripts\download.py --check
```

---

## 16. Current Limitations

1. **General Memory Vector RAG**: Visual memories, photos, and video metadata are not yet embedded into Milvus Lite. General memory Ask queries currently use client-side heuristic simulation.
2. **Ephemeral Document RAG**: Documents attached in the Ask dialog must be saved to a persistent Memory before they can be processed and searched.
3. **Legacy Office Formats**: `.doc`, `.ppt`, and `.xls` files are rejected and must be converted to modern formats.
4. **Milvus Lite Single-Process Concurrency**: Milvus Lite runs embedded within the Flask service; concurrent multi-process writes must be coordinated through the Flask service.
5. **Local LLM Hardware Demand**: Local inference with `gpt-oss:20b` requires substantial CPU/RAM/VRAM and will be slow on machines without dedicated GPU acceleration.

---

## 17. Known Standalone / Future Modules

The repository contains valuable data science and pipeline modules that are functional but currently run as standalone tools or are targeted for future integration:

| Module | Location | Status | Description |
|---|---|---|---|
| **Face Clustering** | `AI/standalone/face_clustering.py` | `[IMPLEMENTED BUT STANDALONE]` | DBSCAN clustering of 512d face vectors across memories for person discovery. |
| **Memory Event Clustering** | `AI/standalone/memory_event_clustering.py` | `[IMPLEMENTED BUT STANDALONE]` | Temporal and spatial event clustering of memories. |
| **Knowledge Graph Ingestion** | `AI/standalone/kg_ingest.py` | `[IMPLEMENTED BUT STANDALONE]` | Neo4j / graph ingestion of people, places, and memory relationships. |
| **Offline Video Pipeline CLI** | `AI/pipelines/video_pipeline.py` | `[IMPLEMENTED BUT STANDALONE]` | Command-line frame sampling and vision extraction utility. |
| **Graph-RAG** | Roadmap | `[PLANNED / FUTURE]` | Graph-grounded relationship retrieval for complex cross-memory reasoning. |

---

## 18. Documentation Structure

Below is the authoritative directory map of project documentation:

| Document | Path | Purpose & Scope |
|---|---|---|
| **Project README** | [README.md](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/README.md) | **Primary authoritative onboarding & technical reference** for the entire project. |
| **AI Subsystem README** | [AI/README.md](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/AI/README.md) | Authoritative AI runtime guide, Celery tasks, model checker, and service endpoints. |
| **Design Rules** | [Documents/DESIGN_RULES.md](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/DESIGN_RULES.md) | **Canonical UI/design source of truth** (warm ivory + purple/lavender design system). |
| **UI/UX Implementation** | [Documents/README_UI_UX.md](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/README_UI_UX.md) | Frontend component design guidelines, hierarchy, and interaction feedback patterns. |
| **Architecture Guide** | [Documents/ARCHITECTURE.md](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/ARCHITECTURE.md) | Architectural boundaries, data flow, responsibilities, and pipeline integration. |
| **Feature Inventory** | [Documents/FEATURES.md](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/FEATURES.md) | Complete capability status registry across all product features. |
| **API Reference** | [Documents/API_REFERENCE.md](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/API_REFERENCE.md) | Authoritative REST API endpoints, request schemas, response shapes, and auth rules. |
| **Data Model** | [Documents/DATA_MODEL.md](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/DATA_MODEL.md) | Conceptual and schema definitions for Mongoose entities (`User`, `Memory`, `Document`, etc.). |
| **Future Roadmap** | [Documents/RoadMap_Future.md](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/RoadMap_Future.md) | Historical and future feature roadmap with status annotations. |
| **Development Rules** | [Documents/DEVELOPMENT_RULES.md](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/DEVELOPMENT_RULES.md) | Engineering conventions, code reuse rules, and safe modification procedures. |
| **Testing Rules** | [.agents/rules/memoryweaver-testing.md](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/.agents/rules/memoryweaver-testing.md) | Browser and manual test account isolation rules. |
