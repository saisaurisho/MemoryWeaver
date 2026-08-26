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
