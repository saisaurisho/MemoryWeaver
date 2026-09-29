# MemoryWeaver API Reference

**Status**: Authoritative API Reference & Integration Contract  
**Base URL**: `http://localhost:5000/api` (Frontend configurable via `VITE_API_URL`)  
**AI Service URL**: `http://localhost:6001` (Internal service-to-service communication)

---

## 1. Architectural Rules & Authentication Standards

- All protected endpoints require an HTTP `Authorization` header with a valid JWT bearer token:
  ```text
  Authorization: Bearer <JWT_TOKEN>
  ```
- Internal service-to-service endpoints require an `X-Service-Key` header matching `SERVICE_API_KEY`.
- The active `memSpaceId` represents a strict data boundary. Endpoints verify ownership or approved contributor membership before returning or mutating scoped entities.
- Responses follow structured JSON envelopes. Errors consistently return `{ "message": "Reason for error" }` with appropriate HTTP status codes (`400`, `401`, `403`, `404`, `500`, `503`).

---

## 2. Authentication Endpoints (`/api/auth`)

### `POST /api/auth/register`
**Purpose**: Registers a new user account with email and password.  
**Access**: Public.  
**Request Body**:
```json
{
  "name": "Jane Doe",
  "email": "jane@example.com",
  "password": "SecurePassword123"
}
```
**Response (201 Created)**:
```json
{
  "token": "eyJhbGciOi...",
  "user": {
    "_id": "64b8f0c9e123...",
    "name": "Jane Doe",
    "email": "jane@example.com",
    "authProviders": ["password"],
    "onboardingComplete": false
  }
}
```

### `POST /api/auth/login`
**Purpose**: Authenticates with email or username.  
**Access**: Public.  
**Request Body**:
```json
{
  "identifier": "jane@example.com",
  "password": "SecurePassword123"
}
```
**Response (200 OK)**:
```json
{
  "token": "eyJhbGciOi...",
  "user": {
    "_id": "64b8f0c9e123...",
    "name": "Jane Doe",
    "email": "jane@example.com",
    "displayName": "Jane",
    "username": "janedoe",
    "profilePicture": ""
  }
}
```

### `POST /api/auth/google`
**Purpose**: Google OAuth One-Tap / ID Token verification and auto-login.  
**Access**: Public.  
**Request Body**: `{ "credential": "<GOOGLE_JWT_ID_TOKEN>" }`.  
**Response (200 OK)**: `{ "token": "...", "user": { ... } }`.

### `GET /api/auth/me`
**Purpose**: Returns the currently authenticated user's profile.  
**Access**: Private (Bearer token).  
**Response (200 OK)**: `{ "user": { "_id": "...", "name": "...", "email": "...", "settings": {} } }`.

### `PUT /api/auth/update-profile`
**Purpose**: Updates display name, username, bio, or profile picture.  
**Access**: Private.  
**Request Body**: `{ "name": "...", "displayName": "...", "username": "...", "bio": "...", "profilePicture": "..." }`.  
**Response (200 OK)**: `{ "message": "Profile updated", "user": { ... } }`.

### `PUT /api/auth/change-password`
**Purpose**: Changes password after verifying the existing password.  
**Access**: Private.  
**Request Body**: `{ "currentPassword": "...", "newPassword": "..." }`.  
**Response (200 OK)**: `{ "message": "Password changed successfully" }`.

---

## 3. Memory Endpoints (`/api/memories`)

### `GET /api/memories`
**Purpose**: Lists memories scoped to the user and active MemSpace.  
**Access**: Private.  
**Query Parameters**:
- `memSpaceId` *(string, required)*: Partition identifier.
- `search` *(string, optional)*: Text search string.
- `tag` *(string, optional)*: Filter by tag.
- `sort` *(string, optional)*: Sort order (`newest`, `oldest`, `alphabetical`).
- `isFavorite` *(boolean, optional)*: Filter favorited memories.
- `isArchived` *(boolean, optional)*: Filter archived memories.

**Response (200 OK)**: Array of `Memory` objects with populated media and timeline events.

