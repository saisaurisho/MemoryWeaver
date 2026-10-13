# MemoryWeaver System Design Specification

**Status**: Authoritative Deep-Dive System Design
**Version**: 2.0 (Synchronized with Implemented Codebase)
**Related Diagrams**: [05_Target_Aware_GraphRAG](./diagrams/05_Target_Aware_GraphRAG.md) · [06_Unified_Retrieval](./diagrams/06_Unified_Retrieval.md) · [09_Video_Journal_Generation](./diagrams/09_Video_Journal_Generation.md) · [10_Data_Model](./diagrams/10_Data_Model.md) · [14_Document_RAG](./diagrams/14_Document_RAG.md)

---

## 1. Target-Aware GraphRAG Pipeline

The target-aware retrieval architecture solves the challenge of conversational and personalized memory retrieval by explicitly resolving who or what a user is asking for before initiating multimodal graph and vector searches.

```text
User Query ("Photos of me and my sister")
   │
   ▼
Target Resolver (server/services/targetResolver.js)
   │
   ▼
Target Context (mode: RELATIONSHIP, targets: [Me, Sister])
   │
   ├── Entity Retrieval (MongoDB Person & FaceClusters)
   ├── Graph Retrieval (Neo4j AuraDB & Relational Fallback)
   └── Vector Retrieval (Milvus Lite & CLIP Embeddings)
   │
   ▼
Candidate Fusion (Canonical Deduplication & Metadata Merging)
   │
   ▼
Relevance Scoring (Multi-Factor Explainable Evidence Features)
   │
   ▼
Category Floor Tier Scaling (DIRECT_SHARED, SHARED_EVENT, etc.)
   │
   ▼
Context Selection (Temporal Burst Suppression & MMR Diversity)
   │
   ▼
Grounded Context → LLM Response / Video Journal Generation
```

### 1.1 Target Resolution (`targetResolver.js`)
Natural language queries are parsed into structured `TargetContext` contracts:
- **Modes**: `PERSON` (single entity) or `RELATIONSHIP` (dyadic / multiple entities).
- **Self Resolution**: Identifies self-presence ('me', 'myself', 'I', 'my photos') while distinguishing assistant conversational verbs ('show me', 'find me').
- **Name Matching**: Exact regex boundaries against known `Person` documents within the active MemSpace.
- **Relationship Term Synonyms**: Maps colloquial relation keywords to canonical terms:
  - *sister* ↔ `["sister", "sis"]`
  - *brother* ↔ `["brother", "bro"]`
  - *mother* ↔ `["mother", "mom", "mum", "mama"]`
  - *father* ↔ `["father", "dad", "daddy", "papa"]`
  - *partner* ↔ `["partner", "fiancé", "girlfriend", "boyfriend"]`
  - *friend* ↔ `["friend", "best friend", "buddy", "pal"]`
- **Co-Presence Inference**: Queries with 'with <person>' (e.g., 'Photos with my sister') automatically infer a dyadic `RELATIONSHIP` mode containing both the authenticated user (`Me`) and the named target.

### 1.2 Explainable Evidence Features (`relevanceScorer.js`)
Relevance scoring does **NOT** define relationship relevance as `score(A) + score(B)`. Instead, it extracts discrete, explainable evidence signals:

| Evidence Feature | Weight | Description |
|:---|:---|:---|
| `targetAPresence` | 0.15 | Target A confirmed present in memory/media |
| `targetBPresence` | 0.15 | Target B confirmed present in memory/media |
| `coPresence` | 0.30 | **Both Target A and B present in the exact same photo/video** |
| `sharedEvent` | 0.15 | Both Target A and B present in the same memory container |
| `relationshipStrength`| 0.10 | Graph connection strength or dataset co-occurrence count |
| `faceProximity` | 0.05 | Normalized distance between face bounding boxes (1.0 = adjacent) |
| `semanticRelevance` | 0.05 | Query keyword overlap with captions, title, and tags |
| `aestheticScore` | 0.05 | LAION visual quality score normalized to 0.0 - 1.0 |

### 1.3 Category Floor Tier Scaling
To prevent solo photos of one target from ranking higher than genuine shared memories, candidates are scaled using category floor tiers:
- **`DIRECT_SHARED`** (Floor: **0.70**): Both Target A and B appear together in the exact same image or video frame.
- **`SHARED_EVENT`** (Floor: **0.50**): Both targets appear within the same memory event, though in separate photos.
- **`TARGET_CONTEXT`** (Floor: **0.30**): One target present, with the other mentioned in title or description.
- **`INDIVIDUAL_CONTEXT`** (Floor: **0.15**): Only one target present without joint contextual evidence.
- **`UNRELATED`** (Floor: **0.00**): Neither target present; final score dampened by factor of 0.10.

Formula:
$$\text{FinalScore} = \text{CategoryFloor} + \text{RawWeightedScore} \times (1 - \text{CategoryFloor})$$

