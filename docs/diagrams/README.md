# MemoryWeaver Architecture Diagrams Suite

**Authoritative System Architecture & Visual Design Specifications**
**Version**: 2.0 (Synchronized with Current Codebase)
**Format**: Vector SVG + GitHub-Renderable Mermaid Markdown

---

## Diagram Index

| ID | Diagram Name | Implementation Status | Format Links |
|:---|:---|:---|:---|
| **01** | System Architecture | IMPLEMENTED | [Markdown](./01_System_Architecture.md) · [SVG](./01_System_Architecture.svg) |
| **02** | User Flow & Experience Journey | IMPLEMENTED | [Markdown](./02_User_Flow.md) · [SVG](./02_User_Flow.svg) |
| **03** | Memory Ingestion Pipeline | IMPLEMENTED | [Markdown](./03_Memory_Ingestion.md) · [SVG](./03_Memory_Ingestion.svg) |
| **04** | AI Processing Pipeline | IMPLEMENTED | [Markdown](./04_AI_Processing_Pipeline.md) · [SVG](./04_AI_Processing_Pipeline.svg) |
| **05** | Target-Aware GraphRAG Pipeline | IMPLEMENTED | [Markdown](./05_Target_Aware_GraphRAG.md) · [SVG](./05_Target_Aware_GraphRAG.svg) |
| **06** | Unified Retrieval Orchestration | IMPLEMENTED | [Markdown](./06_Unified_Retrieval.md) · [SVG](./06_Unified_Retrieval.svg) |
| **07** | Ask MemoryWeaver Workflow | IMPLEMENTED | [Markdown](./07_Ask_MemoryWeaver.md) · [SVG](./07_Ask_MemoryWeaver.svg) |
| **08** | Ask-to-Journal Flow | IMPLEMENTED | [Markdown](./08_Ask_to_Journal.md) · [SVG](./08_Ask_to_Journal.svg) |
| **09** | Video Journal Generation Pipeline | IMPLEMENTED | [Markdown](./09_Video_Journal_Generation.md) · [SVG](./09_Video_Journal_Generation.svg) |
| **10** | Logical Data Model & Knowledge Graph | IMPLEMENTED | [Markdown](./10_Data_Model.md) · [SVG](./10_Data_Model.svg) |
| **11** | Security & Tenant Isolation | IMPLEMENTED | [Markdown](./11_Security_Tenant_Isolation.md) · [SVG](./11_Security_Tenant_Isolation.svg) |
| **12** | Deployment Architecture | IMPLEMENTED | [Markdown](./12_Deployment_Architecture.md) · [SVG](./12_Deployment_Architecture.svg) |
| **13** | Journal Lifecycle State Machine | IMPLEMENTED | [Markdown](./13_Journal_Lifecycle.md) · [SVG](./13_Journal_Lifecycle.svg) |
| **14** | Document RAG Pipeline | IMPLEMENTED | [Markdown](./14_Document_RAG.md) · [SVG](./14_Document_RAG.svg) |

---

## Architectural Principles Preserved
1. **Source of Truth**: All diagrams depict verified code components rather than unverified roadmap features.
2. **Task Queue Accuracy**: Celery workers communicate over **Redis** (`redis://localhost:6379/0`). RabbitMQ is completely excluded.
3. **Target Resolution Fidelity**: Diagrams detail explicit `PERSON` and `RELATIONSHIP` modes, evidence features, and category floor tiers.
4. **Tenant Isolation**: Depicts strict multi-tenant scoping across MongoDB queries, Neo4j graph keys, and Milvus search expressions.
5. **Media Security**: Accurately reflects private authenticated Cloudinary uploads for new assets alongside grandfathered legacy assets.