### `POST /api/memories`
**Purpose**: Creates a memory record from structured JSON (used when media is already uploaded or omitted).  
**Access**: Private.  
**Request Body**:
```json
{
  "title": "Trip to Yellowstone",
  "memSpaceId": "64b8f0c9e123...",
  "description": "Family hiking adventure.",
  "location": "Yellowstone National Park",
  "tags": ["travel", "nature"],
  "peopleIds": ["64b8f0c9e123..."]
}
```
**Response (201 Created)**: Created `Memory` object.

### `POST /api/memories/upload`
**Purpose**: Uploads media assets (multipart/form-data), creates a persistent Memory record, extracts EXIF/GPS, selects the best cover, and triggers background AI perception tasks (OCR, Florence-2 captions, YOLO object detection, InsightFace, MiniLM embeddings).  
**Access**: Private.  
**Form Fields**:
- `media` *(File / Array of Files, max 200)*: Raw images, videos, or documents.
- `album` *(string)*: Memory/album title.
- `description` *(string, optional)*: Memory context.
- `memSpaceId` *(string, required)*: Target MemSpace.
- `requestId` *(string, optional)*: Client-generated idempotency key preventing duplicate submissions.
- `documentSource` *(string, optional)*: `"local"` or `"google_drive"`.
- `documentSourceId` *(string, optional)*: External Drive file ID.

**Response (201 Created)**: Created `Memory` record with attached media array and initial status (`"Ready"` or `"Processing"`).

### `GET /api/memories/:id`
**Purpose**: Retrieves full memory details, populated media, timeline events, and tagged entities.  
**Access**: Private.  
**Response (200 OK)**: Populated `Memory` document.

### `PUT /api/memories/:id`
**Purpose**: Updates title, description, date, location, or tags.  
**Access**: Private.  
**Request Body**: `{ "title": "...", "description": "...", "location": "...", "tags": [...] }`.  
**Response (200 OK)**: Updated `Memory` document.

### `DELETE /api/memories/:id`
**Purpose**: Cascading deletion of the memory:
1. Purges attached images and videos from Cloudinary CDN.
2. Deletes raw document assets from Cloudinary (`resource_type: "raw"`).
3. Purges all vector embeddings from Milvus Lite `document_chunks`.
4. Deletes child `Document` database records.
5. Deletes the parent `Memory` record.

**Response (200 OK)**: `{ "message": "Memory and all associated assets deleted successfully" }`.

### `POST /api/memories/:id/media`
**Purpose**: Appends new media files (multipart/form-data) to an existing memory.  
**Access**: Private.  
**Form Fields**: `media` (Files), optional `documentSource`, `documentSourceId`.  
**Response (200 OK)**: Updated `Memory` with recalculated media count and cover image.

### `DELETE /api/memories/:id/media/:mediaId`
**Purpose**: Deletes a specific media item from a memory and removes it from Cloudinary and vector store.  
**Access**: Private.  
**Response (200 OK)**: Updated `Memory` record.

### `GET /api/memories/:id/restrictions` & `PATCH /api/memories/:id/restrictions`
**Purpose**: Manages privacy restriction list (`restrictedUsers` array of user IDs prohibited from viewing this memory).  
**Access**: Private.  
**Request Body (PATCH)**: `{ "restrictedUsers": ["userId1", "userId2"] }`.

### `GET /api/memories/:id/ai-metadata`
**Purpose**: Returns all multimodal AI extraction results (`ImageMetadata`) associated with this memory's media items.  
**Access**: Private.  
**Response (200 OK)**: Array of `ImageMetadata` records (captions, CLIP vectors, detected objects, faces, emotions, OCR text, aesthetic scores).

---

## 4. MemSpace Endpoints (`/api/memspaces`)

### `GET /api/memspaces`
**Purpose**: Returns all MemSpaces owned by or shared with the authenticated user.  
**Access**: Private.  
**Response (200 OK)**: Array of `MemSpace` documents.

### `POST /api/memspaces`
**Purpose**: Creates a new custom MemSpace.  
**Access**: Private.  
**Request Body**: `{ "name": "Work Projects", "icon": "💼", "description": "Professional memories", "tags": ["work"] }`.  
**Response (201 Created)**: Created `MemSpace` document.

