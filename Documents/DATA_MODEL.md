# MemoryWeaver Data Model

## Purpose

This document defines the conceptual data relationships used by MemoryWeaver.

IMPORTANT:

The currently available documentation does not contain complete authoritative Mongoose/schema definitions. Do not invent fields or relationships that have not been verified in the repository.

Use the actual backend models as the final authority.

---

## 1. Core Entities

The product currently revolves around:

- User
- MemSpace
- Memory
- Media
- People
- Places
- Stories
- Sources

The exact database schema for each must be verified in the repository.

---

## 2. Conceptual Relationship

```text
User
 ↓
MemSpace
 ↓
Memory
 ├── Media
 ├── People
 ├── Places
 └── Stories / derived experiences

Sources
 ↓
Imported / connected memory content
```

This diagram describes product relationships, not necessarily database embedding/reference implementation.

---

## 3. User

A User represents an account/person interacting with MemoryWeaver.

The exact stored fields should be documented from the actual model.

Likely product responsibilities:
- Authentication identity
- Profile
- MemSpace ownership/membership
- Relationships with other people
- Personal settings

Do not add fields to the schema merely because a UI mockup contains them.

---

## 4. MemSpace

A MemSpace is a meaningful organizational/data boundary.

A MemSpace can contain or scope:
- Memories
- People
- Places
- Stories
- Statistics
- Search results

Switching MemSpace should update all relevant scoped data.

---

## 5. Memory

A Memory is the central product entity.

Conceptually it contains:
- Identity/title
- Description/context
- Media
- Cover
- Source information
- People associations
- Place associations
- Dates/metadata where available
- MemSpace association
- State such as archived/favorite where supported

The exact field names and types must come from the actual model.

---

## 6. Media

Media represents photos/videos or other supported memory assets.

Product requirements:
- Real previews
- Upload state
- Cover eligibility
- Media count
- Failed-upload handling where supported

The database representation must be verified from the repository.

---

## 7. People

People can be associated with memories and represented in:
- People page
- Search
- Memory metadata
- Relationship UI

Profile images should have a visual fallback if missing.

---

## 8. Places

Places can be associated with memories and represented in:
- Places page
- Search
- Memory metadata

Exact geospatial fields, if any, must be verified from the model.

---

## 9. Stories

Stories represent higher-level memory experiences or ongoing story groupings.

The exact implementation and schema must be verified in the repository.

The UI should support an empty state when no stories are available.

---

## 10. Sources

Sources represent where memory content originates or is imported from.

Examples visible in the product may include:
- Google Photos
- Device Upload

These are product-level examples. The exact supported source enum/data structure must be verified in code.

---

## 11. Data Integrity Rules

Never:
- invent database records
- display fake statistics
- show data from another MemSpace
- assume fields exist without checking the model
- silently transform backend semantics for convenience

When the database has no data, show the appropriate empty state.

---

## 12. Schema Change Rule

Before changing a data model:

1. Find every backend consumer.
2. Find every frontend consumer.
3. Check API request/response shapes.
4. Check existing data compatibility.
5. Update `DATA_MODEL.md`.
6. Update `API_REFERENCE.md`.
7. Test create/read/update/delete flows.
---

## 13. Document Data Model

The `Document` entity represents a persistent document record in MongoDB (`server/models/Document.js`), created for uploaded documents and Google Drive imports `[IMPLEMENTED + CONNECTED]`.

### Mongoose Schema Fields
- `userId` *(String, required, indexed)*: Owner user ID.
- `memSpaceId` *(String, required, indexed)*: Associated MemSpace partition ID.
- `memoryId` *(ObjectId, ref "Memory", required, indexed)*: Parent memory record.
- `mediaId` *(String, required)*: Identifier of the source media item in `Memory.media`.
- `name` *(String, required)*: Original file name.
- `mimeType` *(String)*: Detected MIME type.
- `size` *(Number)*: File size in bytes.
- `url` *(String)*: Accessible file URL (Cloudinary or local storage).
- `publicId` *(String)*: Cloudinary public ID when applicable.
- `source` *(String, enum: `["local", "google_drive"]`, default: `"local"`)*: Origin provenance.
- `externalFileId` *(String)*: Google Drive file ID when imported from Drive.
- `status` *(String, enum: `["uploaded", "processing", "ready", "failed"]`, default: `"uploaded"`)*: High-level document lifecycle status.
- `processingError` *(String)*: Error details if processing failed.
- `extractionStatus` *(String, enum: `["pending", "processing", "complete", "failed"]`)*: Text extraction state.
- `extractedText` *(String)*: Combined normalized text across all pages.
- `pageCount` *(Number)*: Total number of pages/slides/sheets.
- `extractedAt` *(Date)*: Timestamp when extraction finished.
- `pages` *(Array of Subdocuments)*:
  - `pageNumber` *(Number, required)*: 1-indexed page number.
  - `text` *(String, required)*: Extracted text for this page.
  - `origin` *(String, enum: `["embedded", "ocr"]`, default: `"embedded"`)*: Whether text was extracted natively or via PaddleOCR.
- `chunks` *(Array of Subdocuments)*:
  - `chunkIndex` *(Number, required)*: 0-indexed chunk sequence.
  - `pageStart` *(Number, required)*: First page included in chunk.
  - `pageEnd` *(Number, required)*: Last page included in chunk.
  - `text` *(String, required)*: Bounded chunk text.
  - `characterCount` *(Number)*: Character length of the chunk.
- `normalizationStatus` *(String, enum: `["pending", "processing", "complete", "failed"]`)*
- `chunkingStatus` *(String, enum: `["pending", "processing", "complete", "failed"]`)*
- `ocrStatus` *(String, enum: `["not_needed", "pending", "processing", "complete", "failed"]`)*
- `detectedScanned` *(Boolean)*: True if scanned PDF pages or image text were detected.
- `ocrPages` *(Array of Numbers)*: Page numbers where OCR was applied.
- `embeddingStatus` *(String, enum: `["pending", "processing", "complete", "failed"]`)*
- `indexStatus` *(String, enum: `["pending", "processing", "complete", "failed"]`)*
- `indexedChunkCount` *(Number)*: Number of chunk vectors inserted into Milvus Lite.
- `embeddingDimension` *(Number)*: Dimensionality of embeddings (384 for `all-MiniLM-L6-v2`).
- `createdAt` / `updatedAt`: Automatic Mongoose timestamps.

### Uniqueness Constraint
- Compound unique index: `{ memoryId: 1, mediaId: 1 }` prevents duplicate document records for the same media attachment.

### Milvus Lite Vector Storage
Chunk embeddings do not live in MongoDB. They are stored in Milvus Lite in the `document_chunks` collection:
- `chunk_id` *(String/Int)*: Unique vector entity identifier.
- `vector` *(Float Vector, dim=384)*: Normalized dense embedding generated by `all-MiniLM-L6-v2`.
- Scalar fields: `user_id`, `mem_space_id`, `document_id`, `chunk_index`, `page_start`, `page_end`, `text`, `source`, `document_name`.