### 1.4 Deduplication & MMR Diversity Selection (`targetContextSelector.js` & `image_deduplication.py`)
To prevent redundant clustering (e.g., 10 photos taken at the exact same second):
1. **Exact Deduplication**: Identical media IDs or image URLs are filtered.
2. **Temporal Burst Suppression**: Photos taken within a 15-second window in the same album are grouped, keeping only the highest aesthetic/relevance shot.
3. **CLIP Embedding Pruning**: Images with cosine similarity $\ge 0.88$ are treated as visual duplicates.
4. **Maximal Marginal Relevance (MMR)**: Iteratively selects candidates that balance high prompt relevance with low redundancy against already-chosen media ($\lambda = 0.65$):
   $$\text{MMR} = \lambda \cdot \text{Sim}(q, d_i) - (1 - \lambda) \max_{d_j \in S} \text{Sim}(d_i, d_j)$$
5. **Event Diversity Caps**: Capped at a maximum of 2 photos per discrete event before backfilling.

---

## 2. Unified Retrieval Architecture

The `UnifiedRetrievalOrchestrator` (`server/services/unifiedRetrieval.js`) coordinates 6 specialized retrieval providers:

1. **`DocumentRetrievalProvider`**: Dense vector search across 384d PDF chunk embeddings via Milvus Lite (`matchType: "semantic_vector"`).
2. **`MemoryStructuredProvider`**: MongoDB query on dates, titles, tags, and locations (`matchType: "structured_filter"` / `"temporal_filter"`).
3. **`EntityRetrievalProvider`**: MongoDB lookup on recognized `Person` records and associated memories (`matchType: "entity_match"`).
4. **`PlaceRetrievalProvider`**: Geographic lookup on named places and coordinates (`matchType: "entity_match"`).
5. **`ImageRetrievalProvider`**: Multimodal visual search matching OpenCLIP embeddings and concept tags (`matchType: "semantic_vector"`).
6. **`GraphRetrievalProvider`**: Relational GraphRAG search querying Neo4j AuraDB with transparent fallback to MongoDB structured knowledge graph (`matchType: "entity_match"`).

### Candidate Fusion & Provenance
Results are merged by canonical item ID (`mediaId` or `memoryId`). If multiple providers return the same item, tags, person associations, and graph evidence are unified while preserving the highest relevance score and the explicit `matchType`.

---

## 3. Conversational Memory Discovery (Ask MemoryWeaver)

### 3.1 Persistent Conversations
Conversations are durably persisted in MongoDB:
- **`AskConversation`**: Scoped by `{ userId, memSpaceId }`, stores `title`, `messageCount`, `lastMessageAt`, and `archived` boolean.
- **`AskMessage`**: Scoped by `{ conversationId, userId, memSpaceId }`, stores `role` (`user` | `assistant`), `content`, `targetContext`, `sources[]`, and `metadata`.
- **Automatic Title Generation (`conversationContext.js`)**: Contextual titles generated from resolved targets (e.g., "Memories of Tulasi", "Moments with Tulasi & Surya", "Paris Vacation") rather than hardcoded prefixes.

### 3.2 Contextual Resolution & Pronoun Disambiguation
In multi-turn dialogues, `resolveContextualQuery` inspects the recent message history (last 6 turns). If the user asks follow-up queries like "Where was that photo taken?" or "Who was with her?", the active target context (`Tulasi`) is automatically inherited.

### 3.3 Zero Internal Jargon
The user interface never displays internal engineering terminology such as "GraphRAG pipeline", "retrieval score", or "candidate fusion". All outputs present natural conversational answers, timestamped context, and signed photo cards.

---

## 4. Ask-to-Journal Flow & Video Synthesis Engine

### 4.1 Transition Flow
1. **Query & Discovery**: The user queries Ask MemoryWeaver ("Create a video journal of my sister").
2. **Retrieval**: Target-aware retrieval identifies and displays the most relevant photos and videos.
3. **Source Picker Modal**: The user can accept the auto-selected candidates or toggle individual memories.
4. **Journal Creation**: Express creates a `Journal` record with `status: "generating"`, linking `sourceConversationId` and `memoryIds`.
5. **Task Enqueue**: Express calls Flask `POST /trigger/video-journal` with `X-Service-Key`, enqueuing `generate_video_journal` into Redis.

### 4.2 Verified Video Generation Pipeline
The video synthesis pipeline executes across discrete agentic steps:

```text
React Client
   │
   ▼
Express API (server/routes/videoJournals.js)
   │
   ▼
Flask Trigger Gateway (AI/services/trigger_service.py)
   │
   ▼
Redis Message Broker (Queue: video_journal_generation)
   │
   ▼
Celery Worker (AI/tasks/video_journal_tasks.py)
   ├── 1. Scoped Source Memory & Media Validation
   ├── 2. Dual Hybrid Retrieval (KG Entity Matches + OpenCLIP RAG)
   ├── 3. Deduplication & Burst Suppression (image_deduplication.py)
   ├── 4. Memory Selection Agent (memory_selection_agent.py)
   ├── 5. Narration & Story Agent (arrange_narration_images.py)
   ├── 6. Chronological Timeline Reordering
   └── 7. Video Composer (generator/video_composer.py)
   │
   ▼
1080p MP4 File + status_{taskId}.json
   │
   ▼
Express Status Polling → Journal Record Ready
   │
   ▼
Signed Byte-Range Video Streaming (GET /api/video-journals/stream/...)
```

