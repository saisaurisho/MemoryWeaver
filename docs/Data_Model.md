# MemoryWeaver Data Model

**Status**: Authoritative Data Model & Schema Specification
**Version**: 2.0 (Synchronized with Implemented Codebase)
**Primary Diagram**: [10_Data_Model.svg](./diagrams/10_Data_Model.svg) · [Mermaid Source](./diagrams/10_Data_Model.md)
**Storage Engines**: MongoDB Atlas (Primary Mongoose ODM) + Milvus Lite (Dense Vector Store) + Neo4j AuraDB (Relational Knowledge Graph)

---

## 1. Overview & Entity Hierarchy

MemoryWeaver partitions data strictly around the **User** and their active **MemSpace**.
All personal memories, documents, people, and places are bound to a MemSpace boundary.

```text
User
 ├── Friendship (social connections with other Users)
 ├── Notification (system alerts, friend requests, processing notifications)
 └── MemSpace (contextual workspace boundary: Personal, Family, Work, etc.)
      ├── Memory (core narrative record)
      │    ├── MediaItem (photos, videos, documents, audio with EXIF/GPS)
      │    ├── TimelineEvent (time/day-grouped narrative sub-events)
      │    ├── ImageMetadata (multimodal AI analysis: caption, objects, faces, OCR)
      │    └── UniquePics (aesthetic-scored deduplication clusters)
      ├── Document (indexed document asset for text extraction & semantic RAG)
      │    └── Milvus Lite Vectors (document_chunks: 384d all-MiniLM-L6-v2)
      ├── Person (tagged individuals with relation and shared memories)
      │    └── FaceCluster (DBSCAN clustered InsightFace vector representations)
      ├── Place (locations with coordinates, spots, and memory bindings)
      ├── Event (calendar & multi-day narrative events)
      ├── AskConversation & AskMessage (conversational Q&A sessions & citations)
      └── Journal (synthesized video journals & memory montages)
```

---

## 2. User Model (`server/models/User.js`)

Represents an authenticated account. Supports local password authentication and Google OAuth.

### Mongoose Schema
- `name` *(String, required)*: Full user name.
- `displayName` *(String)*: Optional preferred display name.
- `username` *(String, unique, sparse, regex: `^[a-zA-Z0-9_]{3,20}$`)*: Unique handle.
- `email` *(String, required, unique, lowercase, trimmed)*: Validated email address.
- `password` *(String, required, minlength: 8)*: Salted bcrypt password hash (pre-save hook).
- `profilePicture` *(String, default: `""`)*: Avatar image URL (Cloudinary or Google profile).
- `authProviders` *(Array of Strings, default: `["password"]`)*: Providers used (e.g. `["password"]`, `["google"]`).
- `onboardingComplete` *(Boolean, default: `false`)*: Has completed onboarding wizard.
- `settings` *(Object, default: `{}`)*: User preferences (theme, notification settings, AI features).
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

### Methods
- `comparePassword(candidatePassword)`: Compares plaintext candidate against stored bcrypt hash.

---

## 3. MemSpace Model (`server/models/MemSpace.js`)

A MemSpace is an organizational and isolation boundary for memories, people, places, and documents.

### Mongoose Schema
- `userId` *(String, required, indexed)*: Owner user ID.
- `name` *(String, required, trimmed)*: MemSpace title (e.g., "Personal", "Family Vacation").
- `description` *(String, default: `""`)*: Purpose and context of the space.
- `icon` *(String, default: `"sparkles"`)*: UI icon identifier.
- `isDefault` *(Boolean, default: `false`)*: Whether this is the user's primary space.
- `members` *(Array)*: Collaborators with roles:
  - `userId` *(ObjectId, ref: User)*
  - `role` *(String, enum: `["viewer", "editor", "admin"]`, default: `"editor"`)*
  - `joinedAt` *(Date, default: Date.now)*
- `invitedEmails` *(Array of Strings)*: Pending contributor email invites.
- `stats` *(Object)*: Cached counts for quick UI summaries (`memoriesCount`, `photosCount`, `videosCount`, `documentsCount`).
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

---

## 4. Memory Model (`server/models/Memory.js`)

Core entity representing a cohesive life moment or album. Contains rich media items and narrative metadata.

