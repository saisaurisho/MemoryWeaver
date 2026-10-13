# MemoryWeaver Architecture Specification

**Status**: Authoritative Technical Architecture & System Design
**Version**: 2.0 (Synchronized with Implemented Codebase)
**Primary Diagram**: [01_System_Architecture.svg](./diagrams/01_System_Architecture.svg) · [Mermaid Source](./diagrams/01_System_Architecture.md)

---

## 1. High-Level System Architecture

MemoryWeaver is an AI-powered personal memory operating system and video journal synthesizer built on a decoupled, asynchronous, privacy-first multi-tier architecture.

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
│  [ Documents ]      [ Friends / Social ]   [ System / Voice ]   [ VideoJournals]│
│                                                                                  │
│  ┌────────────────────────────────────────────────────────────────────────────┐  │
│  │                   Unified Retrieval Orchestration Layer                    │  │
│  │  - DocumentRetrievalProvider  (dense vectors via Milvus / Flask)           │  │
│  │  - MemoryStructuredProvider   (MongoDB temporal & tag filters)             │  │
│  │  - EntityRetrievalProvider    (Person entities & memory graph)             │  │
│  │  - PlaceRetrievalProvider     (Place entities & geo matches)               │  │
│  │  - ImageRetrievalProvider     (Visual concepts & OpenCLIP)                 │  │
│  │  - GraphRetrievalProvider     (Neo4j AuraDB with MongoDB fallback)         │  │
│  └─────────────────────────────────────┬──────────────────────────────────────┘  │
│                                        │                                         │
│  ┌─────────────────────────────────────┴──────────────────────────────────────┐  │
│  │  Target Resolver & Relevance Scorer (Person/Rel modes, Category Floors)   │  │
│  │  Swappable LLM Provider (OpenAI GPT-4o & Local Ollama)                    │  │
│  │  Signed Video & Media Delivery Engine (HMAC-SHA256, 24h Expiry)            │  │
│  └────────────────────────────────────────────────────────────────────────────┘  │
└───────────────┬───────────────────────────────┬────────────────────────┬─────────┘
                │                               │                        │
       Mongoose │ Models                        │ X-Service-Key Auth     │ Cloudinary SDK
                ▼                               ▼                        ▼
     ┌──────────────────────┐        ┌──────────────────────┐  ┌───────────────────┐
     │   MongoDB Database   │        │   Flask AI Service   │  │   Cloudinary      │
     │                      │        │     (Port 6001)      │  │   Asset Storage   │
     │  - Users             │        └──────────┬───────────┘  │  - Photos         │
     │  - MemSpaces         │                   │ Enqueue Task │  - Videos         │
     │  - Memories & Media  │                   ▼              │  - Raw Documents  │
     │  - Documents         │        ┌──────────────────────┐  └───────────────────┘
     │  - People & Clusters │        │  Redis Message Queue │
     │  - Events            │        │     (Port 6379)      │
     │  - Ask Conversations │        └──────────┬───────────┘
     │  - Journals          │                   │ Task Consumption
     │  - Friendships       │                   ▼
     └──────────────────────┘        ┌─────────────────────────────────────────────┐
                ▲                    │       Celery AI Workers (Multi-Queue)       │
                │                    │                                             │
                │ State Finalization │  - metadata_extraction_queue:               │
                │                    │      Florence-2, YOLO11, InsightFace, OCR   │
                │                    │  - video_journal_generation:                │
                │                    │      Selection Agent, Narration, Composer   │
                └────────────────────┤  - video_metadata_queue:                    │
                                     │      Video frame extraction & temporal clus │
                                     └──────────┬───────────────────────┬──────────┘
                                                │                       │
                                                ▼                       ▼
                                     ┌──────────────────────┐ ┌───────────────────┐
                                     │  Milvus Lite Vector  │ │   Neo4j AuraDB    │
                                     │  Store (384d Dense)  │ │   Knowledge Graph │
                                     └──────────────────────┘ └───────────────────┘
