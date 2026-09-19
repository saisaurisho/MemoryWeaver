# MemoryWeaver Features

**Status**: Authoritative Feature Inventory & Status Matrix  
**Current Product State**: Fully functional personal memory operating system with unified multi-modal AI retrieval, face clustering, social connections, and document processing.

---

## 1. Feature Status Summary Table

| Feature Category | Capability | Status | Implementation Details |
|---|---|---|---|
| **Core Workspace** | Dashboard & Overview | `[IMPLEMENTED + CONNECTED]` | Hero CTA, recent memories, metrics |
| **Core Workspace** | Memories Grid & Detail View | `[IMPLEMENTED + CONNECTED]` | Real media previews, filters, timeline view |
| **Core Workspace** | One-Step Create Memory Flow | `[IMPLEMENTED + CONNECTED]` | Drag-and-drop, EXIF, cover picker, idempotency |
| **Core Workspace** | Global Search & `Ctrl + K` | `[IMPLEMENTED + CONNECTED]` | Multi-entity grouped results |
| **Core Workspace** | MemSpace Isolation & Tenancy | `[IMPLEMENTED + CONNECTED]` | Strict tenancy across all endpoints |
| **Core Workspace** | MemSpace Contributor Invites | `[IMPLEMENTED + CONNECTED]` | Role-based invites (`viewer`, `editor`, `admin`) |
| **Core Workspace** | MemSpace Merging | `[IMPLEMENTED + CONNECTED]` | Reassigns memories & merges spaces |
| **Social & People** | People Directory & Profiles | `[IMPLEMENTED + CONNECTED]` | Relationships, shared memories, bio |
| **Social & People** | AI Face Clustering & Identification | `[IMPLEMENTED + CONNECTED]` | DBSCAN face clusters, identify as Person |
| **Social & People** | Friendship Management | `[IMPLEMENTED + CONNECTED]` | Bilateral request/accept/reject, stats sync |
| **Social & People** | In-App Notifications | `[IMPLEMENTED + CONNECTED]` | Friend requests, processing alerts, unread state |
| **Documents & RAG** | Multi-Format Document Ingestion | `[IMPLEMENTED + CONNECTED]` | PDF, Word, Excel, PowerPoint, TXT, CSV |
| **Documents & RAG** | Scanned PDF & OCR Engine | `[IMPLEMENTED + CONNECTED]` | PyMuPDF rasterization + PaddleOCR |
| **Documents & RAG** | Page-Aware Chunking & MiniLM | `[IMPLEMENTED + CONNECTED]` | Normalized chunks, 384d dense embeddings |
| **Documents & RAG** | Milvus Lite Vector Database | `[IMPLEMENTED + CONNECTED]` | `document_chunks` collection |
| **Documents & RAG** | Unified Retrieval Orchestration | `[IMPLEMENTED + CONNECTED]` | Dense vectors + MongoDB entity/memory providers |
| **Documents & RAG** | Grounded Ask MemoryWeaver | `[IMPLEMENTED + CONNECTED]` | Verifiable citations, zero hallucination |
| **Documents & RAG** | Swappable LLM Provider | `[IMPLEMENTED + CONNECTED]` | OpenAI + Local Ollama support |
| **Media & AI** | Multimodal Image Extraction | `[IMPLEMENTED + CONNECTED]` | Florence-2, YOLO11n, InsightFace, LAION |
| **Media & AI** | Video Frame Extraction & Ingestion | `[IMPLEMENTED + CONNECTED]` | Celery task sampling ~1.5s frames |
| **Media & AI** | Best-Image Selection & Deduplication| `[IMPLEMENTED + CONNECTED]` | OpenCLIP cosine clustering + aesthetic score |
| **Media & AI** | Voice Memory Dictation & STT | `[IMPLEMENTED + CONNECTED]` | Audio recording + `/api/voice/transcribe` |
| **Media & AI** | AI Story / Video Generation | `[IN PROGRESS]` | Config panel & progress states exist |
| **Future** | Live Neo4j Graph-RAG | `[PLANNED / FUTURE]` | Standalone ingest script exists |
| **Future** | Two-Factor Authentication (2FA) | `[PLANNED / FUTURE]` | TOTP / Authenticator App support |
| **Future** | Google Calendar Event Sync | `[PLANNED / FUTURE]` | Timeline calendar synchronization |

---

## 2. Dashboard Experience

### Capabilities
- **Primary Hero Action**: Prominent **Add Memory / Create Memory** CTA button that anchors the dashboard.
- **Stories / In Progress**: Visual narrative section positioned prominently on the left when paired with statistics.
- **Overview & Statistics**: Four-card layout showing memory counts, photo counts, people tagged, and active MemSpace metrics.
- **Recent Memories**: Dynamic grid displaying high-resolution memory covers, media count badges, dates, and quick action menus.
- **Empty States**: Dedicated, branded empty state when no memories or stories are present.