### `PUT /api/memspaces/:id`
**Purpose**: Updates MemSpace metadata (name, icon, description, tags).  
**Access**: Private.

### `DELETE /api/memspaces/:id`
**Purpose**: Deletes a MemSpace.  
**Access**: Private.

### `POST /api/memspaces/:id/invite`
**Purpose**: Invites a contributor by email with a designated role (`viewer`, `editor`, `admin`).  
**Access**: Private (Owner only).  
**Request Body**: `{ "email": "collaborator@example.com", "role": "editor" }`.  
**Response (200 OK)**: `{ "message": "Invitation sent", "memSpace": { ... } }`.

### `POST /api/memspaces/merge`
**Purpose**: Merges memories from `sourceId` into `targetId` MemSpace and deletes `sourceId`.  
**Access**: Private (Owner only).  
**Request Body**: `{ "sourceId": "64b8f0c9...", "targetId": "64b8f0c9..." }`.  
**Response (200 OK)**: `{ "message": "Memory spaces merged successfully", "memoriesUpdated": 14 }`.

---

## 5. People & Faces Endpoints (`/api/people`)

### `GET /api/people`
**Purpose**: Lists all known people in the user's active MemSpace.  
**Access**: Private.  
**Query Parameters**: `memSpaceId` (required).  
**Response (200 OK)**: Array of `Person` records.

### `GET /api/people/:key`
**Purpose**: Retrieves details for a specific person by key/id.  
**Access**: Private.  
**Response (200 OK)**: `Person` object.

### `GET /api/people/faces`
**Purpose**: Returns AI-derived face clusters for the MemSpace, clustered via DBSCAN from InsightFace 512d vectors.  
**Access**: Private.  
**Query Parameters**: `memSpaceId` (required).  
**Response (200 OK)**:
```json
{
  "clusters": [
    {
      "clusterId": "cluster_face_001",
      "faceCount": 12,
      "memoryCount": 5,
      "personId": "64b8f0c9...",
      "personName": "Sarah",
      "representativeFace": {
        "url": "https://res.cloudinary.com/...",
        "boundingBox": [120, 80, 240, 200]
      }
    }
  ],
  "counts": { "total": 15, "identified": 9, "unidentified": 6 }
}
```

### `POST /api/people/faces/:clusterId/identify`
**Purpose**: Labels a face cluster as a new or existing `Person`, updating associated memory tags.  
**Access**: Private.  
**Query Parameters**: `memSpaceId` (required).  
**Request Body**: `{ "name": "Sarah Jenkins", "relationship": "Sister", "notes": "Family" }`.  
**Response (200 OK)**: Updated `FaceCluster` and linked `Person` records.

---

## 6. Places Endpoints (`/api/places`)

### `GET /api/places`
**Purpose**: Lists places associated with memories in the user's MemSpace.  
**Access**: Private.  
**Query Parameters**: `memSpaceId` (required).  
**Response (200 OK)**: Array of `Place` objects with coordinates, spots, and memory counts.

### `GET /api/places/:key`
**Purpose**: Retrieves place details and associated memories.  
**Access**: Private.  
**Response (200 OK)**: `Place` object.

---

## 7. Search Endpoints (`/api/search`)

### `GET /api/search`
**Purpose**: Unified multi-entity global search across Memories, Places, People, and Tags. Accessed via Topbar search input and `Ctrl + K` command palette.  
**Access**: Private.  
**Query Parameters**:
- `q` *(string, required)*: Search query.
- `memSpaceId` *(string, optional)*: Scopes search to the active MemSpace.

**Response (200 OK)**:
```json
{
  "memories": [...],
  "places": ["Tokyo", "Kyoto"],
  "tags": ["vacation", "cherry-blossoms"],
  "people": ["Sarah", "Alex"]
}
```

---

## 8. Friends & Social Endpoints (`/api/friends`)

