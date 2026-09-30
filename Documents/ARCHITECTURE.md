# MemoryWeaver Architecture

**Status**: Authoritative System Architecture & Component Design  
**Core Technologies**: React 19, Vite, Node.js/Express, MongoDB, Python 3, Celery, Redis, Milvus Lite, Cloudinary

---

## 1. High-Level System Architecture

MemoryWeaver is designed as a modular, privacy-first personal memory operating system:

```text
                                  ┌────────────────────────────────┐
                                  │      React 19 Frontend         │
                                  │   (Vite, Pages, Contexts)      │
                                  └──────────────┬─────────────────┘
                                                 │ HTTPS / REST (JWT)
                                                 ▼
┌──────────────────────────────────────────────────────────────────────────────────┐
│                             Express Backend (Port 5000)                          │
│                                                                                  │
│  [ Auth / Users ]   [ Memories / Media ]   [ People / Faces ]   [ MemSpaces ]   │
│  [ Documents ]      [ Friends / Social ]   [ System / Voice ]   [ Search ]       │
│                                                                                  │
│  ┌────────────────────────────────────────────────────────────────────────────┐  │
│  │                   Unified Retrieval Orchestration Layer                    │  │
│  │  - DocumentRetrievalProvider  (dense vectors via AI service)               │  │
│  │  - MemoryStructuredProvider   (MongoDB temporal & tag filters)             │  │
│  │  - EntityRetrievalProvider    (Person entities & memory graph)             │  │
│  │  - PlaceRetrievalProvider     (Place entities & geo matches)               │  │
│  └─────────────────────────────────────┬──────────────────────────────────────┘  │
│                                        │                                         │
│  ┌─────────────────────────────────────┴──────────────────────────────────────┐  │
│  │               Swappable LLM Provider (OpenAI & Local Ollama)               │  │
│  └────────────────────────────────────────────────────────────────────────────┘  │
└───────────────┬───────────────────────────────┬────────────────────────┬─────────┘
                │                               │                        │
       Mongoose │ Models                        │ Service Auth           │ Cloudinary SDK
                ▼                               ▼                        ▼
     ┌──────────────────────┐        ┌──────────────────────┐  ┌───────────────────┐
     │   MongoDB Database   │        │   Flask AI Service   │  │   Cloudinary      │
     │                      │        │     (Port 6001)      │  │   Asset Storage   │
     │  - Users             │        └──────────┬───────────┘  │  - Photos         │
     │  - Memories          │                   │ Milvus SDK   │  - Videos         │
     │  - Documents         │                   ▼              │  - Raw Documents  │
     │  - People & Places   │        ┌──────────────────────┐  └───────────────────┘
     │  - FaceClusters      │        │  Milvus Lite Vector  │
     │  - Friendships       │        │  Store (384d Dense)  │
     │  - Notifications     │        └──────────────────────┘
     │  - ImageMetadata     │                   ▲
     └──────────────────────┘                   │ Embeddings / Status
                ▲                               │
                │ Celery Ingestion Results      │
     ┌──────────┴───────────────────────────────┴───────────┐
     │            Celery AI Workers + Redis Queue           │
     │                                                      │
     │  - Document Pipeline: PyMuPDF + PaddleOCR + MiniLM   │
     │  - Video Pipeline: Frame extraction + Vision models  │
     │  - Image Pipeline: Florence-2 + YOLO11n + InsightFace│
     │  - Clustering: DBSCAN face & event clustering        │
     └──────────────────────────────────────────────────────┘
```

---

## 2. Component Boundaries & Responsibilities

### Frontend Layer (`src/`)
- **Presentation**: Pure React components styled using MemoryWeaver's editorial design system.
- **State & Contexts**:
  - `AuthContext`: Manages JWT tokens, session lifecycle, and authenticated user state.
  - `MemSpaceContext`: Enforces the active MemSpace boundary across all pages.
  - `ToastContext`: Provides globally queued micro-notifications for user mutations.
- **Service Layer (`src/services/api.js`)**: Encapsulates REST communication, request signing, and error normalization.
- **Utility Layer (`src/utils/`)**: Shared functions for common operations:
  - `media.js`: Media type detection, file extension handling, date formatting
  - `documents.js`: Document-specific utilities, file size formatting
  - `avatar.js`: Avatar generation and initials extraction
  - `theme.js`: Theme management and color utilities
  - **Note**: Utilities are centralized to prevent code duplication across components

### Code Quality & Deduplication Strategy
MemoryWeaver employs a strict anti-duplication policy to maintain code quality:
- **Shared Constants**: File extension lists and configuration values are defined once
- **Utility Functions**: Common operations (date formatting, media detection) are centralized
- **Client/Server Parity**: Similar functionality across layers is explicitly managed
- **Anti-Pattern Prevention**: Development rules prohibit rebuilding existing systems

