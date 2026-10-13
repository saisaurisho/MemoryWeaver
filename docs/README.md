# MemoryWeaver Documentation Suite

**Authoritative System Documentation & Architectural Specification**
**Version**: 2.0 (Synchronized with Current Implemented Codebase)
**System Status**: IMPLEMENTED & FULLY VERIFIED (11/11 Automated Checks Passing)
**Target Platform**: Node.js 20+, Python 3.11/3.13, React 19, MongoDB Atlas, Redis, Neo4j AuraDB, Milvus Lite, Cloudinary

---

## 1. Documentation Hierarchy & Source of Truth

This documentation suite serves as the **single source of truth** for MemoryWeaver. Every architectural description, data model schema, pipeline flow, and security policy herein has been audited against and verified by the active codebase.

```text
MemoryWeaver Documentation Suite (docs/)
├── README.md                      ← Master Hub, Project Overview & Truth Map
├── Architecture.md                ← High-Level System Architecture & Component Design
├── System_Design.md               ← Deep-Dive Component Workflows & GraphRAG Pipeline
├── Data_Model.md                  ← Mongoose Schemas & Milvus Vector Data Model
├── API_Reference.md               ← REST API Endpoints & Microservice Contracts
├── Development.md                 ← Development Guidelines, Design System & UI/UX
├── Deployment.md                  ← Environment Configuration, Startup Runbook & Ops
├── Testing.md                     ← Operational Test Commands & Test Matrix
├── Testing_Report.md              ← Comprehensive Verification, Benchmark & Test Suite
├── Troubleshooting.md             ← Known Issues, Recovery Workflows & Fallbacks
├── MemoryWeaver_SRS_Final_v2.0.*  ← Canonical Requirements Specification (DOCX & PDF)
├── MemoryWeaver_Final_Presentation_v2.0.pptx ← Technical Defense Presentation Deck
└── diagrams/                      ← 14 Formal Architecture Diagrams (SVG + Mermaid)
    ├── README.md                  ← Visual Diagrams Index
    ├── 01_System_Architecture.*
    ├── 02_User_Flow.*
    ├── 03_Memory_Ingestion.*
    ├── 04_AI_Processing_Pipeline.*
    ├── 05_Target_Aware_GraphRAG.*
    ├── 06_Unified_Retrieval.*
    ├── 07_Ask_MemoryWeaver.*
    ├── 08_Ask_to_Journal.*
    ├── 09_Video_Journal_Generation.*
    ├── 10_Data_Model.*
    ├── 11_Security_Tenant_Isolation.*
    ├── 12_Deployment_Architecture.*
    ├── 13_Journal_Lifecycle.*
    └── 14_Document_RAG.*
```

> [!IMPORTANT]
> **Priority Order for Architectural Truth:**
> 1. **Current Codebase Implementation** (`src/`, `server/`, `AI/`)
> 2. **Automated Verification Suites** (`scripts/verify_all.mjs`, unit/integration tests)
> 3. **Database Schemas & Graph Ingestors** (`server/models/`, `AI/kg/`)
> 4. **This `docs/` Suite & SRS v2.0**

---

## 2. Core Architectural Facts (Verified)

| Architectural Domain | Active Implementation | Verified Technology | Deprecated / Excluded |
|:---|:---|:---|:---|
| **Frontend Framework** | Single-Page Application (SPA) | **React 19 + Vite** (Port 5173) | SSR / Next.js |
| **Backend API** | REST API Server | **Node.js + Express** (Port 5000) | Django / FastAPI monolith |
| **Primary Database** | Document Database & ODM | **MongoDB Atlas + Mongoose** | SQL / PostgreSQL |
| **Asynchronous Broker** | In-Memory Task Queue | **Redis** (Port 6379) | **RabbitMQ is NOT used** |
| **Task Queue Workers** | Asynchronous ML Workers | **Celery** (`metadata`, `video_journal`) | Direct inline API ML inference |
| **AI Trigger Gateway** | Microservice Bridge | **Python Flask** (Port 6001) | Direct unauthenticated IPC |
| **Knowledge Graph** | Relational Graph Model | **Neo4j AuraDB** (with Mongo Fallback) | Memory-only NetworkX |
| **Vector Search** | Dense Embedding Store | **Milvus Lite** (384d all-MiniLM-L6) | FAISS / Pinecone |
| **Media Delivery** | Cloud Storage & CDN | **Cloudinary Authenticated URLs** | Public unauthenticated S3 |
| **Video Engine** | Video Synthesis Pipeline | **OpenCV / MoviePy / FFmpeg** (1080p) | Third-party generative video APIs |

---

## 3. Implemented vs. Future Capabilities Matrix

To preserve strict documentation integrity, the platform's capabilities are explicitly classified below into what is **verified as operational today** versus what is planned for **future enhancements**.

### Currently Implemented & Verified Capabilities