### `GET /api/friends`
**Purpose**: Lists accepted friends, including aggregated photo and album counts.  
**Access**: Private.  
**Response (200 OK)**:
```json
[
  {
    "_id": "64b8f0c9...",
    "name": "Alex Smith",
    "username": "alexsmith",
    "profilePicture": "https://...",
    "photosCount": 48,
    "albumsCount": 3,
    "recentMemory": "Sep 2024"
  }
]
```

### `POST /api/friends/request/:userId`
**Purpose**: Sends a friend request and generates an in-app notification.  
**Access**: Private.  
**Response (201 Created)**: `Friendship` record with status `"pending"`.

### `PUT /api/friends/accept/:friendshipId`
**Purpose**: Accepts a received friend request.  
**Access**: Private.  
**Response (200 OK)**: Updated `Friendship` with status `"accepted"`.

### `PUT /api/friends/reject/:friendshipId`
**Purpose**: Rejects a received friend request.  
**Access**: Private.  
**Response (200 OK)**: Updated `Friendship` with status `"rejected"`.

### `DELETE /api/friends/:friendshipId`
**Purpose**: Removes an accepted friend or cancels an outgoing friend request.  
**Access**: Private.  
**Response (200 OK)**: `{ "message": "Friendship removed" }`.

### `GET /api/friends/requests`
**Purpose**: Lists pending friend requests.  
**Access**: Private.  
**Query Parameters**: `type=sent` or `type=incoming` (default).

### `GET /api/friends/status/:userId`
**Purpose**: Returns friendship state with a specific user for UI button rendering (`none`, `self`, `pending`, `accepted`).  
**Access**: Private.

---

## 9. Documents & Ingestion Endpoints (`/api/documents`)

### `GET /api/documents`
**Purpose**: Lists persistent document records in the active MemSpace.  
**Access**: Private.  
**Query Parameters**: `memSpaceId` (required).  
**Response (200 OK)**: Array of `Document` metadata records.

### `GET /api/documents/:id`
**Purpose**: Retrieves document metadata, extraction details, chunk counts, and page statuses.  
**Access**: Private.  
**Response (200 OK)**: `Document` document.

### `POST /api/documents/:id/retry`
**Purpose**: Re-enqueues document processing if status is `failed`, `uploaded`, or stuck in `processing` longer than the 5-minute atomic lock window.  
**Access**: Private.  
**Response (202 Accepted)**: `{ "message": "Document retry started", "documentId": "..." }`.

### `DELETE /api/documents/:id`
**Purpose**: Cascading deletion of a single document: purges Milvus Lite vector chunks, deletes Cloudinary raw asset, removes MongoDB `Document` record, and unlinks from parent memory.  
**Access**: Private.  
**Response (200 OK)**: `{ "message": "Document deleted successfully", "documentId": "..." }`.

---

## 10. Ask MemoryWeaver & Unified Retrieval Endpoints (`/api/ask`)

### `POST /api/ask`
**Purpose**: Unified grounded natural language question answering across both dense document vector embeddings and structured MongoDB memory/entity records.  
**Access**: Private.  
**Request Body**:
```json
{
  "question": "Where did we go hiking last summer with Sarah?",
  "memSpaceId": "64b8f0c9e123...",
  "limit": 8,
  "documentId": "64b8f0c9e123..." 
}
```
- `question` *(string, required)*: User query.
- `memSpaceId` *(string, required)*: Partition boundary.
- `limit` *(number, optional, default: 8)*: Maximum candidate items retrieved.
- `documentId` *(string, optional)*: Restricts grounding context exclusively to a specific document.

**Internal Pipeline**:
1. Coordinates `UnifiedRetrievalOrchestrator` across:
   - `DocumentRetrievalProvider`: Milvus Lite 384d semantic vectors.
   - `EntityRetrievalProvider`: Person records & relationship tags.
   - `PlaceRetrievalProvider`: Place locations & coordinates.
   - `MemoryStructuredProvider`: Memory dates, titles, tags, and descriptions.
2. Deterministic priority ranking (`entity_match` > `semantic_vector` > `temporal_filter` > `text_keyword`).
3. Formats evidence context with verifiable citations via `buildUnifiedContext`.
4. Synthesizes grounded answer using swappable `llmProvider` (OpenAI or Local Ollama).

