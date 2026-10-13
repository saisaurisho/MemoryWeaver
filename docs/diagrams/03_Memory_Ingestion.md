# 03 · Memory Ingestion Pipeline

**Status**: IMPLEMENTED & VERIFIED
**Diagram Reference**: [03_Memory_Ingestion.svg](./03_Memory_Ingestion.svg)
**Description**: Synchronous intake, secure authenticated media upload, and asynchronous worker orchestration

---

## 1. Visual Architecture Diagram

![03 · Memory Ingestion Pipeline](./03_Memory_Ingestion.svg)

---

## 2. Mermaid Diagram Specification

```mermaid
flowchart TD
    Client["Client / Browser"] -->|1. POST /api/memories/upload| Express["Express Server"]
    Express -->|2. Validate Scope & Idempotency| IdempCheck{"requestId unique?"}
    IdempCheck -->|No / Retry| IdempErr["409 Conflict / Existing Doc"]
    IdempCheck -->|Yes| Cloudinary["3. Cloudinary Upload (type: authenticated)"]
    Cloudinary -->|4. Return publicId & metadata| MongoSave["5. Create Memory (status: Creating)"]
    MongoSave -->|6. POST /trigger/album| FlaskTrigger["Flask Trigger Service"]
    FlaskTrigger -->|7. Enqueue process_album| Redis["Redis Queue (metadata_extraction_queue)"]
    Redis -->|8. Consume Task| CeleryWorker["Celery AI Worker"]

    subgraph AIWorker["Asynchronous Processing Pipeline"]
        CeleryWorker --> StepA["A. Florence-2 Captions & YOLO11 Objects"]
        StepA --> StepB["B. InsightFace 512d & DeepFace Verification"]
        StepB --> StepC["C. PaddleOCR & EXIF Extraction"]
        StepC --> StepD["D. Temporal Clustering & Event Reconciliation"]
        StepD --> StepE["E. Neo4j Graph Write & Reconcile"]
    end

    StepE -->|9. Update Status: Ready| MongoFinal[("MongoDB Atlas Record: Ready")]

```

---

## 3. Architectural Explanation & Implementation Grounding

### Ingestion Pipeline Details
- **Idempotency**: Client supplies a unique `requestId` UUID; sparse unique indexing prevents duplicate memory creation on retries.
- **Media Upload**: Media is stored in Cloudinary under authenticated delivery type (`memoryweaver/*`), preventing direct public access.
- **State Machine**: Memories enter in `Creating` state, transition through worker processing stages, and finalize as `Ready` (or `Failed` with error diagnostic message).
- **Asynchronous Decoupling**: Express does not block on heavy machine learning inference; work is handed off via Flask trigger to Redis.