- [x] **Memory Management**: Full CRUD, metadata tagging, timeline event grouping, favorite/archive states, and idempotent uploads via `requestId`.
- [x] **Media Lifecycle**: State transitions (`Creating` → `Processing` → `Ready` / `Failed`), EXIF parsing, camera metadata, and thumbnail generation.
- [x] **AI Vision Extraction**: Florence-2 dense captions, YOLO11 object detections, and OpenCLIP 512d visual embeddings.
- [x] **Biometrics & Clustering**: InsightFace 512d face embeddings, DeepFace verification, and DBSCAN face clustering into named `Person` entities.
- [x] **Target-Aware Retrieval**: Natural language resolution of `PERSON` and `RELATIONSHIP` modes, relationship synonyms (sister, mom, bro), and self references ('me', 'myself').
- [x] **Evidence-Based Relevance Scoring**: Explicit feature scoring (`coPresence`, `sharedEvent`, `targetAPresence`, `targetBPresence`, `relationshipStrength`, `faceProximity`, `semanticRelevance`, `aestheticScore`) with category floor tier scaling (`DIRECT_SHARED` >= 0.70 down to `UNRELATED` 0.00).
- [x] **Deduplication & Diversity**: Temporal burst suppression (15s window per album), URL deduplication, and Maximal Marginal Relevance (MMR λ=0.65) context selection.
- [x] **GraphRAG Pipeline**: Neo4j knowledge graph integration with resilient fallback to MongoDB structured knowledge graph when Neo4j is offline or paused.
- [x] **Ask MemoryWeaver**: Multi-turn persistent conversations (`AskConversation`, `AskMessage`), contextual query inheritance, and zero internal engineering jargon in UI.
- [x] **Document RAG**: PDF text extraction (PyMuPDF), scanned OCR fallback (PaddleOCR), page-aware semantic chunking (`DocumentChunk` with `pageStart`/`pageEnd`), Milvus Lite vector indexing, and page-level citations.
- [x] **Video Journal Synthesis**: Dual hybrid retrieval (KG + vector), Memory Selection Agent, Narration Story Agent (chronological timeline reordering), Video Composer (1080p MP4 compilation), and background status polling.
- [x] **Signed Media Security**: Cloudinary authenticated delivery with server-generated 24-hour signed URLs for new media, signed byte-range video streaming, public avatars, and intentional grandfathering for historical legacy assets (95 observed during system audit).
- [x] **Multi-Tenant Security**: Strict isolation by `(userId, memSpaceId)` across MongoDB, Neo4j, and Milvus; read-only friend memory sharing with `restrictedUsers` filtering.
- [x] **Error Handling & Hardening**: Technical error sanitization (no database connection strings or stack traces leaked to clients), Multer size limits, CastError clean 404s, and client 401 session expiry handling.
- [x] **Responsive Editorial UI**: Theme-aware dark/light modes, modal dialogs, non-wrapping stat counters, and mobile-friendly layouts.

### Future Scope & Enhancements (Genuinely Not Implemented)

- [ ] **Richer Multimodal Video Embeddings**: Native end-to-end video foundation models (e.g., VideoCLIP / Video-LLaVA) over raw video tracks.
- [ ] **Voice-Note Transcription**: Automatic Speech Recognition (Whisper) for spoken memory audio notes.
- [ ] **Emotion-Aware Narrative Generation**: Deep affective modeling to dynamically modulate music selection and narration tone based on facial expression analysis.
- [ ] **Learned Personalization**: Machine-learned user feedback loops updating relationship weights based on historical journal selections.
- [ ] **Automated Original Music Generation**: Generative AI background audio synthesis replacing curated royalty-free soundtrack pools.
- [ ] **In-Place Document Replacement**: Hot-swapping existing indexed PDF files without requiring document re-upload.
- [ ] **Server-Generated PDF Thumbnail Rendering**: Automated server-side cover thumbnail generation for uploaded PDF documents.

---

## 4. Verification & System Health Status

Running the master system verification suite (`node scripts/verify_all.mjs`) exercises all 11 core subsystems across the backend, AI workers, and frontend build:

```text
============================================================
MEMORYWEAVER FULL SYSTEM VERIFICATION
============================================================
[1]  Target Resolution / Retrieval ... PASS (15/15 tests passed)
[2]  Graph Provider / GraphRAG ....... PASS (9/9 tests passed, fallback verified)
[3]  Media Lifecycle ................. PASS (All 6 lifecycle audit sections passed)
[4]  Document RAG .................... PASS (8/8 tests passed, Milvus chunking & isolation)
[5]  Friend Memory Security .......... PASS (5/5 tests passed, friend auth & restricted filter)
[6]  Ask Persistence ................. PASS (37/37 tests passed, conversations & context)
[7]  Person → Journal ................ PASS (Resolution, scoring, context selection verified)
[8]  Relationship → Journal .......... PASS (Co-presence bonus, diversity preservation verified)
[9]  Multi-Tenant Security ........... PASS (Zero cross-space leaks across 6 providers)
[10] Backend Tests ................... PASS (Backend test suite contract verified)
[11] Frontend Build .................. PASS (Vite production bundle built in 1.31s)
------------------------------------------------------------
SERVICES STATUS
------------------------------------------------------------
MongoDB Atlas            CONNECTED
Neo4j AuraDB             UNAVAILABLE (AuraDB instance paused; fallback verified)
Milvus Vector            AVAILABLE
Redis (Port 6379)        AVAILABLE / RUNNING
Express Backend API      AVAILABLE (Port 5000)
------------------------------------------------------------
TOTAL: PASS (11 Passed, 0 Failed, 0 Blocked)
============================================================
```

> [!NOTE]
> **Explicit Verification Distinction**: As required by verification standards, when the cloud Neo4j AuraDB instance is paused, GraphRAG is explicitly reported as:
> **`GraphRAG implementation verified with resilient MongoDB knowledge graph fallback`**
> rather than falsely claiming live cloud AuraDB connectivity. Both the live driver and offline resilience have passing regression tests.

---

## 5. Navigation Guide

- To explore system component boundaries and architecture, see [Architecture.md](./Architecture.md).
- For complete entity models, pipeline algorithms, and data schemas, see [System_Design.md](./System_Design.md).
- To view benchmark metrics, ablation tables, and security test output, see [Testing_Report.md](./Testing_Report.md).
- For deployment instructions, environment configurations, and startup scripts, see [Deployment.md](./Deployment.md).
- For vector SVGs and Mermaid diagrams for each workflow, see [docs/diagrams/](./diagrams/README.md).
