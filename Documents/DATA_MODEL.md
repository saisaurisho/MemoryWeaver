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
