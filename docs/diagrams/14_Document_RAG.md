# 14 · Document RAG Pipeline

**Status**: IMPLEMENTED & VERIFIED
**Diagram Reference**: [14_Document_RAG.svg](./14_Document_RAG.svg)
**Description**: PDF ingestion, OCR extraction, semantic chunking, Milvus dense vector indexing, and page-level citations

---

## 1. Visual Architecture Diagram

![14 · Document RAG Pipeline](./14_Document_RAG.svg)

---

## 2. Mermaid Diagram Specification

```mermaid
flowchart TD
    Upload["PDF Upload (/api/documents/upload)"] --> SaveCloud["Save to Cloudinary (type: authenticated, resource_type: raw)"]
    SaveCloud --> CreateDoc["Create Document Record (status: uploaded)"]
    CreateDoc --> DispatchTask["Dispatch tasks.document_tasks.process_document"]

    subgraph CeleryDocPipeline["Celery Document Worker Pipeline"]
        DispatchTask --> ExtractText["Text Extraction (PyMuPDF)"]
        ExtractText --> ScanCheck{"Is Document Scanned?"}
        ScanCheck -->|Yes| PaddleOCR["Run PaddleOCR on Scanned Pages"]
        ScanCheck -->|No| StorePages["Save DocumentPage[] Records"]
        PaddleOCR --> StorePages

        StorePages --> Chunking["Semantic Chunking (~500 chars, 100 overlap)
Saves DocumentChunk[] with pageStart & pageEnd"]

        Chunking --> Embed["Sentence-Transformers (all-MiniLM-L6-v2, 384d)"]
        Embed --> MilvusIndex["Milvus Lite Indexing (Scalar fields: documentId, userId, memSpaceId)"]
    end

    MilvusIndex --> DocReady["Update Document (status: ready, chunkingStatus: complete)"]

    subgraph RetrievalFlow["Conversational Grounded Retrieval"]
        DocReady --> UserAsk["Query in Ask MemoryWeaver"]
        UserAsk --> DocProvider["DocumentRetrievalProvider (Python /retrieve/documents)"]
        DocProvider --> MilvusSearch["Milvus Vector Search (Scoped by memSpaceId)"]
        MilvusSearch --> GroundedPrompt["buildUnifiedContext (Attaches Document Snippets)"]
        GroundedPrompt --> LLMResponse["Grounded Response with Page Citations (e.g. 'Document.pdf, Pages 2-3')"]
    end

```

---

## 3. Architectural Explanation & Implementation Grounding

### Document RAG Implementation Truths
- **Page-Level Citations**: Supported and verified via `DocumentChunk.pageStart` and `DocumentChunk.pageEnd`.
- **No Fake Features**: Does NOT feature server-generated PDF thumbnails or in-place document replacement (these belong in Future Scope).
- **OCR Fallback**: Automatically identifies scanned document pages lacking selectable text streams and activates PaddleOCR.