```

---

## 2. Component Boundaries & Responsibilities

### 2.1 Frontend Client Layer (`src/`)
- **Technology**: React 19, Vite, Lucide React icons, Leaflet / React-Leaflet maps.
- **State Management**:
  - `AuthContext`: Tracks JWT token, login/signup/logout, session expiry event listener (`mw:session-expired`), and user profile state.
  - `MemSpaceContext`: Enforces the active MemSpace boundary across all data-fetching hooks and components (`resolvedActiveMemSpaceId`).
  - `ToastContext`: Provides non-blocking notifications for mutation feedback and error alerts.
- **Key Page Views**:
  - `DashboardPage.jsx`: Overview cards, recent memories, quick search, and stat counters.
  - `MemoriesPage.jsx` & `MemoryDetailPage.jsx`: Memory album CRUD, media gallery, timeline grouping, and AI extraction status monitor.
  - `AskMemoryWeaverPage.jsx`: Multi-turn conversational discovery, speech-to-text, signed photo preview cards, and source picker modal for video journal creation.
  - `JournalsPage.jsx`: Video journal library with background task status polling and HTML5 signed streaming player.
  - `PeoplePage.jsx`, `PersonDetailPage.jsx`, `PlacesPage.jsx`, `TimelinePage.jsx`: Entity exploration views.
- **API Communication**: `src/services/api.js` centralizes all backend REST calls, JWT bearer header attachment, and response error normalization.

### 2.2 Express API Backend Layer (`server/`)
- **Technology**: Node.js 20+, Express 4, Mongoose 8.
- **Multi-Tenant Isolation**: Enforces tenant boundaries on every data route via `protect` middleware:
  - Users can only query documents belonging to their own `userId` or MemSpaces they have an accepted role in (`viewer`, `editor`, `admin`).
  - All Mongoose find/update operations scope by `{ userId, memSpaceId }`.
- **Unified Retrieval Orchestration (`server/services/unifiedRetrieval.js`)**: Coordinates 6 distinct providers concurrently using `Promise.allSettled`, maps canonical items, fuses evidence, and branches into target-aware or standard prioritized ranking.
- **Target Resolver (`server/services/targetResolver.js`)**: Parses natural language queries into structured `TargetContext` contracts (`PERSON` or `RELATIONSHIP` mode), mapping relationship synonyms and self references.
- **Relevance Scorer (`server/services/relevanceScorer.js`)**: Evaluates evidence features (`coPresence`, `sharedEvent`, `targetAPresence`, `relationshipStrength`, `faceProximity`, `aestheticScore`) and applies category floor tiers.
- **Signed Media Engine (`server/utils/cloudinarySecurity.js` & `videoStream.js`)**: Generates 24-hour expiring HMAC signed URLs for authenticated Cloudinary media and signs byte-range video streaming links.

### 2.3 Flask Trigger Service & Asynchronous Broker (`AI/`)
- **Flask Trigger Service (`AI/services/trigger_service.py`)**:
  - Listens on `http://127.0.0.1:6001`.
  - Protected by `X-Service-Key` header matching `SERVICE_API_KEY`.
  - Bridges Express task dispatch to Celery (`/trigger/album`, `/trigger/document`, `/trigger/video-journal`, `/trigger/task`).
  - Exposes Python retrieval endpoints (`/retrieve/rag`, `/retrieve/documents`, `/retrieve/images`).
- **Redis Message Broker**:
  - Runs on port 6379 with default URL `redis://localhost:6379/0`.
  - **RabbitMQ is NOT part of the architecture**. Redis handles all Celery queue operations.
  - Defined Queues: `metadata_extraction_queue`, `video_journal_generation`, `video_journal_queue`, `video_metadata_queue`.
