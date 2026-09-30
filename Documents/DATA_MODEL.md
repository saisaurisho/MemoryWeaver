# MemoryWeaver Data Model

**Status**: Authoritative Data Model & Schema Reference  
**Database**: MongoDB (Mongoose) + Milvus Lite (Vector Store)

---

## 1. Overview & Entity Hierarchy

MemoryWeaver partitions data primarily around the **User** and their active **MemSpace**.
All personal memories, documents, people, and places are bound to a MemSpace boundary.

```text
User
 ├── Friendship (social connections with other Users)
 ├── Notification (system, friend requests, processing alerts)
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
      └── Place (locations with coordinates, spots, and memory bindings)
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
- `icon` *(String, default: `"📁"`)*: Emoji or icon identifier.
- `tags` *(Array of Strings)*: Space categorization tags.
- `contributors` *(Array of Subdocuments)*:
  - `email` *(String, required)*: Contributor's email address.
  - `role` *(String, enum: `["viewer", "editor", "admin"]`, default: `"viewer"`)*: Access permission.
  - `status` *(String, enum: `["pending", "accepted"]`, default: `"pending"`)*: Invitation state.
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

---

## 4. Memory Model (`server/models/Memory.js`)

The central entity representing a captured life event, trip, milestone, or narrative.

### MediaItem Subdocument Schema (`MediaItemSchema`)
- `id` *(String)*: Unique asset identifier.
- `url` *(String)*: Primary asset URL (Cloudinary CDN or local storage).
- `thumbnailUrl` *(String)*: Video poster/preview or low-res thumbnail.
- `publicId` *(String)*: Cloudinary public ID for asset management and deletion.
- `caption` *(String)*: Description or AI-generated caption.
- `source` *(String)*: Origin (e.g., `"device"`, `"google-photos"`, `"google-drive"`).
- `sourceMediaId` *(String)*: Upstream provider ID.
- `timestamp` *(String)*: Legacy timestamp string.
- `capturedAt` *(String)*: ISO timestamp of physical capture from EXIF or provider metadata.
- `importedAt` *(String)*: ISO timestamp when ingested into MemoryWeaver.
- `mimeType` *(String)*: MIME format (e.g. `image/jpeg`, `video/mp4`, `application/pdf`).
- `size` *(Number)*: Original file size in bytes.
- `documentId` *(String)*: Linked `Document` record ID if item is a document.
- `resourceType` *(String)*: Cloudinary resource type (`"image"`, `"video"`, `"raw"`).
- `locationSource` *(String, enum: `["exif", "video_metadata", "event_context", "user_confirmed", "unknown"]`)*
- `locationName` *(String)*: Human-readable location text.
- `gps` *(Object)*: `{ lat: Number, lng: Number }`.
- `cameraMake` *(String)*: Camera manufacturer (from EXIF).
- `cameraModel` *(String)*: Camera model (from EXIF).

### TimelineEvent Subdocument Schema (`TimelineEventSchema`)
- `title` *(String)*: Narrative sub-event headline.
- `time` *(String)*: Event time representation (e.g. "2:30 PM").
- `day` *(String)*: Event day representation (e.g. "Day 1").
- `date` *(String)*: ISO date string.
- `addedAt` *(String)*: Timestamp when added.
- `location` *(String)*: Location of the sub-event.
- `description` *(String)*: Detailed event notes.
- `media` *(Array of `MediaItemSchema`)*: Media items grouped into this timeline slot.

### Memory Schema Fields
- `userId` *(String, required, indexed)*: Owner user ID.
- `memSpaceId` *(String, required, indexed)*: Scoped MemSpace partition ID.
- `title` *(String, required)*: Headline title of the memory.
- `subtitle` *(String)*: Short summary or subhead.
- `description` *(String)*: In-depth narrative description.
- `coverImage` *(String)*: URL of chosen cover photo/video thumbnail.
- `coverMimeType` *(String)*: MIME type of the cover asset.
- `location` *(String)*: Overall memory location.
- `dateFormatted` *(String)*: Human-readable date string (e.g., "Aug 12 - Aug 15, 2024").
- `mediaCount` *(Number, default: 0)*: Total count of associated media assets.
- `media` *(Array of `MediaItemSchema`)*: Flat array of all photos, videos, and documents attached.
- `aiSummary` *(String)*: AI-generated narrative summary.
- `sources` *(Array of Subdocuments)*: `[{ name: String, count: Number }]`.
- `timeline` *(Array of `TimelineEventSchema`)*: Ordered chronology of sub-events.
- `peopleIds` *(Array of Strings)*: Referenced `Person` keys/IDs tagged in this memory.
- `tags` *(Array of Strings)*: Thematic tags.
- `restrictedUsers` *(Array of Strings, default: `[]`)*: Friend user IDs disallowed from seeing this memory.
- `isFavorite` *(Boolean, default: false)*: Pinned to favorites.
- `isArchived` *(Boolean, default: false)*: Moved to archive.
- `status` *(String, enum: `["Creating", "Processing", "GeneratingPreviews", "BuildingTimeline", "Ready", "Failed"]`)*
- `processingError` *(String)*: Failure explanation if processing broke.
- `requestId` *(String, unique, sparse, indexed)*: Client idempotency token preventing duplicate submissions.
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

---

## 5. Document Model (`server/models/Document.js`)

Represents a persistent document (PDF, Word, Excel, PowerPoint, TXT, CSV) ingested for text extraction, OCR, page-aware chunking, and semantic vector RAG.

### Mongoose Schema Fields
- `userId` *(String, required, indexed)*: Owner user ID.
- `memSpaceId` *(String, required, indexed)*: Target MemSpace partition ID.
- `memoryId` *(ObjectId, ref: "Memory", required, indexed)*: Parent memory record.
- `mediaId` *(String, required)*: ID of media attachment inside `Memory.media`.
- `name` *(String, required)*: Original file name.
- `mimeType` *(String)*: Document MIME type.
- `size` *(Number)*: File size in bytes.
- `url` *(String)*: Asset URL.
- `publicId` *(String)*: Cloudinary public ID (`resource_type: "raw"`).
- `source` *(String, enum: `["local", "google_drive"]`, default: `"local"`)*
- `externalFileId` *(String)*: Google Drive file ID if imported.
- `status` *(String, enum: `["uploaded", "processing", "ready", "failed"]`, default: `"uploaded"`)*
- `processingError` *(String)*: Error details if processing failed.
- `extractionStatus` *(String, enum: `["pending", "processing", "complete", "failed"]`)*
- `extractedText` *(String)*: Complete normalized text body.
- `pageCount` *(Number)*: Page, slide, or sheet count.
- `extractedAt` *(Date)*: Timestamp when text extraction finished.
- `pages` *(Array of Subdocuments)*:
  - `pageNumber` *(Number, required)*: 1-indexed page.
  - `text` *(String, required)*: Page text.
  - `origin` *(String, enum: `["embedded", "ocr"]`, default: `"embedded"`)*
- `chunks` *(Array of Subdocuments)*:
  - `chunkIndex` *(Number, required)*: 0-indexed chunk counter.
  - `pageStart` *(Number, required)*: First page included.
  - `pageEnd` *(Number, required)*: Last page included.
  - `text` *(String, required)*: Chunk body (word-boundary bounded, ~1800 chars, 200 overlap).
  - `characterCount` *(Number)*: Chunk length.
- `normalizationStatus` *(String, enum: `["pending", "processing", "complete", "failed"]`)*
- `chunkingStatus` *(String, enum: `["pending", "processing", "complete", "failed"]`)*
- `ocrStatus` *(String, enum: `["not_needed", "pending", "processing", "complete", "failed"]`)*
- `detectedScanned` *(Boolean)*: True if scanned raster pages detected.
- `ocrPages` *(Array of Numbers)*: Pages requiring PaddleOCR rasterization.
- `embeddingStatus` *(String, enum: `["pending", "processing", "complete", "failed"]`)*
- `indexStatus` *(String, enum: `["pending", "processing", "complete", "failed"]`)*
- `indexedChunkCount` *(Number)*: Vectors persisted in Milvus Lite.
- `embeddingDimension` *(Number)*: 384 dimensions (`all-MiniLM-L6-v2`).
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

### Compound Unique Index
- `{ memoryId: 1, mediaId: 1 }` (unique): Prevents duplicate document processing for identical media attachments.

---

## 6. Person Model (`server/models/Person.js`)

Represents an individual tagged across memories or identified from face clusters.

### Mongoose Schema
- `userId` *(String, required, indexed)*: Owner user ID.
- `memSpaceId` *(String, required, indexed)*: Scoped MemSpace.
- `key` *(String, required)*: Slug or unique identifier for URLs/references.
- `name` *(String, required)*: Person's name.
- `relation` *(String, default: `""`)*: Relationship label (e.g. "Sister", "Friend", "Colleague").
- `avatar` *(String, default: `""`)*: Profile avatar photo URL.
- `bio` *(String, default: `""`)*: Background notes or relationship details.
- `recentMemory` *(String, default: `""`)*: Summary of most recent interaction.
- `sharedMemories` *(Array of Strings)*: Memory IDs featuring this person.
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

---

## 7. Place Model (`server/models/Place.js`)

Represents a geographical location associated with memories.

### Mongoose Schema
- `userId` *(String, required, indexed)*: Owner user ID.
- `memSpaceId` *(String, required: false)*: Scoped MemSpace ID.
- `key` *(String, required)*: Slug or unique identifier.
- `name` *(String, required)*: Place title (e.g., "Kyoto", "Yellowstone National Park").
- `country` *(String, default: `""`)*: Country name.
- `region` *(String, default: `""`)*: State, province, or region.
- `coverImage` *(String, default: `""`)*: Representative photo URL.
- `coordinates` *(Object)*: `{ lat: Number, lng: Number }`.
- `spots` *(Array of Strings)*: Specific venues or landmarks visited within this place.
- `lastVisited` *(String, default: `""`)*: Date string of last recorded visit.
- `memoryIds` *(Array of Strings)*: Memory IDs located at this place.
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

---

## 8. Friendship Model (`server/models/Friendship.js`)

Manages bilateral social connections and shared access permissions between users.

### Mongoose Schema
- `requester` *(String, required)*: User ID of initiator.
- `recipient` *(String, required)*: User ID of target.
- `status` *(String, enum: `["pending", "accepted", "rejected"]`, default: `"pending"`)*
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

### Unique Index
- `{ requester: 1, recipient: 1 }` (unique): Prevents duplicate friend requests.

---

## 9. Notification Model (`server/models/Notification.js`)

Delivers in-app alerts and notifications to users.

### Mongoose Schema
- `userId` *(String, required, indexed)*: Recipient user ID.
- `message` *(String, required)*: User-visible notification text.
- `type` *(String, enum: `["info", "success", "warning", "error", "friend_request"]`, default: `"info"`)*
- `friendshipId` *(String)*: Foreign key reference if notification is a friend request.
- `read` *(Boolean, default: `false`)*: Whether user has acknowledged the notification.
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

---

## 10. AI Perception & Clustering Models

### FaceCluster Model (`server/models/FaceCluster.js`)
Persists InsightFace 512d face vector clusters identified via DBSCAN across memories.
- `userId` *(String, required)*, `memSpaceId` *(String, required)*, `clusterId` *(String, required)*.
- `personId` *(String)*: Linked `Person` record ID once identified.
- `personName` *(String)*: Human-assigned name.
- `relationship` *(String)*, `notes` *(String)*.
- `faceCount` *(Number)*, `memoryCount` *(Number)*.
- `memoryIds` *(Array of Strings)*, `mediaIds` *(Array of Strings)*.
- `centroid` *(Array of Numbers)*: 512-dimensional average face embedding vector.
- `representativeFace` *(Object)*: Media URL, crop bounding box, age, gender.
- `occurrences` *(Array of Subdocuments)*: Specific occurrences with `memoryId`, `imageId`, `boundingBox`, `age`, `gender`.
- `identifiedAt` / `lastIndexedAt`: Timestamps.
- Indexes: `{ userId: 1, memSpaceId: 1, clusterId: 1 }` (unique), `{ userId: 1, memSpaceId: 1, personId: 1 }`.

### ImageMetadata Model (`server/models/ImageMetadata.js`)
Stores raw multimodal vision analysis from the AI Celery pipeline.
- `userId` *(String, required)*, `memoryId` *(String, required)*, `imageId` *(String, required)*, `url` *(String)*.
- `capturedAt` *(String, optional)*: ISO 8601 UTC timestamp of actual image capture. Resolved from upstream EXIF/Google Photos or parent `Memory.media[].capturedAt`, falling back to `Memory.media[].timestamp`.
- `caption` *(Mixed)*: Florence-2 base model captions.
- `clip` *(Mixed)*: OpenCLIP ViT-B/32 embedding representations.
- `objects` *(Mixed)*: YOLO11n object bounding boxes and labels.
- `faces` *(Mixed)*: InsightFace crops, bounding boxes, and embeddings.
- `emotions` *(Mixed)*: DeepFace facial emotion probabilities.
- `ocr` *(Mixed)*: PaddleOCR detected text within the image.
- `aesthetic` *(Mixed)*: LAION aesthetic predictor score.
- Indexes:
  - `{ memoryId: 1, imageId: 1 }` (unique)
  - `{ userId: 1, memSpaceId: 1 }`
  - `{ memSpaceId: 1, capturedAt: -1 }` (chronological queries across MemSpaces)

### UniquePics Model (`server/models/UniquePics.js`)
Stores deduplicated and aesthetically selected images.
- `userId` *(String, required)*, `memSpaceId` *(String)*, `albumName` *(String, required)*.
- `images` *(Array of Subdocuments)*: `[{ id, path, score, cluster, isUnique }]`.

---

## 11. Milvus Lite Vector Database (`document_chunks` Collection)

Semantic vector storage runs on Milvus Lite (embedded vector database managed by the AI service).

### Collection Schema: `document_chunks`
- `chunk_id` *(Int64, Primary Key, Auto-ID)*: Unique vector entity identifier.
- `vector` *(FloatVector, dim: 384)*: Normalized dense embedding generated via `all-MiniLM-L6-v2`.
- `user_id` *(VarChar)*: Scoped owner ID.
- `mem_space_id` *(VarChar)*: Scoped MemSpace partition ID.
- `document_id` *(VarChar)*: Associated `Document` MongoDB ID.
- `chunk_index` *(Int32)*: 0-indexed sequence counter.
- `page_start` *(Int32)*: Starting page number.
- `page_end` *(Int32)*: Ending page number.
- `text` *(VarChar)*: Chunk text payload.
- `source` *(VarChar)*: Origin provenance (`"local"`, `"google_drive"`).
- `document_name` *(VarChar)*: Source file name.
