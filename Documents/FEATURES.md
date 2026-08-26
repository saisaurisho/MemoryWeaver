# MemoryWeaver Features

## Purpose

This is the feature inventory for MemoryWeaver.

Use it before implementing a new feature so existing functionality is not accidentally duplicated or rebuilt.

> Features explicitly marked as working are based on the current project context. Features whose exact backend implementation is not documented should be verified in the codebase before modification.

---

## 1. Dashboard

### Current experience
- Primary Add Memory / Create Memory CTA
- Stories / In Progress section
- Overview/statistics section
- Recent Memories section

### UI rules
- Stories/In Progress appears to the left of Overview when side-by-side.
- Stories gets the larger visual footprint.
- Statistics remain secondary.
- Recent Memories has both populated and empty states.

---

## 2. Memories

### Current capabilities / requirements
- Memory grid/list presentation
- Search
- Filtering
- Memory cover functionality
- Media previews
- Favorite behavior
- Memory actions
- Delete flow
- Archive/related contextual actions where supported

### Important
Memory covers and previews are already working.

Do not rebuild these systems simply to change their appearance.

---

## 3. Create Memory

The current design uses a single clear creation flow.

It includes:
- Memory information
- Media selection/upload
- Media previews
- Cover selection
- Creation

### Required UX
- Prevent duplicate submissions
- Show loading state
- Show success/error feedback
- Update visible UI after successful creation

---

## 4. Uploads

Current UX direction:
- Real previews
- Upload progress
- Per-file state where supported
- Retry failed files
- Avoid restarting the whole upload because one file failed

Do not introduce a second upload wizard.

---

## 5. Search

Global search:
- Opens from the search bar
- Opens with `Ctrl + K`
- Searches relevant MemoryWeaver entities
- Displays grouped results
- Supports empty/loading/no-results states

Expected groups include:
- Memories
- Places
- People

---

## 6. People

People are a core MemoryWeaver entity.

Expected UI includes:
- Compact people result rows
- Avatar/profile fallback
- Relationship state
- Relevant relationship actions where supported

Never show broken profile-image icons when a fallback can be rendered.

---

## 7. Places

Places are a core MemoryWeaver entity.

Expected UI includes:
- Place discovery/listing
- Association with memories
- Search result representation
- Relevant place actions where supported

---

## 8. MemSpaces

MemSpaces provide a meaningful data boundary.

The active MemSpace affects relevant:
- Memories
- People
- Places
- Stories
- Search
- Statistics
- Dashboard content

---

## 9. Toast Notifications

Global toast feedback is required for meaningful mutations.

Examples:
- Memory created successfully
- Memory deleted successfully
- Memory updated successfully
- Cover updated
- Memory archived
- Upload failed
- Profile updated
- Friend request sent

Toasts should be small and positioned bottom-right on desktop.

---

## 10. Empty States

Data-driven sections should support intentional empty states.

Important current requirement:
- Recent Memories must have an empty state.
- Stories/In Progress must have an empty state.
- Memories page must have an empty state.

---

## 11. Loading / Error States

Data-driven components should support:
- Loading
- Error
- Retry
- Populated
- Empty

Do not use blank content while data is unavailable.

---

## 12. Existing Functionality That Must Not Be Rebuilt Unnecessarily

- Media previews
- Memory covers
- One-step Create Memory flow
- Search / `Ctrl + K`
- Existing API/data integration
- MemSpace switching
- Existing navigation

Before changing any of these, inspect the current implementation first.