### Express Backend Layer (`server/`)
- **Routing & Controllers (`server/routes/`)**: Validates payloads, handles resource authorization, and coordinates mutations.
- **Data Access & Mongoose (`server/models/`)**: Enforces document schemas, compound indexes, and lifecycle cascades.
- **Unified Retrieval Orchestrator (`server/services/unifiedRetrieval.js`)**:
  - Distributes natural language queries across specialized providers.
  - Normalizes results into a common contract with explicit `matchType` provenance (`entity_match`, `semantic_vector`, `temporal_filter`, `text_keyword`).
  - Implements deterministic ranking and deduplication.
- **LLM Abstraction Layer (`server/services/llmProvider.js`)**:
  - Standardized interface supporting OpenAI (`gpt-4o`, `gpt-4o-mini`) and Local Ollama (`llama3`, `mistral`, `gemma`).
  - Zero-hallucination prompting with bounded context enforcement.
  - Graceful service degradation with clean `503` reporting.

### AI Engine & Celery Workers (`AI/`)
- **Task Queue (Celery + Redis)**: Runs heavy perception and embedding workloads asynchronously off the Node.js event loop.
- **Document Processing (`AI/tasks/document_tasks.py`)**:
  - Native text extraction (PyPDF2, python-docx, python-pptx, openpyxl, txt, csv).
  - Rasterization (PyMuPDF) and OCR (PaddleOCR 3.7.0) for scanned documents.
  - Page-aware normalized chunking (max 1800 chars, 200 overlap, word-boundary snapping).
  - Dense text embedding with `all-MiniLM-L6-v2` (384-dimensional).
  - Idempotent upsert into Milvus Lite `document_chunks`.
  - Atomic status updates back to Express via `/api/internal/documents/:id/status`.
- **Vision & Video Processing (`AI/tasks/video_tasks.py`, `AI/pipelines/`)**:
  - Video keyframe extraction (~1.5s intervals).
  - Florence-2 image captioning, YOLO11n object detection, InsightFace facial embeddings, DeepFace emotions, and LAION aesthetic scoring.
  - Stored in MongoDB `ImageMetadata`.
- **Face Clustering (`AI/standalone/face_clustering.py` & `server/utils/faceClusters.js`)**:
  - DBSCAN vector clustering of InsightFace facial embeddings.
  - Mapped to `FaceCluster` records for interactive identification in the People view.

---

## 3. Data Flow & Mutation Lifecycles

### Read Flow (MemSpace Scoped)
1. User selects active MemSpace in Topbar / Sidebar.
2. `MemSpaceContext` updates active `memSpaceId`.
3. Page requests data passing `?memSpaceId=<id>`.
4. Express route verifies owner or approved contributor status.
5. MongoDB filters records by `{ userId, memSpaceId }`.
6. Response updates React view state; zero items triggers designed empty states.

### Media & Memory Creation Flow
1. User submits Create Memory form or Add Document modal.
2. Upload sent via `POST /api/memories/upload` with unique `requestId` idempotency key.
3. Assets stream to Cloudinary; metadata (EXIF/GPS/MIME) is extracted.
4. Memory record is created with initial cover selection.
5. If files include documents or videos, async Celery tasks are enqueued.
6. Frontend receives created record, displays in UI, and shows success toast.

### Deletion & Vector Cleanup Lifecycle
To prevent orphan vectors and dangling assets:
1. User requests deletion of Memory or Document.
2. Express issues delete calls to Cloudinary API for image/video/raw assets.
3. Express issues `POST /delete/document` to AI service on port 6001.
4. AI service purges matching vectors from Milvus Lite `document_chunks`.
5. Express removes database records from MongoDB.
6. Success response triggers UI item removal and toast feedback.

---

## 4. Ask MemoryWeaver & Unified Retrieval Architecture

The natural language query architecture connects all knowledge modalities:

```text
User Question: "Where did we travel with Sarah last summer?"
       │
       ▼
POST /api/ask { question, memSpaceId }
       │
       ▼
UnifiedRetrievalOrchestrator
 ├── DocumentRetrievalProvider  ──► AI Service (:6001) ──► Milvus Lite (semantic vectors)
 ├── EntityRetrievalProvider    ──► Person Model       ──► Matches "Sarah", gets memory IDs
 ├── PlaceRetrievalProvider     ──► Place Model        ──► Matches locations / coordinates
 └── MemoryStructuredProvider   ──► Memory Model       ──► Temporal filter ("last summer")
       │
       ▼
Deterministic Ranking & Deduplication
Priority: entity_match (4) > semantic_vector (3) > temporal_filter (2) > text_keyword (1)
       │
       ▼
Context Formatter (buildUnifiedContext)
Generates structured context with citation IDs
       │
       ▼
Swappable LLM Provider (generateGroundedAnswer)
Enforces strict grounding; returns answer + citation metadata
```