- **Celery AI Workers (`AI/celery_app.py`)**:
  - `tasks.album_tasks.process_album`: Vision extraction, face detection, OCR, clustering, and graph synchronization.
  - `tasks.document_tasks.process_document`: PDF text extraction, scanned OCR fallback, semantic chunking, and Milvus indexing.
  - `tasks.video_journal_tasks.generate_video_journal`: Dual hybrid retrieval, memory selection, story narrative generation, and video compilation.

---

## 3. Storage & Infrastructure Layer

### 3.1 MongoDB Atlas (Operational Store)
MongoDB acts as the durable system of record for all primary data models:
- **`User`**: Accounts, hashed passwords (bcrypt), profile metadata.
- **`MemSpace`**: Partitioned memory workspaces with role-based contributor arrays.
- **`Memory`**: Album containers with flat `media[]` items, `timeline[]` events, status, and `requestId` idempotency keys.
- **`ImageMetadata`**: Deep AI extraction results (captions, OpenCLIP vectors, YOLO objects, faces, OCR, LAION aesthetic score).
- **`Person` & `FaceCluster`**: Identified individuals, biometric centroids, and face occurrence records.
- **`Event`**: Derived occurrence clusters with temporal bounds, media membership, and signal weights.
- **`Document`**: Uploaded PDF records with `pages[]`, `chunks[]` (recording `pageStart`/`pageEnd`), and Milvus indexing status.
- **`AskConversation` & `AskMessage`**: Persistent conversation history and assistant grounding metadata.
- **`Journal`**: Video journal records tracking status (`draft`, `generating`, `ready`, `failed`), `memoryIds`, `sourceConversationId`, and `output` metadata.
- **`Friendship`**: Bi-directional friend connections with status (`pending`, `accepted`, `rejected`).

### 3.2 Neo4j AuraDB (Knowledge Graph & GraphRAG)
Maintains an entity-relationship graph enabling multi-hop path traversal and co-presence reasoning:
- **Graph Key Scoping Scheme**: Every node and edge is keyed using the canonical format:
  `userId:memSpaceId:type:localId`
- **Node Labels**: `Memory`, `Event`, `Media`, `Person`, `Place`, `ObjectDetection`, `ObjectConcept`.
- **Relationship Types**:
  - `(Event)-[:PART_OF]->(Memory)`
  - `(Media)-[:PART_OF]->(Event)`
  - `(Person)-[:APPEARS_IN]->(Media)`
  - `(Person)-[:FEATURED_IN]->(Event)`
  - `(Event)-[:LOCATED_AT]->(Place)`
  - `(Media)-[:CONTAINS_DETECTION]->(ObjectDetection)`
  - `(ObjectDetection)-[:INSTANCE_OF]->(ObjectConcept)`
  - `(Person)-[:APPEARS_WITH]-(Person)` (derived relationship)
- **Offline Resilience & Fallback**: `GraphRetrievalProvider` monitors Neo4j availability. When the cloud AuraDB instance is paused or unreachable, retrieval transparently falls back to MongoDB structured relationships without throwing runtime errors.

### 3.3 Milvus Lite (Dense Vector Store)
- Embedded SQLite-backed vector database (`AI/memory.db`) storing 384-dimensional dense text embeddings generated by `sentence-transformers/all-MiniLM-L6-v2`.
- Used for dense semantic document chunk retrieval, filtered by scalar expressions `memSpaceId == '{id}'`.

### 3.4 Cloudinary Media Storage & Security Policy
- **Authenticated New Media**: Newly uploaded images, videos, and raw documents are stored under `type: "authenticated"` in Cloudinary. Direct public URLs return `401 Unauthorized`.
- **Signed URL Delivery**: The backend signs media URLs with private Cloudinary HMAC keys valid for 24 hours (`signMemoryRecord`, `signMediaItem`, `signDocumentRecord`).
- **Grandfathering Policy**: Historical legacy assets (95 observed during system audit) are intentionally retained under the grandfathered public delivery policy. User profile avatars remain intentionally public for profile rendering.
