# 06 · Unified Retrieval Orchestration

**Status**: IMPLEMENTED & VERIFIED
**Diagram Reference**: [06_Unified_Retrieval.svg](./06_Unified_Retrieval.svg)
**Description**: Coordination across dense vectors, graph nodes, and structured models with provenance tracking

---

## 1. Visual Architecture Diagram

![06 · Unified Retrieval Orchestration](./06_Unified_Retrieval.svg)

---

## 2. Mermaid Diagram Specification

```mermaid
flowchart TD
    UserQuery["User Query + Scoped Context (userId, memSpaceId)"] --> Orchestrator["Unified Retrieval Orchestrator (server/services/unifiedRetrieval.js)"]

    subgraph ProviderLayer["Modality & Store Providers"]
        Orchestrator --> P1["DocumentRetrievalProvider (Milvus Lite 384d Dense)"]
        Orchestrator --> P2["ImageRetrievalProvider (CLIP & Visual Concepts)"]
        Orchestrator --> P3["EntityRetrievalProvider (MongoDB Person & SharedMemories)"]
        Orchestrator --> P4["PlaceRetrievalProvider (Place Entities & Geo Spots)"]
        Orchestrator --> P5["MemoryStructuredProvider (Dates, Tags, Titles)"]
        Orchestrator --> P6["GraphRetrievalProvider (Neo4j AuraDB & Fallback)"]
    end

    P1 & P2 & P3 & P4 & P5 & P6 --> Settle["Promise.allSettled Aggregation"]
    Settle --> CandidateFusion["Candidate Fusion & Canonical Deduplication (By mediaId / memoryId)"]

    CandidateFusion --> TargetCheck{"Has Resolved Targets?"}

    subgraph TargetBranch["Target-Aware Branch"]
        TargetCheck -->|Yes| TargetScorer["Relevance Scorer (Multi-Factor Evidence)"]
        TargetScorer --> TargetSelector["Target Context Selector (MMR & Event Caps)"]
        TargetSelector --> TargetContract["Grounded Target Context Contract"]
    end

    subgraph StandardBranch["Standard Prioritized Branch"]
        TargetCheck -->|No| PrioritySort["Priority Weight Sort:
1. entity_match (weight: 4)
2. semantic_vector (weight: 3)
3. temporal_filter (weight: 2)
4. text_keyword (weight: 1)"]
        PrioritySort --> SliceTopK["Slice Top-K Results"]
    end

    TargetContract & SliceTopK --> UnifiedOutput["Unified Context Contract (matchTypes, snippets, provenance)"]

```

---

## 3. Architectural Explanation & Implementation Grounding

### Unified Retrieval Architecture
- **Provider Aggregation**: Distributes queries concurrently using `Promise.allSettled`, so that a transient failure in one provider (e.g. paused Neo4j instance) does not crash the entire retrieval pipeline.
- **Candidate Fusion**: Aggregates metadata from multiple providers for the same canonical media ID (merging tags, identified people, captions, and graph evidence).
- **Provenance Preservation**: Every candidate retains its explicit `matchType` (`entity_match`, `semantic_vector`, `temporal_filter`, `text_keyword`, `structured_filter`).
