# 02 · User Flow & Experience Journey

**Status**: IMPLEMENTED & VERIFIED
**Diagram Reference**: [02_User_Flow.svg](./02_User_Flow.svg)
**Description**: User navigation paths across core functional domains and conversational journal creation

---

## 1. Visual Architecture Diagram

![02 · User Flow & Experience Journey](./02_User_Flow.svg)

---

## 2. Mermaid Diagram Specification

```mermaid
flowchart LR
    Landing["1. Landing / Auth"] --> Dashboard["2. Dashboard"]
    Dashboard --> Memories["3. Memories & Docs"]
    Dashboard --> Entities["4. People / Places / Timeline"]
    Dashboard --> Ask["5. Ask MemoryWeaver"]

    Memories -->|Upload Photos/Videos/PDFs| Dashboard
    Entities -->|Explore Clusters & Geo| Dashboard

    Ask -->|Ask Query| Retrieved["Retrieved Grounded Answers"]
    Retrieved -->|Select Sources| CreateJournal["6. Create Video Journal"]
    CreateJournal -->|Async Synthesis| Journals["7. Journals Page & Player"]
    Journals -->|Watch 1080p MP4| Player["Signed Streaming Video Player"]

```

---

## 3. Architectural Explanation & Implementation Grounding

### User Experience Flow
1. **Landing / Login**: Authenticates via JWT or Google OAuth, establishing `userId` and initial `memSpaceId`.
2. **Dashboard**: Central command hub displaying recent memories, storage stats, and quick-action shortcuts.
3. **Memories & Documents**: Comprehensive catalog supporting multi-asset upload, processing status monitoring, and detail exploration.
4. **People, Places, Timeline**: Entity recognition surfaces showing identified faces, geographic map spots, and chronological feeds.
5. **Ask MemoryWeaver**: Conversational interface enabling natural language memory discovery with contextual query inheritance.
6. **Create Video Journal**: One-click action bridging conversational results to durable video journal creation with source selection.
7. **Journals Page & Player**: Catalog of generated video journals with background polling and HTML5 byte-range video streaming.
