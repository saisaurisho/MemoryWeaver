# MemoryWeaver Testing Guide

**Status**: Authoritative Testing & Verification Manual
**Version**: 2.0 (Synchronized with Implemented Codebase)
**Companion Report**: See [Testing_Report.md](./Testing_Report.md) for empirical benchmark logs and ablation study metrics.

---

## 1. Test Suite Architecture

MemoryWeaver utilizes a multi-tier testing framework spanning Node.js unit/integration tests, Python ML component tests, end-to-end video synthesis checks, and multi-tenant security verification:

```text
MemoryWeaver Test Suites
├── Backend Integration & Security Tests (server/tests/)
│   ├── targetRetrieval.test.mjs           ← 15 Target resolution & relevance scoring tests
│   ├── graphProvider.test.mjs             ← 9 Graph provider & MongoDB fallback tests
│   ├── graphProviderProvenance.test.mjs   ← 7 GraphRAG provenance & tenant isolation tests
│   ├── cloudinaryMediaSecurity.test.mjs   ← 29 Authenticated delivery & signed URL tests
│   ├── videoStreamSecurity.test.mjs       ← HMAC capability token & 206 partial stream tests
│   ├── videoJournalSources.test.mjs       ← Video journal source association contracts
│   ├── friendMemoriesSecurity.test.mjs    ← 5 Friend isolation & stranger barrier tests
│   ├── memoryDispatchFailure.test.mjs     ← Celery dispatch failure state tests
│   ├── errorHandlingHardening.test.mjs    ← 8 Error sanitization & 401 session expiry tests
│   ├── conversationTitle.test.mjs         ← 10 Data-driven conversation title tests
│   └── peopleFacesConsistency.test.mjs    ← 3 Face cluster to Person profile tests
├── AI & Pipeline Tests (AI/tests/)
│   ├── test_trigger_service_dispatch.py   ← Flask trigger gateway Celery dispatch tests
│   ├── test_graphrag_provenance_isolation.py ← Provenance label & Cypher tenant scoping
│   ├── test_document_hardening.py         ← 8 Milvus Lite chunking, deletion & isolation tests
│   ├── test_video_journal_sources.py      ← Truthful duration & source selection tests
│   ├── test_audio_pipeline.py             ← OpenCLIP text embeddings, audio tagging, diarization
│   ├── test_event_detection.py            ← Temporal clustering & event segmentation
│   ├── test_graph_sync_reconciliation.py  ← Full MongoDB to Neo4j graph synchronization
│   └── test_video_clip_journal.py         ← Video clip filtering & compilation tests
└── Automated Verification System (scripts/)
    └── verify_all.mjs                     ← Comprehensive 11-point system verification runner
```

---

## 2. Test Execution Commands

### 2.1 Backend Test Suite
Executes all core contracts, security policies, and error handling tests:
```bash
npm --prefix server test
```
Or run individual test suites:
```bash
# Target resolution and relevance scoring
node server/tests/targetRetrieval.test.mjs

# Cloudinary media security and authenticated delivery
node server/tests/cloudinaryMediaSecurity.test.mjs

# GraphRAG provenance and tenant isolation
node server/tests/graphProviderProvenance.test.mjs

# Video journal source persistence
node server/tests/videoJournalSources.test.mjs
```

### 2.2 Python ML & Pipeline Tests
Run isolated unit tests using the Python virtual environment:
```bash
# Trigger service task dispatch & failure handling
.venv/Scripts/python.exe AI/tests/test_trigger_service_dispatch.py

# GraphRAG provenance and tenant isolation
.venv/Scripts/python.exe AI/tests/test_graphrag_provenance_isolation.py

# Video journal sources and truthful metadata
.venv/Scripts/python.exe AI/tests/test_video_journal_sources.py

# Audio pipeline and OpenCLIP text embeddings
.venv/Scripts/python.exe AI/tests/test_audio_pipeline.py
```

### 2.3 Full System Verification (`verify_all.mjs`)
The authoritative verification runner executes an 11-point health check across services, databases, retrieval pipelines, and build bundles:
```bash
npm run verify:all
```
For full end-to-end verification including video rendering:
```bash
npm run verify:all:e2e
```

### 2.4 Frontend Production Build Verification
Ensures that all React 19 JSX components, CSS styles, and route bundles compile cleanly:
```bash
npm run build
```

---

## 3. Evaluation & Ablation Benchmarks

The benchmark suite evaluates retrieval accuracy, target identification, and scoring ablation:
```bash
# Run target resolution evaluation
node server/tests/evaluation/run_target_resolution_eval.mjs

# Run scoring ablation study
node server/scripts/run_scoring_ablation_benchmark.mjs
```
Benchmark outputs and ground truth datasets are maintained in `evaluation/`.
