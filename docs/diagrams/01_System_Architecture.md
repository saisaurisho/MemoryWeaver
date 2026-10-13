# 01 · System Architecture

**Status**: IMPLEMENTED & VERIFIED
**Diagram Reference**: [01_System_Architecture.svg](./01_System_Architecture.svg)
**Description**: Multi-tier personal memory operating system with Redis-backed Celery async processing

---

## 1. Visual Architecture Diagram

![01 · System Architecture](./01_System_Architecture.svg)

---

## 2. Mermaid Diagram Specification

```mermaid
flowchart TB
    subgraph ClientLayer["Frontend Client (Port 5173)"]
        UI["React 19 + Vite SPA"]
        Contexts["Auth · MemSpace · Toast Contexts"]
        UI --> Contexts
    end

    subgraph BackendLayer["Express Backend API (Port 5000)"]
        Router["Express Router & Controllers"]
        AuthMiddleware["Tenant Middleware (userId + memSpaceId)"]
        Orchestrator["Unified Retrieval Orchestrator (6 Providers)"]
        TargetResolver["Target Resolver (Self / Person / Relationship)"]
        Scorer["Relevance Scorer (Evidence Features & Category Floors)"]
        LLM["LLM Provider (OpenAI / Local Ollama)"]
        SignedStream["Signed Media & Video Streaming Engine"]

        Router --> AuthMiddleware
        AuthMiddleware --> Orchestrator
        Orchestrator --> TargetResolver
        TargetResolver --> Scorer
        Orchestrator --> LLM
        Router --> SignedStream
    end

    subgraph StorageLayer["Data & Media Storage"]
        MongoDB[("MongoDB Atlas")]
        Cloudinary[("Cloudinary CDN (Authenticated Storage)")]
        Neo4j[("Neo4j AuraDB (Live Graph / Fallback)")]
    end

    subgraph AsyncTier["Asynchronous Processing Tier"]
        Trigger["Flask Trigger Service (Port 6001)"]
        Redis[("Redis Message Broker (Port 6379)")]
        CeleryWorkers["Celery AI Workers (Multi-Queue)"]
        Milvus[("Milvus Lite (384d Dense Vector Store)")]

        Trigger -->|X-Service-Key| Redis
        Redis -->|metadata / video queues| CeleryWorkers
        CeleryWorkers --> Milvus
    end

    Contexts -->|HTTPS / REST + JWT| Router
    Router -->|Mongoose| MongoDB
    Router -->|Cloudinary SDK / Signed URLs| Cloudinary
    Router -->|Graph Provider| Neo4j
    Router -->|Trigger API (Key Auth)| Trigger
    CeleryWorkers -->|Sync Metadata & Clusters| MongoDB
    CeleryWorkers -->|Graph Sync| Neo4j

```

---

## 3. Architectural Explanation & Implementation Grounding

### Architecture Overview
MemoryWeaver operates as an asynchronous, multi-tenant memory management and video synthesis platform.

#### Key Architectural Truths:
1. **Frontend**: React 19 + Vite SPA running on port 5173 with contextual state management (`AuthContext`, `MemSpaceContext`, `ToastContext`).
2. **Backend**: Node.js + Express API running on port 5000, enforcing strict tenant scoping by `(userId, memSpaceId)`.
3. **Database**: MongoDB Atlas via Mongoose as the primary store for users, spaces, memories, events, face clusters, documents, conversations, and journals.
4. **Task Queue & Broker**: Redis server running on port 6379 (`redis://localhost:6379/0`) backing Celery workers. **RabbitMQ is NOT used**.
5. **Trigger Service**: Lightweight Flask service on port 6001 mediating Express task dispatch and Python RAG retrieval.
6. **Graph Database**: Neo4j AuraDB for graph traversal, entity relationships, and co-presence modeling, with built-in fallback resilience when unconfigured or paused.
7. **Vector Database**: Milvus Lite storing 384-dimensional dense embeddings for semantic document search.
8. **Media Storage**: Cloudinary with private/authenticated storage for new media, signed URL delivery (24-hour expiry), and grandfathered legacy assets.
