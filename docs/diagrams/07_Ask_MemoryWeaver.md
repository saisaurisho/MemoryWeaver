# 07 · Ask MemoryWeaver Workflow

**Status**: IMPLEMENTED & VERIFIED
**Diagram Reference**: [07_Ask_MemoryWeaver.svg](./07_Ask_MemoryWeaver.svg)
**Description**: Conversational retrieval, multi-turn context persistence, grounded LLM reasoning, and signed media delivery

---

## 1. Visual Architecture Diagram

![07 · Ask MemoryWeaver Workflow](./07_Ask_MemoryWeaver.svg)

---

## 2. Mermaid Diagram Specification

```mermaid
flowchart TD
    User["User in Web App"] -->|Submits Query| AskPage["AskMemoryWeaverPage.jsx"]
    AskPage -->|POST /api/ask/conversations/:id/messages| AskRoute["server/routes/ask.js"]

    subgraph Persistence["Conversation State Management"]
        AskRoute --> FindConv["Find AskConversation (Scoped to memSpaceId)"]
        FindConv --> LoadRecent["Load Recent Messages (Chronological Context)"]
        LoadRecent --> ResolvePronouns["resolveContextualQuery (Inherits Active Targets & Resolves Pronouns)"]
    end

    ResolvePronouns --> QueryRefine["Query Refinement (llmProvider.refineQuery)"]
    QueryRefine --> UnifiedRet["retrieveMemoryContext (Target-Aware & Vector)"]

    subgraph Grounding["Grounded Answer Synthesis"]
        UnifiedRet --> CheckCtx{"Context Found?"}
        CheckCtx -->|No| NoCtxResp["Clean 'Not Enough Info' Response"]
        CheckCtx -->|Yes| PromptBuilder["buildUnifiedContext (Zero-Hallucination Prompt)"]
        PromptBuilder --> LLMEngine["LLM Provider (OpenAI GPT-4o / Ollama)"]
    end

    LLMEngine --> SignMedia["signMediaItem (Cloudinary 24h Signed Token Generation)"]
    SignMedia --> SaveMsg["Persist AskMessage (role: assistant, sources, targetContext)"]
    SaveMsg --> UIResponse["Stream Response with Signed Photo Cards & Action Buttons"]

```

---

## 3. Architectural Explanation & Implementation Grounding

### Ask MemoryWeaver Implementation
- **Zero Engineering Jargon in UI**: Internal concepts like 'GraphRAG pipeline', 'candidate fusion', and 'relevance score' are never shown to end users.
- **Contextual Query Inheritance**: Multi-turn resolution remembers the active target across subsequent questions (e.g., Q1: 'Show me photos of my sister' -> Q2: 'Where were we?').
- **Media Card Security**: Cloudinary URLs included in source cards are generated with private HMAC signatures valid for 24 hours.
