# MemoryWeaver API Reference

## Purpose

This document is the API documentation template/source of truth for frontend/backend integration.

IMPORTANT:

The currently available project documentation does not contain a complete authoritative list of route paths, HTTP methods, request schemas, or response schemas.

Therefore, **do not invent endpoint names or payloads** in this file.

The actual repository/server implementation remains authoritative for undocumented endpoints.

---

## 1. API Rules

Frontend code should communicate with the backend through the existing API/service layer.

Do not:
- duplicate API calls in unrelated components
- hardcode fake response data
- bypass existing services without a reason
- expose raw backend errors directly to users

---

## 2. Endpoint Documentation Format

Every endpoint should eventually be documented using:

```text
METHOD /endpoint

Purpose:
Authentication:
Path parameters:
Query parameters:
Request body:
Success response:
Error responses:
Frontend consumers:
```

---

## 3. Memory Endpoints

Document the actual repository endpoints here.

Expected operations include:

- Create memory
- List memories
- Retrieve memory
- Update memory
- Delete memory
- Change cover
- Favorite/unfavorite
- Archive/restore where supported
- Upload/import media where supported

Do not assume exact routes until verified in the backend.

---

## 4. People Endpoints

Document actual endpoints for:

- People listing/search
- Person details
- Relationship operations
- Friend/request operations
- Profile updates where applicable

---

## 5. Places Endpoints

Document actual endpoints for:

- Place listing/search
- Place details
- Memory/place association
- Place creation/update/deletion where supported

---

## 6. MemSpace Endpoints

Document actual endpoints for:

- MemSpace listing
- Active MemSpace data
- MemSpace creation
- MemSpace updates
- MemSpace deletion
- Membership/ownership operations where supported

---

## 7. Search Endpoints

Document actual search endpoint(s) and:

- Query parameter
- Supported entity types
- Result shape
- Ranking behavior
- Empty response
- Error response

Search is accessed through:
- Search bar
- `Ctrl + K`

---

## 8. Authentication

Document the actual authentication mechanism used by the repository.

Include:
- Login
- Registration if present
- Token/session behavior
- Protected endpoints
- Logout
- Refresh behavior if present

Do not invent authentication behavior.

---

## 9. Error Handling

The backend should return structured errors where possible.

The frontend should convert them into concise user-facing feedback.

Example:

```text
Backend:
{
  error: "..."
}

Frontend:
"Couldn't delete memory"
```

Do not expose stack traces or internal implementation details in normal UI.

---

## 10. Keeping This File Accurate

Whenever an API route changes:

1. Update the backend.
2. Update this document.
3. Update frontend service usage.
4. Test the affected flow.
5. Check that existing consumers still work.

This file should describe the code that actually exists, not planned API behavior.
---

## 11. Document & Ask API Endpoints

### `POST /api/ask` `[IMPLEMENTED + CONNECTED]`
**Purpose**: Document-grounded natural language question answering with retrieved citations.
**Authentication**: Required (JWT user token).
**Request Body**:
```json
{
  "question": "What are the project deliverables?",
  "memSpaceId": "64b8f0c9e123456789abcdef",
  "limit": 8,
  "documentId": "64b8f0c9e123456789abcde0"
}
```
- `question` *(string, required)*: The user's query text.
- `memSpaceId` *(string, required)*: Target MemSpace id to scope the search context.
- `limit` *(number, optional)*: Maximum number of candidate chunks to retrieve.
- `documentId` *(string, optional)*: If provided, restricts grounding context exclusively to this document.

**Success Response (200 OK)**:
```json
{
  "status": "grounded",
  "answer": "The primary deliverables include the architecture specification and API reference.",
  "sources": [
    {
      "documentId": "64b8f0c9e123456789abcde0",
      "documentName": "Project_Plan.pdf",
      "pageStart": 3,
      "pageEnd": 4,
      "chunkIndex": 2,
      "source": "local"
    }
  ]
}
```
When insufficient context is found in the documents:
```json
{
  "status": "no_context",
  "answer": "I couldn't find enough information in your documents to answer that.",
  "sources": []
}
```
**Error Responses**:
- `400 Bad Request`: `{"message": "question and memSpaceId are required"}`
- `403 Forbidden`: `{"message": "You do not have access to this MemSpace"}`
- `503 Service Unavailable`: `{"message": "LLM provider is currently unavailable"}` (returned when LLM is offline/unconfigured; never hallucinates an answer)

---

### `GET /api/system/llm` `[IMPLEMENTED + CONNECTED]`
**Purpose**: Returns safe configuration status for the active LLM provider without exposing secrets.
**Authentication**: Required (JWT user token).
**Success Response (200 OK)**:
```json
{
  "provider": "local",
  "model": "gpt-oss:20b"
}
```
*(or `{"provider": "openai", "model": "gpt-4o"}`)*
**Error Response (503 Service Unavailable)**: `{"message": "LLM provider is not configured"}`

---

### `POST /retrieve/documents` (Flask AI Service) `[IMPLEMENTED + CONNECTED]`
**Purpose**: Service-to-service internal semantic retrieval from Milvus Lite.
**Port**: `6001` (Flask service).
**Authentication**: Required (`X-Service-Key` matching `SERVICE_API_KEY`).
**Request Body**:
```json
{
  "query": "project deliverables",
  "user_id": "user_123",
  "mem_space_id": "space_456",
  "limit": 8
}
```
**Success Response (200 OK)**:
```json
{
  "results": [
    {
      "document_id": "64b8f0c9e123456789abcde0",
      "document_name": "Project_Plan.pdf",
      "chunk_index": 2,
      "page_start": 3,
      "page_end": 4,
      "text": "The primary deliverables include...",
      "source": "local",
      "score": 0.85
    }
  ]
}
```

---

### `GET /api/documents` `[IMPLEMENTED + CONNECTED]`
**Query parameters**: `memSpaceId` (required).
**Returns**: Array of persistent `Document` metadata records belonging to the user and MemSpace.

### `GET /api/documents/:id` `[IMPLEMENTED + CONNECTED]`
**Path parameter**: `id` (Document ObjectId).
**Returns**: Single `Document` metadata record.

### `POST /api/documents/:id/retry` `[IMPLEMENTED + CONNECTED]`
**Path parameter**: `id` (Document ObjectId).
**Purpose**: Re-enqueues document processing. Allowed if status is `failed`, `uploaded`, or `processing` for longer than 5 minutes (stale threshold). Atomic locking prevents duplicate simultaneous execution.
**Returns (202 Accepted)**: `{ "message": "Document retry started", "documentId": "..." }`.

### `DELETE /api/documents/:id` `[IMPLEMENTED + CONNECTED]`
**Path parameter**: `id` (Document ObjectId).
**Purpose**: Deletes the document record from MongoDB, purges its vector embeddings from Milvus Lite, removes the raw asset from Cloudinary, and unlinks it from the parent memory.
**Returns (200 OK)**: `{ "message": "Document deleted successfully", "documentId": "..." }`.

### `PUT /api/internal/documents/:id/status` `[IMPLEMENTED + CONNECTED]`
**Authentication**: Service key required (`protectService`).
**Purpose**: Updates extraction, chunking, OCR, and embedding status from Celery workers.

### `POST /delete/document` (Internal AI Service, port 6001) `[IMPLEMENTED + CONNECTED]`
**Authentication**: Service key required (`X-Service-Key`).
**Payload**: `{ "document_id": "..." }`.
**Purpose**: Purges all vectors belonging to `document_id` from the Milvus Lite `document_chunks` collection.
