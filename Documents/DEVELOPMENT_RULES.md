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
- Utility functions
- Constants (extension lists, configuration values)

search for an existing implementation.

Extend or reuse it where possible.

**Specific anti-patterns to avoid:**
- Defining the same constants (e.g., `DOCUMENT_EXTENSIONS`) in multiple files
- Creating duplicate utility functions (e.g., date formatting, media type detection)
- Implementing similar logic in both client and server without a shared approach
- Writing custom implementations when existing utilities serve the same purpose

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

## 19. Unified Retrieval & Provider Architecture

When adding or modifying search, query answering, or RAG functionality:
- **Extend the Orchestrator**: Do not write independent one-off retrieval scripts in controllers. Add or extend providers in `server/services/providers/` conforming to `UnifiedRetrievalOrchestrator`.
- **Preserve Provenance**: Every retrieved candidate item MUST supply a canonical `id`, `matchType` (`entity_match`, `semantic_vector`, `temporal_filter`, `text_keyword`), and numerical `score`.
- **Maintain Deterministic Priority**: Entity relationships and verified vector embeddings take precedence over generic text heuristics.

---

## 20. Vector Store & Lifecycle Synchronization

Vector embeddings in Milvus Lite (`document_chunks` collection) must remain synchronized with MongoDB and Cloudinary:
- **Pre-Upsert Vector Deletion**: Re-indexing an asset must delete old vectors before upserting new ones to prevent duplicate vector entries.
- **Cascading Deletion**: Any route deleting a `Memory` or `Document` MUST invoke vector purge (`POST /delete/document` on AI service port 6001) and delete raw assets from Cloudinary.
- **Zero Orphan Vectors**: Never delete a database record while leaving orphan vectors in Milvus Lite.

---

## 21. AI Workers, Idempotency & Recovery

- **Client Idempotency**: All creation routes handling file ingestion must accept and enforce a unique `requestId` to prevent duplicate record insertion during network retries.
- **Stale Processing Recovery**: Long-running background worker tasks must implement an atomic locking threshold (5-minute window) so that failed or interrupted tasks can be retried safely via `/api/documents/:id/retry`.
- **Non-Blocking Execution**: Heavy perception models (OCR, Florence-2, InsightFace, MiniLM) must always run asynchronously in Celery workers, never blocking the Express event loop.

---

## 22. LLM Provider Integrity & Zero Hallucination

- **Strict Grounding**: Prompt templates must instruct the LLM to answer solely using the bounded evidence context provided by `buildUnifiedContext`.
- **Honest No-Context**: When retrieval returns no context, the backend must immediately return `{ "status": "no_context" }` without invoking the LLM.
- **Safe Provider Failover**: If the configured provider (OpenAI or Local Ollama) is unreachable, return a structured `503 Service Unavailable` error; never fabricate or simulate an answer.

---

## 23. Documentation Rule

When a meaningful architectural or UX decision changes:

Update the relevant documentation:

- Visual change → `DESIGN_RULES.md`
- UI behavior → `README_UI_UX.md`
- Feature added/removed → `FEATURES.md`
- Architecture change → `ARCHITECTURE.md`
- API change → `API_REFERENCE.md`
- Data-model change → `DATA_MODEL.md`
- Coding/process rule → `DEVELOPMENT_RULES.md`
- Future milestones → `RoadMap_Future.md`

Keep documentation aligned with the actual implementation.

---

## 24. Code Deduplication & Utility Management

### Shared Constants
- **Extension Lists**: Define file extension constants (e.g., `DOCUMENT_EXTENSIONS`, `IMAGE_EXTENSIONS`) once and export/import rather than redefining
- **Configuration Values**: Environment-specific values should have single sources of truth
- **Magic Numbers**: Replace repeated numeric values with named constants

### Client/Server Parity
- **Media Utilities**: Similar functions in `src/utils/media.js` and `server/utils/media.js` should be consolidated or explicitly versioned
- **Date Formatting**: Use consistent date formatting utilities across all components
- **Type Detection**: Standardize media type detection logic

### Utility Function Organization
- **Single Responsibility**: Each utility function should have one clear purpose
- **Named Exports**: Use named exports for better tree-shaking and explicit imports
- **Documentation**: Document utility functions with clear usage examples

### Anti-Patterns to Avoid
- Copying utility functions instead of importing from existing modules
- Defining the same constants in multiple files
- Creating component-specific versions of general utilities
- Duplicating validation logic across different layers

### Refactoring Guidelines
When identifying duplicated code:
1. Assess if the duplication serves different purposes (legitimate) vs. same purpose (refactor)
2. Extract common logic to shared utilities
3. Update all consumers to use the new shared implementation
4. Remove the duplicated code
5. Test to ensure no functional changes
6. Update relevant documentation