### 4.3 Agents in Video Generation
- **Memory Selection Agent (`memory_selection_agent.py`)**: Computes required photo count based on target duration (e.g., 30s requires ~6 hero photos) and filters embedding near-duplicates.
- **Narration Story Agent (`arrange_narration_images.py`)**: Synthesizes a cohesive narrative script and title, assigns scene captions, and determines slide timestamps (generates text-based narrative structure; speech/TTS narration audio is not implemented in the current release).
- **Chronological Timeline Reordering**: Re-sorts photos along the temporal narrative arc rather than raw vector score order, ensuring chronological storytelling integrity.
- **Video Composer (`video_composer.py`)**: Renders visual full HD (1920x1080 @ 24fps) MP4 with Ken-Burns pan/zoom motion, crossfade transitions, title cards, and scene caption overlays (pure visual composition without audio track synthesis).

---

## 5. Friend Memory Security & Social Authorization

Social sharing is governed by strict read-only authorization:
- **Friendship Requirement**: `areFriends(userId, friendId)` must return true based on an `accepted` record in the `Friendship` collection.
- **Restricted Filter**: If a memory includes `requesterId` in its `restrictedUsers` array, the server excludes it from queries.
- **READ-ONLY Access**: Becoming friends grants **zero mutation permissions**. Friends cannot update, edit, or delete another user's memories.
- **Source Selection**: Accepted friends' memories may be selected as sources for video journal creation, with the worker re-validating the original owner's permission at execution time.
- **Stranger Guard**: Requests from non-friends are rejected with `403 Forbidden` prior to querying the database.

---

## 6. Document RAG Pipeline

```text
PDF Upload (/api/documents/upload)
   │
   ▼
Cloudinary Storage (type: authenticated, resource_type: raw)
   │
   ▼
Document Record (status: uploaded)
   │
   ▼
Celery Worker (tasks.document_tasks.process_document)
   ├── PyMuPDF Text Extraction
   ├── PaddleOCR Scanned Page Fallback
   ├── DocumentPage[] Schema (pageNumber, text, origin)
   ├── Semantic Chunking (~500 chars, 100 overlap)
   ├── DocumentChunk[] Schema (chunkIndex, pageStart, pageEnd)
   └── Sentence-Transformers all-MiniLM-L6-v2 (384d)
   │
   ▼
Milvus Lite Indexing (Scalar fields: documentId, userId, memSpaceId)
   │
   ▼
Document Status: Ready
   │
   ▼
Ask MemoryWeaver Grounded Retrieval with Page Citations ("Document.pdf, Pages 2-3")
```

### Verified Implementation Facts:
- **Page-Level Citations**: Operational via `pageStart` and `pageEnd` tracked in `DocumentChunk`.
- **Scanned Detection**: Scanned pages lacking selectable text streams automatically invoke PaddleOCR.
- **No False Claims**: Server-generated PDF thumbnails and in-place document replacement are **not implemented** and remain in Future Scope.

---

## 7. Media & Ingestion Lifecycle

### 7.1 Ingestion States
Memories progress through an explicit state machine:
- **`Creating`**: Initial record saved in MongoDB; Cloudinary upload acknowledged.
- **`Processing`**: Celery worker executing feature extraction and biometric clustering.
- **`Ready`**: Visual embeddings, face clusters, events, and graph edges synchronized.
- **`Failed`**: Extraction error captured in `processingError` field.

### 7.2 Idempotency via `requestId`
Every import attempt generates a client UUID `requestId`. A sparse unique index on `{ requestId: 1 }` guarantees that network retries or double-submits throw duplicate-key errors rather than creating duplicate memory documents.

---

## 8. Security, Privacy & Tenant Isolation

1. **MemSpace Scoping**: Every operational query enforces compound indexing on `{ userId: 1, memSpaceId: 1 }`.
2. **Cloudinary Asset Protection**:
   - New media uploaded under `type: "authenticated"`.
   - Direct public access returns `401 Unauthorized`.
   - Server generates signed URLs with 24-hour expiration.
   - **Grandfathering Policy**: Historical legacy assets (95 observed during system audit) are intentionally retained under grandfathered public delivery. User profile avatars remain intentionally public for profile rendering.
3. **Signed Video Streaming**: Streaming endpoints validate HMAC-SHA256 tokens (`?expires=...&signature=...`) before piping file streams with HTTP 206 Partial Content support.
4. **Error Sanitization**: `server/middleware/errorHandler.js` strips MongoDB connection URIs, database paths, and raw stack traces before responding to clients.
5. **Secrets Protection**: `CLOUDINARY_API_SECRET`, `SERVICE_API_KEY`, and `JWT_SECRET` are never serialized into API responses.
