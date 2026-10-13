# 05 · Target-Aware GraphRAG Pipeline

**Status**: IMPLEMENTED & VERIFIED
**Diagram Reference**: [05_Target_Aware_GraphRAG.svg](./05_Target_Aware_GraphRAG.svg)
**Description**: Complete target resolution, multi-factor evidence scoring, category tier floors, and MMR diversity selection

---

## 1. Visual Architecture Diagram

![05 · Target-Aware GraphRAG Pipeline](./05_Target_Aware_GraphRAG.svg)

---

## 2. Mermaid Diagram Specification

```mermaid
flowchart TD
    Query["User Query: 'Photos of me and my sister'"] --> Resolver["Target Resolver (server/services/targetResolver.js)"]
    Resolver --> TargetCtx["TargetContext: mode=RELATIONSHIP, targets=[Me, Sister]"]

    subgraph MultiSourceRetrieval["Multi-Source Candidate Gathering"]
        TargetCtx --> EntityProv["EntityRetrievalProvider (MongoDB Person & Clusters)"]
        TargetCtx --> GraphProv["GraphRetrievalProvider (Neo4j AuraDB / Fallback)"]
        TargetCtx --> ImageProv["ImageRetrievalProvider (Milvus / Metadata)"]
    end

    EntityProv & GraphProv & ImageProv --> Fusion["Candidate Fusion (Deduplicate & Merge Evidence)"]

    subgraph ScoringEngine["Relevance Scoring (server/services/relevanceScorer.js)"]
        Fusion --> EvidenceCalc["Compute Explainable Evidence:
• targetAPresence (0.15) & targetBPresence (0.15)
• coPresence (0.30): Both in exact same photo
• sharedEvent (0.15): Both in same memory event
• relationshipStrength (0.10): Graph connection
• faceProximity (0.05): Touching / adjacent faces
• semanticRelevance (0.05) & aestheticScore (0.05)"]
        EvidenceCalc --> CategoryTier["Apply Category Floor Tiers:
• DIRECT_SHARED (Floor 0.70)
• SHARED_EVENT (Floor 0.50)
• TARGET_CONTEXT (Floor 0.30)
• INDIVIDUAL_CONTEXT (Floor 0.15)
• UNRELATED (Floor 0.00, dampened x0.1)"]
    end

    CategoryTier --> Selector["Context Selection (Diversity & MMR):
• 15s Temporal burst suppression per album
• Event diversity caps (max 2 per event)
• MMR diversity selection (lambda=0.65)"]

    Selector --> GroundedContext["Grounded Target Context Output"]
    GroundedContext --> Downstream["LLM Answer Synthesis / Video Journal Generation"]

```

---

## 3. Architectural Explanation & Implementation Grounding

### Target-Aware GraphRAG Core Mechanics
- **Target Resolution**: Detects self references ('me', 'myself', 'I'), explicit person names ('Tulasi', 'Surya'), and relation terms ('sister', 'brother', 'mom', 'dad') with canonical synonym expansion.
- **Relational Evidence Separation**: Does NOT naively calculate `score(A) + score(B)`. Dyadic relationship relevance is driven by direct co-presence in the same media item, face proximity, and graph relationship edge strength.
- **Category Floors**: Ensures strict mathematical separation between candidates where both targets are together (`DIRECT_SHARED` >= 0.70) versus candidates where only one person is present (`INDIVIDUAL_CONTEXT` >= 0.15).
- **Diversity Selection**: Applies temporal burst suppression (15-second window per album) and Maximal Marginal Relevance (MMR) to prevent 10 near-identical photos from crowding out other memories.
