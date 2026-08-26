# MemoryWeaver Development Rules

## Purpose

These rules govern changes made to MemoryWeaver, especially by AI coding agents.

The goal is to improve the product without repeatedly rebuilding existing systems or introducing inconsistent implementations.

---

## 1. Inspect Before Changing

Before modifying a feature:

1. Find the current component.
2. Find its styles.
3. Find its state/context.
4. Find its API/service calls.
5. Find its backend route/model if the change is functional.
6. Identify what already works.
7. Change only what is necessary.

Never assume a feature is missing simply because it is not visible in one component.

---

## 2. Do Not Rebuild Working Features

The following are known working/established areas and should be preserved:

- Media previews
- Memory covers
- One-step Create Memory flow
- Search / `Ctrl + K`
- MemSpace behavior
- Existing API integration
- Existing navigation

If a visual improvement is requested, modify the presentation before replacing the underlying implementation.

---

## 3. No Duplicate Systems

Before adding:
- Toast
- Modal
- Search
- Memory card
- Empty state
- API function
- Context
- Upload flow

search for an existing implementation.

Extend or reuse it where possible.

---

## 4. No Fake Data

Never create fake:
- memories
- people
- places
- statistics
- API responses
- search results
- relationship states

Mock data is acceptable only in an explicitly isolated development/test environment.

---

## 5. Follow the Design System

Use `DESIGN_RULES.md` as the visual source of truth.

Do not:
- introduce unrelated color palettes
- use generic browser styling
- add random component libraries
- create a second visual language
- replace the approved background without instruction

---

## 6. UI State Completeness

For data-driven UI, consider:

- Loading
- Populated
- Empty
- Error
- Retry
- Disabled
- Success

Do not implement only the happy path.

---

## 7. Mutations Need Feedback

Meaningful mutations should provide:
- loading state
- success/error handling
- visible UI update
- global toast

Examples:
- create
- edit
- delete
- archive
- restore
- upload
- cover change
- relationship action
- settings update

---

## 8. Destructive Actions

Destructive actions require confirmation.

Correct:

```text
Delete
 ↓
Confirm
 ↓
API
 ↓
Success
 ↓
Toast
```

Never rely only on a toast to protect destructive actions.

---

## 9. API Layer

Keep backend communication in the existing API/service architecture.

Avoid scattering fetch/axios calls across presentation components if the project already provides a service layer.

---

## 10. State Management

Use the existing context/state architecture where appropriate.

Do not create a second source of truth for:
- MemSpaces
- Memories
- Authentication
- Notifications
- Search

---

## 11. Error Handling

Never expose:
- stack traces
- raw server exceptions
- internal database errors

Convert failures into useful user-facing messages.

Example:

`Couldn't delete memory`

instead of:

`MongoServerError: ...`

---

## 12. Responsive Development

Every UI change should be checked at:
- desktop
- tablet
- mobile

Never solve layout issues with arbitrary scaling hacks.

---

## 13. Accessibility

Maintain:
- keyboard navigation
- visible focus
- accessible labels
- logical tab order
- Escape handling for overlays
- reduced-motion support where practical

---

## 14. Performance

Prefer:
- existing dependencies
- existing API calls
- memoization only where useful
- lazy loading where justified
- optimized images
- limited animation

Do not add a dependency for a problem that can be solved cleanly with existing project tooling.

---

## 15. Scope Control

When asked to modify one feature:

- do not redesign unrelated pages
- do not refactor the entire application
- do not change the backend unless required
- do not change database models unless required

Keep changes focused.

---

## 16. After Every Significant Change

Verify:

- Existing functionality still works.
- No console errors were introduced.
- No broken imports.
- No duplicate API requests were introduced.
- No responsive overflow exists.
- Loading/empty/error states still work.
- Relevant toast feedback works.
- Existing navigation works.

---

## 17. AI Agent Rule

When an AI coding agent is uncertain:

**inspect the repository first.**

Do not guess:
- endpoint names
- model fields
- component names
- context APIs
- existing feature behavior
- authentication behavior

The source code is authoritative for implementation details.

---

## 18. Documentation Rule

When a meaningful architectural or UX decision changes:

Update the relevant documentation:

- Visual change → `DESIGN_RULES.md`
- UI behavior → `README_UI_UX.md`
- Feature added/removed → `FEATURES.md`
- Architecture change → `ARCHITECTURE.md`
- API change → `API_REFERENCE.md`
- Data-model change → `DATA_MODEL.md`
- Coding/process rule → `DEVELOPMENT_RULES.md`

Keep documentation aligned with the actual implementation.
