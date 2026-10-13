# MemoryWeaver API Reference

**Status**: Authoritative API Reference & Integration Contract
**Version**: 2.0 (Synchronized with Implemented Codebase)
**Base URL**: `http://localhost:5000/api` (Configurable via `VITE_API_URL`)
**AI Service Gateway**: `http://localhost:6001` (Internal service-to-service communication)

---

## 1. Architectural Standards & Authentication

- **Protected Endpoints**: All protected user endpoints require an HTTP `Authorization` header containing a valid JWT bearer token:
  ```text
  Authorization: Bearer <JWT_TOKEN>
  ```
- **Internal Microservice Endpoints**: Internal service-to-service endpoints require an `X-Service-Key` header matching `SERVICE_API_KEY`:
  ```text
  X-Service-Key: <SERVICE_API_KEY>
  ```
- **Strict Tenancy Boundaries**: The active `memSpaceId` represents a strict data boundary. Endpoints verify ownership or approved contributor membership before returning or mutating scoped entities.
- **Error Response Envelopes**: Errors return structured JSON envelopes:
  ```json
  { "message": "Descriptive reason for error" }
  ```
  with appropriate HTTP status codes (`400` Bad Request, `401` Unauthorized, `403` Forbidden, `404` Not Found, `413` Payload Too Large, `500` Internal Server Error, `503` Service Unavailable).