---

## 5. Code Quality & Maintenance Architecture

### Anti-Duplication Framework
MemoryWeaver implements a comprehensive strategy to prevent technical debt:

```text
┌─────────────────────────────────────────────────────────────────┐
│                    Code Quality Gatekeepers                       │
├─────────────────────────────────────────────────────────────────┤
│ 1. DEVELOPMENT_RULES.md - Anti-pattern prevention               │
│    - No duplicate systems (toasts, modals, utilities)           │
│    - Shared constants and configuration values                   │
│    - Client/server parity management                            │
│    - Utility function centralization                            │
├─────────────────────────────────────────────────────────────────┤
│ 2. Utility Layer Organization (src/utils/)                      │
│    - Single source of truth for common operations                │
│    - Named exports for tree-shaking                              │
│    - Documented functions with usage examples                    │
├─────────────────────────────────────────────────────────────────┤
│ 3. Periodic Redundancy Analysis                                  │
│    - Duplicate constant detection                                │
│    - Similar function pattern identification                     │
│    - Unused import detection                                     │
│    - Configuration file consolidation                             │
└─────────────────────────────────────────────────────────────────┘
```

### Known Duplications & Resolution Plan
Current identified duplications with resolution priorities:

| Duplication Type | Location | Impact | Priority | Resolution |
|---|---|---|---|---|
| Extension Constants | `src/utils/media.js` & `src/utils/documents.js` | Medium | High | Consolidate to single source |
| Date Formatting | `src/pages/ProfilePage.jsx` vs `src/utils/media.js` | Low | Medium | Use utility consistently |
| Media Utilities | `src/utils/media.js` vs `server/utils/media.js` | High | Medium | Create shared package or explicit versioning |
| localStorage Keys | Multiple files | Low | Low | Centralize in utility/context |

---

## 7. Implementation Status Across Architecture

| Subsystem | Component | Status | Notes |
|---|---|---|---|
| **Frontend** | React 19 SPA | `[IMPLEMENTED + CONNECTED]` | Vite build, Contexts, Lucide icons |
| **Frontend** | Editorial Design System | `[IMPLEMENTED + CONNECTED]` | Warm ivory + purple visual language |
| **Backend** | Express API Gateway | `[IMPLEMENTED + CONNECTED]` | Port 5000, JWT auth, input validation |
| **Backend** | MemSpace Data Boundary | `[IMPLEMENTED + CONNECTED]` | Strict tenancy across all endpoints |
| **Backend** | Friendship Management | `[IMPLEMENTED + CONNECTED]` | Bilateral states, notifications, stats |
| **Backend** | Face Cluster Identification | `[IMPLEMENTED + CONNECTED]` | `/api/people/faces` routes & cluster linking |
| **Storage** | MongoDB Persistence | `[IMPLEMENTED + CONNECTED]` | Mongoose models, compound indexes |
| **Storage** | Cloudinary CDN | `[IMPLEMENTED + CONNECTED]` | Images, videos, raw documents |
| **Storage** | Milvus Lite | `[IMPLEMENTED + CONNECTED]` | Dense vectors in `document_chunks` |
| **AI Workers** | Celery Document Pipeline | `[IMPLEMENTED + CONNECTED]` | PyMuPDF, PaddleOCR, normalized chunking |
| **AI Workers** | Dense Text Embeddings | `[IMPLEMENTED + CONNECTED]` | `all-MiniLM-L6-v2` 384d vectors |
| **AI Workers** | Video Frame Extraction | `[IMPLEMENTED + CONNECTED]` | ~1.5s interval sampling + vision models |
| **AI RAG** | Unified Retrieval Orchestrator | `[IMPLEMENTED + CONNECTED]` | Multimodal retrieval across docs & memories |
| **AI RAG** | Swappable LLM Provider | `[IMPLEMENTED + CONNECTED]` | OpenAI + Local Ollama support |
| **AI Speech** | Audio Transcription (STT) | `[IMPLEMENTED + CONNECTED]` | `/api/voice/transcribe` endpoint |
| **AI Pipeline** | Automated Video Montage | `[IN PROGRESS]` | Progress tracking UI exists; rendering in progress |
| **AI Pipeline** | Live Neo4j Graph-RAG | `[PLANNED / FUTURE]` | Standalone ingest script exists; live RAG planned |