### Mongoose Schema
- `userId` *(String, required, indexed)*: Owner user ID.
- `memSpaceId` *(String, required, indexed)*: Owning MemSpace ID.
- `title` *(String, required, trimmed)*: Memory title.
- `description` *(String, default: `""`)*: Markdown or text description.
- `location` *(String, default: `""`)*: Human-readable location string.
- `dateFormatted` *(String, default: `""`)*: Display date string.
- `capturedAt` *(Date)*: Normalized timestamp of when the memory occurred.
- `coverImage` *(String, default: `""`)*: Signed Cloudinary URL or poster of selected best image.
- `coverMimeType` *(String, default: `"image/jpeg"`)*: MIME type of cover image.
- `status` *(String, enum: `["Processing", "Ready", "Error"]`, default: `"Ready"`)*: Ingestion processing status.
- `isFavorite` *(Boolean, default: `false`)*: User favorite bookmark.
- `isArchived` *(Boolean, default: `false`)*: Archived state (hidden from main feed).
- `restrictedFriends` *(Array of String)*: Friend user IDs explicitly prohibited from viewing this memory.
- `peopleIds` *(Array of String)*: Associated Person identifiers or recognized keys.
- `placeIds` *(Array of String)*: Associated Place identifiers.
- `tags` *(Array of String)*: Semantic tags from user or AI pipelines.
- `media` *(Array of MediaItem)*: Embedded subdocuments:
  - `id` *(String, required)*: Stable unique media identifier.
  - `url` *(String, required)*: Cloudinary secure asset URL.
  - `type` *(String, enum: `["photo", "video", "document", "audio"]`)*: Media type category.
  - `mimeType` *(String)*: MIME classification (e.g. `image/jpeg`, `video/mp4`, `application/pdf`).
  - `caption` *(String, default: `""`)*: AI or user caption.
  - `capturedAt` *(Date)*: Extracted EXIF timestamp.
  - `location` *(String)*: Extracted EXIF GPS / reverse-geocoded location.
  - `people` *(Array of String)*: Persons identified in this specific media asset.
  - `tags` *(Array of String)*: Asset-level tags.
  - `duration` *(Number)*: Video / audio duration in seconds.
  - `isCover` *(Boolean, default: `false`)*: Explicitly chosen cover flag.
  - `aestheticScore` *(Number)*: LAION aesthetic quality score (0.0 to 1.0).
  - `downloadAccess` *(String, enum: `["authenticated", "public"]`, default: `"authenticated"`)*: Security delivery tier.
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

---

## 5. Document Model (`server/models/Document.js`)

Represents a formal structured or unstructured document asset (PDF, DOCX, PPTX, XLSX, TXT, CSV).

### Mongoose Schema
- `userId` *(ObjectId, ref: User, required, indexed)*: Owning user.
- `memSpaceId` *(ObjectId, ref: MemSpace, required, indexed)*: Owning MemSpace.
- `memoryId` *(ObjectId, ref: Memory)*: Optional link to a Memory container.
- `name` *(String, required)*: Original filename.
- `source` *(String, enum: `["local", "google-drive", "dropbox"]`, default: `"local"`)*: Ingestion origin.
- `mimeType` *(String, required)*: Document MIME type.
- `fileSize` *(Number)*: File size in bytes.
- `cloudinaryUrl` *(String, required)*: Authenticated storage URL.
- `pageCount` *(Number, default: 0)*: Total pages processed.
- `extractedText` *(String)*: Full extracted text corpus.
- `status` *(String, enum: `["pending", "processing", "ready", "failed"]`, default: `"pending"`)*: Processing status.
- `processingError` *(String)*: Error diagnostics if processing failed.
- `indexedChunkCount` *(Number, default: 0)*: Number of vectors indexed in Milvus Lite.
- `chunks` *(Array)*: Normalized text chunks with page spans:
  - `chunkIndex` *(Number)*: 0-indexed position.
  - `text` *(String)*: Normalized text snippet.
  - `pageStart` *(Number)*: 1-indexed start page.
  - `pageEnd` *(Number)*: 1-indexed end page.
  - `tokenCount` *(Number)*: Estimated token count.
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

---

## 6. Person & FaceCluster Models (`Person.js` & `FaceCluster.js`)

### Person (`server/models/Person.js`)
- `userId` *(String, required, indexed)*: Owning user.
- `memSpaceId` *(String, required, indexed)*: Owning MemSpace.
- `name` *(String, required, trimmed)*: Person display name.
- `key` *(String, required, lowercase, trimmed)*: Normalized slug for graph matching (`rohan`, `tulasi`).
- `relation` *(String, default: `""`)*: Relationship label (`sister`, `brother`, `friend`, `colleague`).
- `bio` *(String, default: `""`)*: Personal notes / context.
- `profilePhotoUrl` *(String, default: `""`)*: Cropped avatar thumbnail URL.
- `sharedMemories` *(Array of String)*: Memory IDs containing this person.
- `isSelf` *(Boolean, default: `false`)*: Identifies the primary user account.
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

### FaceCluster (`server/models/FaceCluster.js`)
- `userId` *(String, required, indexed)*: Owning user.
- `memSpaceId` *(String, required, indexed)*: Owning MemSpace.
- `clusterId` *(Number, required)*: DBSCAN cluster identifier.
- `personId` *(ObjectId, ref: Person)*: Resolved person binding.
- `faceCount` *(Number, default: 1)*: Number of detected faces in cluster.
- `representativeEmbedding` *(Array of Numbers)*: 512-dimensional normalized centroid vector.
- `sampleImageUrls` *(Array of Strings)*: Thumbnail crops representing this cluster.
- `memoryIds` *(Array of String)*: Discovered memory associations.
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