- **Session Expiry**: When a 401 is received, frontend clients dispatch a global `auth:session-expired` event to prompt clean re-authentication.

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
    "activeMemSpace": "64b8f0cae456..."
  }
}
```

### `POST /api/auth/google`
**Purpose**: Verifies a Google OAuth ID token and authenticates/provisions the user.
**Access**: Public.
**Request Body**: `{ "credential": "<GOOGLE_ID_TOKEN>" }`
**Response (200 OK)**: JWT token and user profile object.

### `GET /api/auth/me`
**Purpose**: Retrieves the currently authenticated user profile and active MemSpace.
**Access**: Protected (Bearer Token).

---

## 3. Memories Endpoints (`/api/memories`)

### `GET /api/memories`
**Purpose**: Retrieves paginated memories for the active MemSpace with optional filtering.
**Access**: Protected.
**Query Parameters**:
- `memSpaceId` *(string, required)*: Target MemSpace ID.
- `category` *(string, optional)*: Filter (`all`, `photos`, `videos`, `documents`, `favorites`, `archived`).
- `search` *(string, optional)*: Text search query.
- `personId` *(string, optional)*: Filter by associated Person ID.
- `placeId` *(string, optional)*: Filter by associated Place ID.
- `sort` *(string, optional)*: `newest`, `oldest`, `alphabetical`.

### `POST /api/memories`
**Purpose**: Creates a new memory with media items, title, location, date, and people tags.
**Access**: Protected.
**Payload**: JSON or `multipart/form-data` with attached files.

### `GET /api/memories/:id`
**Purpose**: Retrieves full memory details, including all media items, EXIF metadata, and timeline events.
**Access**: Protected (Enforces ownership or friend sharing access).

### `PUT /api/memories/:id`
**Purpose**: Updates memory metadata, title, date, location, tags, or restricted friends list.
**Access**: Protected (Owner only).

### `DELETE /api/memories/:id`
**Purpose**: Permanently deletes a memory, cascading deletion across Cloudinary media assets and associated metadata.
**Access**: Protected (Owner only).

### `POST /api/memories/:id/cover`
**Purpose**: Manually overrides the memory cover image.
**Access**: Protected.

---

## 4. Ask MemoryWeaver & RAG Endpoints (`/api/ask`)

### `POST /api/ask`
**Purpose**: Grounded conversational retrieval-augmented generation. Executes target resolution, multimodal fusion, candidate scoring, and LLM answer generation with exact citations.
**Access**: Protected.
**Request Body**:
```json
{
  "question": "Show me photos of me and my sister at the beach",
  "memSpaceId": "64b8f0cae456...",
  "conversationId": "64b90123f789...",
  "contextMode": "current_memspace"
}
```
**Response (200 OK)**:
```json
{
  "answer": "Here are 5 memories featuring you and your sister Tulasi at Baga Beach during your summer vacation.",
  "refinedQuery": "photos with sister Tulasi at the beach",
  "targetContext": {
    "mode": "RELATIONSHIP",
    "targets": [
      { "name": "Me", "isSelf": true },
      { "name": "Tulasi", "relation": "sister", "isSelf": false }
    ]
  },
  "citations": [
    {
      "documentId": "doc_123",
      "documentName": "Itinerary.pdf",
      "pageNumber": 2,
      "snippet": "Beach tour schedule..."
    }
  ],
  "sources": [
    {
      "type": "memory",
      "id": "mem_001",
      "title": "Goa Beach Sunset",
      "coverImage": "https://res.cloudinary.com/...",
      "relevanceScore": 0.94,
      "category": "DIRECT_SHARED"
    }
  ],
  "conversationId": "64b90123f789..."
}
```

### `GET /api/ask/conversations`
**Purpose**: Lists recent chat sessions for the active MemSpace, grouped by date.
**Access**: Protected.

### `GET /api/ask/conversations/:id/messages`
**Purpose**: Retrieves full chat history and persisted evidence cards for a conversation.
**Access**: Protected.

### `DELETE /api/ask/conversations/:id`
**Purpose**: Deletes a conversation session and all its messages.
**Access**: Protected.

---

## 5. Video Journals Endpoints (`/api/video-journals`)

### `POST /api/video-journals/create`
**Purpose**: Dispatches an asynchronous video journal generation task to Celery workers via Redis.
**Access**: Protected.
**Request Body**:
```json
{
  "title": "Summer Trip Highlights",
  "albumId": "64b8f0cae456...",
  "memSpaceId": "64b8f0cae456...",
  "sourceMemoryIds": ["mem_001", "mem_002"],
  "targetDuration": 15,
  "allowLowerThreshold": true
}
```
**Response (202 Accepted)**:
```json
{
  "message": "Video journal task queued successfully",
  "taskId": "76aa8148-5929-441a-9a5d-64041a...",
  "journalId": "64ba1234abcd..."
}
```

### `GET /api/video-journals/status/:taskId`
**Purpose**: Polls execution progress and truthful failure/success status of a video rendering task.
**Access**: Protected.
**Response (200 OK)**:
```json
{
  "status": "ready",
  "progress": 100,
  "videoUrl": "/api/video-journals/stream/journal_76aa8148.mp4?sig=...&exp=...",
  "duration": 14.5,
  "slideCount": 5
}
```

### `GET /api/video-journals/stream/:filename`
**Purpose**: Authenticated byte-range video streaming endpoint. Enforces signed HMAC-SHA256 capability tokens (`sig`, `exp`) and supports HTTP 206 Partial Content.
**Access**: Protected / Signed capability token.

---

## 6. Documents Endpoints (`/api/documents`)

### `GET /api/documents`
**Purpose**: Lists indexed documents for the active MemSpace.
**Access**: Protected.

### `POST /api/documents/upload`
**Purpose**: Uploads and enqueues document parsing (PyMuPDF, PaddleOCR, vector chunking).
**Access**: Protected (`multipart/form-data`, file limit: 100MB).

### `GET /api/documents/:id/preview`
**Purpose**: Retrieves signed document preview or cached page renders.
**Access**: Protected.

### `DELETE /api/documents/:id`
**Purpose**: Deletes a document, removing its chunks from Milvus Lite and Cloudinary storage.
**Access**: Protected.

---

## 7. People & Face Clustering Endpoints (`/api/people`)

### `GET /api/people`
**Purpose**: Lists recognized people and tagged friends in the active MemSpace.
**Access**: Protected.

### `GET /api/people/:id`
**Purpose**: Retrieves person profile details, shared memories, relationship, and photos.
**Access**: Protected.

### `POST /api/people`
**Purpose**: Manually creates a new person entity.
**Access**: Protected.

### `GET /api/people/faces`
**Purpose**: Retrieves recognized DBSCAN face clusters from image ingestion.
**Access**: Protected.

### `POST /api/people/faces/identify`
**Purpose**: Binds an unidentified face cluster to a named Person entity.
**Access**: Protected.

---

## 8. Friends Endpoints (`/api/friends`)

### `GET /api/friends`
**Purpose**: Lists accepted friendships, pending incoming requests, and outgoing requests.
**Access**: Protected.

### `POST /api/friends/request`
**Purpose**: Sends a friendship request by target email or username.
**Access**: Protected.

### `PUT /api/friends/accept/:requestId`
**Purpose**: Accepts an incoming friendship request.
**Access**: Protected.

### `DELETE /api/friends/:friendshipId`
**Purpose**: Terminates an existing friendship or rejects a pending request.
**Access**: Protected.

---

## 9. MemSpaces Endpoints (`/api/memspaces`)

### `GET /api/memspaces`
**Purpose**: Lists all accessible MemSpaces (owned and shared collaborator spaces).
**Access**: Protected.

### `POST /api/memspaces`
**Purpose**: Creates a new MemSpace with custom name, description, and icon.
**Access**: Protected.

### `POST /api/memspaces/switch`
**Purpose**: Sets the user's active session MemSpace context.
**Access**: Protected.

### `POST /api/memspaces/merge`
**Purpose**: Consolidates memories, documents, and people from a source space into a target space.
**Access**: Protected (Owner only).

---

## 10. Internal AI Service Endpoints (Port 6001)

These endpoints run on the Flask microservice (`AI/trigger_service.py`) and require the internal `X-Service-Key` header.

| Endpoint | Method | Purpose |
|---|---|---|
| `/index/document` | `POST` | Chunks and embeds document text into Milvus Lite vector store. |
| `/retrieve/documents` | `POST` | Dense semantic vector search with strict MemSpace scoping. |
| `/delete/document` | `POST` | Deletes vector embeddings for a specific document ID. |
| `/retrieve/graph` | `POST` | Traverses Neo4j AuraDB graph paths with fallback to MongoDB entity lookup. |
| `/trigger/album` | `POST` | Enqueues background album processing on `metadata_extraction_queue`. |
| `/trigger/task` | `POST` | Enqueues arbitrary Celery background tasks onto dedicated queues. |
| `/` | `GET` | Microservice health check. |