---

## 3. Memories Experience & Media Management

### Capabilities
- **Presentation**: Grid and list views with responsive column layouts.
- **Filtering**: Category filtering by All, Photos, Videos, Documents, Favorites, and Archived.
- **Memory Cover System**: Automated selection of the highest aesthetic scoring image, with user override capability.
- **Media Previews**: Real image thumbnails and HTML5 video previews; never placeholder icons for loaded media.
- **Actions**: Add to favorites, archive, edit details, restrict access to specific friends, and cascading delete.
- **Cascading Deletion**: Automatically purges media from Cloudinary, deletes vectors from Milvus Lite, unlinks documents, and removes the memory document.

---

## 4. One-Step Create Memory Flow

### Capabilities
- **Single Clear Flow**: Unified creation modal without an artificial multi-step wizard.
- **Form Controls**: Title, narrative description, date picker, location input, and tag pills.
- **Media Handling**: Drag-and-drop file upload, file browser picker, Google Drive document picker, and Google Photos picker.
- **Real-Time Previews**: Immediate thumbnail previews with remove button and cover selector.
- **Idempotency**: Client-generated `requestId` guarantees duplicate clicks or retries never create duplicate memories.

---

## 5. Global Search & Command Palette (`Ctrl + K`)

### Capabilities
- **Trigger**: Clickable search input in Topbar and `Ctrl + K` (or `Cmd + K`) keyboard shortcut.
- **Scope**: Multi-entity search across Memories, Places, People, and Tags.
- **MemSpace Filtering**: Honors the active MemSpace context or optionally searches globally.
- **Result Presentation**: Scannable, compact result rows grouped by entity type with direct navigation links.

---

## 6. People & AI Face Identification

### Capabilities
- **People Directory**: Browse people tagged across memories with relationship badges and shared memory counters.
- **AI Face Clustering**:
  - Automatically identifies recurring faces across uploaded photos using InsightFace 512d embeddings.
  - Groups faces into visual clusters using DBSCAN clustering (`GET /api/people/faces`).
  - Interactive face labeling dialog allows assigning a cluster to a person (`POST /api/people/faces/:clusterId/identify`).
- **Profile Detail View**: Shows all memories and photos featuring a specific person, with editable bio and relationship status.

---

## 7. Friendship & Social System

### Capabilities
- **Bilateral Friendship Flow**: Send friend requests, accept incoming requests, reject, or unfriend.
- **Cross-Component Synchronization**: Real-time status reflection across user profiles, search, and friend lists.
- **Friend Stats**: Aggregates friend photo counts, album counts, and date of most recent shared memory.
- **Privacy Restrictions**: Granular per-memory restriction list prevents selected friends from viewing private memories.

---

## 8. Documents & Document RAG Pipeline

### Capabilities
- **Multi-Format Extraction**: Ingestion of PDF, DOCX, PPTX, XLSX, TXT, and CSV documents.
- **Scanned PDF Support**: Automatic detection of scanned pages with PyMuPDF 2x rasterization and PaddleOCR text detection.
- **Page-Aware Chunking**: Bounded text chunks (~1800 characters, 200 overlap) with word-boundary preservation and page tracking.
- **Dense Text Embeddings**: `all-MiniLM-L6-v2` generating 384-dimensional vectors stored in Milvus Lite `document_chunks`.
- **Stale Processing Recovery**: Atomic locking window on `POST /api/documents/:id/retry` recovers interrupted or failed tasks.

---

## 9. Ask MemoryWeaver & Unified Multi-Modal RAG

### Capabilities
- **Unified Retrieval Orchestrator**: Coordinates across Milvus Lite dense document vectors, MongoDB memory records, person entities, and place locations.
- **Deterministic Priority Ranking**: Strict hierarchical ranking prioritizing exact entity matches, high-similarity vectors, temporal constraints, and keyword matches.
- **Verifiable Citations**: Every generated response includes clickable source attribution chips (`[Document]` with page ranges, `[Memory]` with date and location).
- **Honest No-Context Responses**: When insufficient evidence exists, returns an honest `no_context` response rather than hallucinating facts.
- **Swappable LLM Provider**: Fully configurable between cloud OpenAI (`gpt-4o`) and self-hosted Local Ollama (`llama3`).
- **Voice Dictation**: Microphone button allows speaking questions or dictating memories directly into the application.

---

## 10. MemSpace Boundaries & Collaboration

### Capabilities
- **Strict Data Isolation**: Active MemSpace partitions memories, documents, people, places, and search results.
- **Collaboration**: MemSpace owners can invite contributors by email with `viewer`, `editor`, or `admin` permissions.
- **MemSpace Merging**: Built-in merge utility allows consolidating two MemSpaces without losing memories or metadata.
