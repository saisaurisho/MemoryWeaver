# MemoryWeaver Roadmap & Future Milestones

**Status**: Authoritative Product Roadmap & Implementation Tracking  
**Current Milestone**: Multi-Modal Knowledge Retrieval & Face Identification

---

## 1. Completed & Connected Capabilities `[IMPLEMENTED + CONNECTED]`

### AI Retrieval & Multi-Modal RAG
- **Document Text Embeddings**: `[IMPLEMENTED + CONNECTED]` (`all-MiniLM-L6-v2` 384d dense vectors).
- **Document Vector Search**: `[IMPLEMENTED + CONNECTED]` (Milvus Lite `document_chunks` collection).
- **Document-Grounded Natural Language Ask**: `[IMPLEMENTED + CONNECTED]` (`POST /api/ask` with page citations).
- **Unified Memory Retrieval**: `[IMPLEMENTED + CONNECTED]` (`UnifiedRetrievalOrchestrator` combining dense vectors, MongoDB temporal queries, person entities, and place locations).
- **Swappable LLM Provider**: `[IMPLEMENTED + CONNECTED]` (Runtime configurable OpenAI `gpt-4o` and Local Ollama with `/api/system/llm`).

### Perception & Computer Vision
- **Multi-Format Document Processing**: `[IMPLEMENTED + CONNECTED]` (PDF, DOCX, PPTX, XLSX, TXT, CSV via PyMuPDF + PaddleOCR).
- **Multimodal Image Extraction**: `[IMPLEMENTED + CONNECTED]` (Florence-2 captions, YOLO11n objects, InsightFace vectors, DeepFace emotions, LAION aesthetics).
- **Automatic Best-Cover Selection**: `[IMPLEMENTED + CONNECTED]` (OpenCLIP cosine clustering + aesthetic scoring).
- **Video Keyframe Ingestion**: `[IMPLEMENTED + CONNECTED]` (Celery async sampling of video frames every ~1.5s).
- **Face Clustering & Interactive Identification**: `[IMPLEMENTED + CONNECTED]` (DBSCAN vector clustering, `FaceCluster` schema, `/api/people/faces` gallery, person labeling).

### Core Workspace & Collaboration
- **MemSpace Partitioning**: `[IMPLEMENTED + CONNECTED]` (Strict data boundary enforcement across all entities).
- **MemSpace Merging**: `[IMPLEMENTED + CONNECTED]` (`POST /api/memspaces/merge` consolidates two spaces and re-indexes memories).
- **MemSpace Contributor Invites**: `[IMPLEMENTED + CONNECTED]` (Email invites with `viewer`, `editor`, `admin` roles).
- **Friendship Management**: `[IMPLEMENTED + CONNECTED]` (Bilateral request, accept, reject, unfriend, and stats synchronization).
- **Voice Memory Dictation**: `[IMPLEMENTED + CONNECTED]` (Microphone recording + `/api/voice/transcribe` speech-to-text).
- **Global Search & Command Palette**: `[IMPLEMENTED + CONNECTED]` (`Ctrl + K` multi-entity search).

---

## 2. In Progress `[IN PROGRESS]`

- **AI Story & Video Montage Generation**:
  - Configuration panel and storyboard UI components exist (`VideoConfigPanel.jsx`, `VideoGenerationProgress.jsx`).
  - Backend automated video rendering via FFmpeg/MoviePy remains in development.
- **Cross-MemSpace Global Search**:
  - Scoped search is fully operational; global federation across all owned MemSpaces is in progress.

---

## 3. Planned / Future Work `[PLANNED / FUTURE]`

### External Integrations & Storage
- **Google Calendar API**: Synchronize life events into memory timelines `[PLANNED / FUTURE]`.
- **Interactive Map View (Leaflet / Mapbox)**: Geographical clustering of memories on an interactive map `[PLANNED / FUTURE]`.
- **Google Photos Picker Integration**: Full OAuth album and photo picker integration `[PLANNED / FUTURE]`.
- **Google Takeout / Social Archive Import**: Automated unpacking and metadata parsing from ZIP archives `[PLANNED / FUTURE]`.
- **Two-Factor Authentication (2FA)**: TOTP / Authenticator app support `[PLANNED / FUTURE]`.
- **Origin Private File System (OPFS)**: Large browser media caching in OPFS instead of LocalStorage `[PLANNED / FUTURE]`.

### Advanced AI & Intelligence
- **Live Neo4j Graph-RAG**: Real-time cross-entity graph path traversal during query synthesis (standalone ingestion script exists) `[PLANNED / FUTURE]`.
- **Ephemeral Ask Document Ingestion**: Ingest and query temporary documents without saving them to persistent memories `[PLANNED / FUTURE]`.
- **In-Browser Document Rendering**: Visual PDF/document preview canvas inside Memory Detail `[PLANNED / FUTURE]`.
- **Automated Anniversary Highlights**: Proactive notifications for past memories matching today's date `[PLANNED / FUTURE]`.