**Success Response (200 OK - Grounded)**:
```json
{
  "status": "grounded",
  "answer": "Last summer, you went hiking in Yellowstone National Park with Sarah from August 12 to August 15.",
  "sources": [
    {
      "type": "memory",
      "citationId": "mem_64b8f0c9...",
      "memoryId": "64b8f0c9...",
      "title": "Trip to Yellowstone",
      "date": "Aug 12 - Aug 15, 2024",
      "location": "Yellowstone National Park",
      "matchType": "entity_match"
    },
    {
      "type": "document",
      "citationId": "doc_64b8f0c9...",
      "documentId": "64b8f0c9...",
      "documentName": "Trail_Map.pdf",
      "pageStart": 1,
      "pageEnd": 2,
      "chunkIndex": 0,
      "matchType": "semantic_vector"
    }
  ],
  "matchTypes": ["entity_match", "semantic_vector"]
}
```

**No Context Response (200 OK - Honest No Context)**:
```json
{
  "status": "no_context",
  "answer": "I couldn't find enough information in your memories or documents to answer that.",
  "sources": []
}
```

**Error Responses**:
- `400 Bad Request`: Missing question or memSpaceId.
- `403 Forbidden`: Unauthorized MemSpace access.
- `503 Service Unavailable`: LLM provider offline or unconfigured.

---

## 11. System & LLM Status Endpoints (`/api/system`)

### `GET /api/system/llm`
**Purpose**: Returns safe configuration status for the active LLM provider without exposing API keys or secrets.  
**Access**: Private.  
**Success Response (200 OK)**:
```json
{
  "provider": "local",
  "model": "llama3:latest"
}
```
*(or `{"provider": "openai", "model": "gpt-4o"}`)*

---

## 12. Notification Endpoints (`/api/notifications`)

- `GET /api/notifications`: Retrieves notifications for the user.
- `PUT /api/notifications/:id/read`: Marks a notification as read.
- `DELETE /api/notifications/:id`: Dismisses a notification.
- `POST /api/notifications`: Sends a notification (internal/system usage).

---

## 13. Voice & Speech-to-Text Endpoints (`/api/voice`)

### `POST /api/voice/transcribe`
**Purpose**: Receives recorded audio Blob (e.g. `audio/webm`), sends to transcription engine, and returns transcribed text for voice-driven memory creation.  
**Access**: Private.  
**Form Data**:
- `audio`: Recorded audio Blob.
- `lang`: BCP-47 language tag (default: `"en"`).

**Response (200 OK)**:
```json
{
  "transcript": "We spent Sunday morning walking through the botanical gardens in Kyoto...",
  "language": "en",
  "duration": 14.2
}
```

---

## 14. Event Endpoints (`/api/events`)

- `GET /api/events`: Lists life events detected or manually created in `memSpaceId`.
- `GET /api/events/:id`: Gets single event details.
- `POST /api/events`: Creates a custom event record.
- `PUT /api/events/:id`: Updates an event record.
- `DELETE /api/events/:id`: Deletes an event.

---

## 15. Internal AI Service Endpoints (Port 6001 & `/api/internal`)

### `POST /retrieve/documents` (Flask AI Service :6001)
**Purpose**: Internal semantic vector search in Milvus Lite `document_chunks`.  
**Headers**: `X-Service-Key: <SERVICE_API_KEY>`.  
**Payload**: `{ "query": "...", "user_id": "...", "mem_space_id": "...", "limit": 8, "document_id": "..." }`.

### `POST /delete/document` (Flask AI Service :6001)
**Purpose**: Purges all vectors belonging to `document_id` from Milvus Lite.  
**Headers**: `X-Service-Key: <SERVICE_API_KEY>`.  
**Payload**: `{ "document_id": "..." }`.

### `PUT /api/internal/documents/:id/status` (Express Backend :5000)
**Purpose**: Celery worker callback to update extraction, chunking, OCR, and embedding progress.  
**Headers**: `X-Service-Key: <SERVICE_API_KEY>`.
