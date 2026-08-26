# MemoryWeaver API Reference

## Purpose

This document is the API documentation template/source of truth for frontend/backend integration.

IMPORTANT:

The currently available project documentation does not contain a complete authoritative list of route paths, HTTP methods, request schemas, or response schemas.

Therefore, **do not invent endpoint names or payloads** in this file.

The actual repository/server implementation must be inspected before filling in undocumented endpoints.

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
