# 08 · Ask-to-Journal Flow

**Status**: IMPLEMENTED & VERIFIED
**Diagram Reference**: [08_Ask_to_Journal.svg](./08_Ask_to_Journal.svg)
**Description**: End-to-end transition from conversational Q&A to durable video journal creation and playback

---

## 1. Visual Architecture Diagram

![08 · Ask-to-Journal Flow](./08_Ask_to_Journal.svg)

---

## 2. Mermaid Diagram Specification

```mermaid
flowchart LR
    AskQuery["User Question in Ask UI"] --> RetrievedMemories["Retrieved Grounded Memories"]
    RetrievedMemories --> SourcePicker["User Adjusts / Confirms Sources (Source Picker Modal)"]
    SourcePicker --> CreateAction["Click 'Create Video Journal'"]

    CreateAction --> ExpressJournal["Express POST /api/video-journals
• Stores Journal (status: generating)
• Sets sourceConversationId
• Sets memoryIds array"]

    ExpressJournal --> FlaskTrigger["Flask Trigger Service
POST /trigger/video-journal"]

    FlaskTrigger --> CeleryTask["Celery Task: generate_video_journal"]

    CeleryTask --> Composer["Video Composer Assembles 1080p MP4"]
    Composer --> StatusFile["Writes status_{taskId}.json"]

    StatusFile --> StatusPoll["Client / Server Polls Status"]
    StatusPoll --> JournalReady["Journal Updated (status: ready, output.url)"]
    JournalReady --> Watch["Watch in Journals Page with Signed Streaming"]

```

---

## 3. Architectural Explanation & Implementation Grounding

### Ask-to-Journal Bridge
- **Direct Traceability**: The resulting `Journal` document permanently references `sourceConversationId`, providing full provenance of the dialogue that triggered video generation.
- **Memory Association**: Durably stores `memoryIds` before dispatching the asynchronous task to ensure data consistency.
- **Authorized Sources**: Users can select both their own memories and shared memories from accepted friends (verified via `areFriends` checks).