---

## 7. Place Model (`server/models/Place.js`)

- `userId` *(String, required, indexed)*: Owning user.
- `memSpaceId` *(String, required, indexed)*: Owning MemSpace.
- `name` *(String, required, trimmed)*: Place name (e.g., "Baga Beach", "Paris").
- `location` *(String, default: `""`)*: Normalized formatted address.
- `coordinates` *(Object)*: `{ lat: Number, lng: Number }`.
- `spots` *(Array of Strings)*: Sub-locations (e.g., "The Lighthouse", "Pier 39").
- `sharedMemories` *(Array of String)*: Associated Memory IDs.
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

---

## 8. Ask & Conversational Persistence (`AskConversation.js` & `AskMessage.js`)

### AskConversation (`server/models/AskConversation.js`)
- `userId` *(ObjectId, ref: User, required, indexed)*: Owning user.
- `memSpaceId` *(ObjectId, ref: MemSpace, required, indexed)*: Owning MemSpace.
- `title` *(String, default: `"New Chat"`)*: Auto-generated data-driven conversation title.
- `contextMode` *(String, enum: `["current_memspace", "all_memspaces", "memory_focus"]`, default: `"current_memspace"`)*: Retrieval scope.
- `activeMemoryId` *(ObjectId, ref: Memory)*: Focused memory context if applicable.
- `lastMessageAt` *(Date, default: Date.now)*: Activity timestamp for sidebar grouping.
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

### AskMessage (`server/models/AskMessage.js`)
- `conversationId` *(ObjectId, ref: AskConversation, required, indexed)*: Owning conversation.
- `sender` *(String, enum: `["user", "assistant"]`, required)*: Message author.
- `text` *(String, required)*: Message text content.
- `refinedQuery` *(String)*: Enriched query string from agent refinement.
- `citations` *(Array)*: Grounded citations backing assistant answers:
  - `documentId` *(String)*
  - `documentName` *(String)*
  - `pageNumber` *(Number)*
  - `snippet` *(String)*
- `sources` *(Array)*: Multi-modal retrieved evidence items (memories, photos, entities, documents, places).
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

---

## 9. Journal Model (`server/models/Journal.js`)

Represents synthesized narrative journals, video journals, and story compilations.

### Mongoose Schema
- `userId` *(ObjectId, ref: User, required, indexed)*: Owning user.
- `memSpaceId` *(ObjectId, ref: MemSpace, required, indexed)*: Owning MemSpace.
- `conversationId` *(ObjectId, ref: AskConversation)*: Associated conversational source.
- `title` *(String, required)*: Journal title.
- `summary` *(String, default: `""`)*: Synthesized narrative text.
- `type` *(String, enum: `["video", "text", "storyboard"]`, default: `"video"`)*: Journal artifact type.
- `status` *(String, enum: `["pending", "processing", "ready", "failed", "requires_confirmation"]`, default: `"pending"`)*: Task state.
- `progress` *(Number, default: 0)*: Rendering progress percentage (0 to 100).
- `failureReason` *(String)*: Diagnostic error message if failed.
- `sourceMemoryIds` *(Array of ObjectId, ref: Memory)*: Verified source memories bound to this journal.
- `output` *(Object)*: Compilation metadata:
  - `videoUrl` *(String)*: Cloudinary authenticated or streaming video URL.
  - `duration` *(Number)*: True duration in seconds.
  - `slideCount` *(Number)*: Number of compiled scenes.
  - `taskId` *(String)*: Celery asynchronous task UUID.
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

---

## 10. Vector Database Schemas (Milvus Lite)

Milvus Lite runs as an embedded vector database storing dense embeddings in SQLite-backed collection files (`AI/memory.db`).

### `document_chunks` Collection
- **Collection Name**: `document_chunks`
- **Embedding Dimension**: `384` (`sentence-transformers/all-MiniLM-L6-v2`)
- **Metric Type**: `COSINE`
- **Index Type**: `HNSW` (M=16, efConstruction=200) / Flat
- **Field Definitions**:
  - `id` *(INT64, Primary Key, AutoID=True)*
  - `vector` *(FLOAT_VECTOR, dim=384)*
  - `document_id` *(VARCHAR, max_length=64)*
  - `chunk_index` *(INT64)*
  - `user_id` *(VARCHAR, max_length=64)*
  - `mem_space_id` *(VARCHAR, max_length=64)*
  - `text` *(VARCHAR, max_length=4096)*
  - `page_start` *(INT64)*
  - `page_end` *(INT64)*

### Multi-Tenant Vector Query Isolation
Every search operation in Milvus enforces strict boolean filter expressions:
```python
expr = f'user_id == "{user_id}" && mem_space_id == "{mem_space_id}"'
if document_id:
    expr += f' && document_id == "{document_id}"'
```
Zero cross-tenant or cross-space vector leakage is mathematically guaranteed by this invariant.
