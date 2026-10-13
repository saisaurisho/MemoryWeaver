# 13 · Journal Lifecycle State Machine

**Status**: IMPLEMENTED & VERIFIED
**Diagram Reference**: [13_Journal_Lifecycle.svg](./13_Journal_Lifecycle.svg)
**Description**: Lifecycle states, polling transitions, failure recovery, and source preservation during deletion

---

## 1. Visual Architecture Diagram

![13 · Journal Lifecycle State Machine](./13_Journal_Lifecycle.svg)

---

## 2. Mermaid Diagram Specification

```mermaid
stateDiagram-v2
    [*] --> Draft : User selects prompt & source memories
    Draft --> Generating : Express creates Journal record & dispatches Celery task

    Generating --> Generating : Client polls /api/video-journals/:taskId/status (every 6s)

    Generating --> Ready : status_task.json reports completed & MP4 file verified
    Generating --> Failed : Task throws error OR reports insufficient_data

    Failed --> Generating : User modifies prompt / sources and clicks Retry

    Ready --> Deleted : User clicks Delete (Journal doc removed, sources preserved)
    Failed --> Deleted : User dismisses / deletes failed journal

    Deleted --> [*]

```

---

## 3. Architectural Explanation & Implementation Grounding

### Journal State Management
- **Draft**: Ephemeral client-side configuration state where candidate memories are toggled.
- **Generating**: Durable Mongoose document created with `status: 'generating'`, `output.taskId` registered, and `memoryIds` durably persisted.
- **Ready**: Video verified playable on disk; status transitions to `'ready'` with duration and byte size recorded.
- **Failed**: Celery writes a structured JSON error; Express updates status to `'failed'` with clean user diagnostics.
- **Source Preservation**: Deleting a journal removes only the generated record and video asset; underlying source memories are never deleted.
