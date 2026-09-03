# MemoryWeaver Architecture

## Purpose

This document explains how MemoryWeaver is structured and where new functionality should live.

> This document describes the architecture supported by the currently available project documentation. It does not invent implementation details that have not been documented.

---

## 1. High-Level Architecture

MemoryWeaver follows a frontend/backend/data architecture:

```text
React Frontend
    ↓
Pages / Components
    ↓
Context / State
    ↓
API / Service Layer
    ↓
Express Backend
    ↓
MongoDB / Persistent Data
```

The frontend owns presentation and interaction.
The API/service layer owns communication with the backend.
The backend owns business operations and persistence.

---

## 2. Frontend Responsibilities

Frontend responsibilities include:

- Rendering pages
- Rendering reusable components
- Managing local UI state
- Managing active MemSpace state
- Handling forms
- Showing loading/empty/error states
- Showing toast feedback
- Calling API/service functions
- Updating visible UI after successful mutations

Avoid putting backend/database logic directly inside presentation components.

---

## 3. Backend Responsibilities

The backend is responsible for:

- Authentication/authorization
- Request validation
- Business logic
- CRUD operations
- Data persistence
- Returning useful success/error responses

Frontend code should not bypass the API layer to implement backend behavior.

---

## 4. Data Flow

Typical read:

```text
Page
 ↓
Reusable component / Context
 ↓
API service
 ↓
Express route/controller
 ↓
Database
 ↓
Response
 ↓
Context/state update
 ↓
UI
```

Typical mutation:

```text
User action
 ↓
Component handler
 ↓
API service
 ↓
Backend mutation
 ↓
Success/error response
 ↓
Update state/UI
 ↓
Toast feedback
```

---

## 5. MemSpace Boundary

The active MemSpace is a real data boundary.

When the active MemSpace changes, all relevant data views must update consistently:

- Dashboard
- Memories
- Timeline
- People
- Places
- Search
- Statistics
- Stories
- Related data

Never visually switch the MemSpace name while continuing to display data belonging to another MemSpace.

---

## 6. Reuse Rule

Before creating a new component, hook, context, utility, or API function:

1. Search the existing project.
2. Identify whether equivalent functionality already exists.
3. Reuse it where appropriate.
4. Extend it if the new requirement is compatible.
5. Only create a new implementation when there is a genuine architectural need.

This is especially important for:

- Memory cards
- Toasts
- Modals
- Empty states
- Search
- API functions
- MemSpace state

---

## 7. Mutation Feedback

Important mutations should follow:

```text
Action
 ↓
API request
 ↓
Success
 ↓
Update UI
 ↓
Global toast
```

Failure:

```text
Action
 ↓
API request
 ↓
Error
 ↓
Keep consistent UI state
 ↓
Error toast
```

Destructive actions additionally require confirmation before the mutation.

---

## 8. Create Memory Architecture

The Create Memory flow intentionally remains a single clear flow.

Do not split it into an unnecessary multi-step wizard.

The flow includes:

- Memory details
- Media upload/import
- Real media previews
- Cover selection
- Creation

Upload progress, retries, drafts, and loading states should extend the existing implementation rather than create a second upload architecture.

---

## 9. Search Architecture

Global search is opened through:

- Search-bar interaction
- `Ctrl + K`

Search should use the existing API/data layer and render compact grouped results.

Do not implement a separate database/search source solely for the UI.

---

## 10. Global UI Infrastructure

The following should be reusable/global rather than independently implemented on every page:

- Toast notifications
- Modal behavior
- Empty states
- Loading states
- Error states
- Buttons
- Inputs
- Memory cards
- Search result rows

---

## 11. Change Safety

When modifying the application:

- Do not replace working functionality unnecessarily.
- Do not create duplicate flows.
- Do not introduce fake backend data.
- Do not modify unrelated features.
- Test the affected flow after changes.
- Verify existing navigation and API behavior still works.

---

## 12. Architecture Decision Rule

When uncertain where code belongs:

**Presentation problem → Component**

**Page-level coordination → Page/container**

**Shared UI state → Context/state layer**

**Backend communication → API/service layer**

**Business/data operation → Backend**

**Visual consistency → Design system/shared component**

**One-off local interaction → Local component state**

Keep responsibilities clear.
# Document Pipeline UI

Documents are surfaced inside the existing Memories experience. A persistent local document is currently represented by a document media item on a `Memory` and uses the existing `/api/memories/upload` or `/api/memories/:id/media` upload path. This keeps local uploads on the same backend ingestion path as other memory media.

Entry points:

- Memories -> Documents filter -> Add Document creates a persistent memory containing the uploaded document.
- Memory Detail -> Add More Media -> Add Document attaches a persistent document to that memory.
- Ask MemoryWeaver -> Attach Document provides the shared source picker. Saving uses the persistent memory upload path; temporary processing remains deferred because no temporary document/RAG contract exists.

The reusable `DocumentSourcePicker` distinguishes device upload from Google Drive. When `VITE_GOOGLE_CLIENT_ID` is configured, it requests Drive read consent, lists only supported document types, exports native Google Docs/Sheets/Slides to supported formats, and sends the resulting file through the same upload endpoint with Drive provenance. Google Photos remains a photo/video source.

The current UI prefers dedicated document records and merges legacy media-derived records until migration is complete. Documents have a separate Celery entry point (`tasks.document_tasks.process_document`) and a service-authenticated status callback (`PUT /api/internal/documents/:id/status`).

Implementation status across the document architecture:
- Text extraction (PyPDF2, python-docx, python-pptx, openpyxl, txt, csv) `[IMPLEMENTED + CONNECTED]`
- Scanned PDF detection, PyMuPDF page rendering, and PaddleOCR text extraction `[IMPLEMENTED + CONNECTED]`
- Normalization and page-aware chunking `[IMPLEMENTED + CONNECTED]`
- Dense text embeddings via `all-MiniLM-L6-v2` (384d) `[IMPLEMENTED + CONNECTED]`
- Idempotent Milvus Lite vector store (`document_chunks` collection) with pre-upsert vector deletion `[IMPLEMENTED + CONNECTED]`
- Vector lifecycle synchronization (automatic Milvus vector cleanup on document/memory deletion) `[IMPLEMENTED + CONNECTED]`
- Internal AI semantic retrieval endpoint (`POST /retrieve/documents`) with pushed-down `document_id` filter `[IMPLEMENTED + CONNECTED]`
- Document-grounded Ask MemoryWeaver flow (`POST /api/ask`) with verified ownership and honest no_context responses `[IMPLEMENTED + CONNECTED]`
- Stale-processing recovery on `POST /api/documents/:id/retry` with 5-minute atomic lock window `[IMPLEMENTED + CONNECTED]`
- Cloudinary raw document asset lifecycle cleanup (`resource_type: "raw"`) `[IMPLEMENTED + CONNECTED]`
- Swappable LLM provider abstraction (`server/services/llmProvider.js`) supporting OpenAI and local Ollama `[IMPLEMENTED + CONNECTED]`
- Temporary/ephemeral Ask document ingestion and cleanup without saving to a memory `[PLANNED / FUTURE]`
- In-model synthetic citation generation (citation metadata is currently generated authoritatively by the application from retrieved chunks) `[PLANNED / FUTURE]`
- In-browser document visual rendering previews `[PLANNED / FUTURE]`
