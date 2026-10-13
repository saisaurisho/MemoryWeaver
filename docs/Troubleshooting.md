# MemoryWeaver Troubleshooting & Recovery Guide

**Status**: Authoritative Troubleshooting Runbook & Known Issues
**Version**: 2.0 (Synchronized with Implemented Codebase)

---

## 1. Known Operational Constraints

### 1.1 Neo4j AuraDB Free-Tier Pausing & Automatic Fallback
- **Symptom**: `Neo4j AuraDB` logs show connection timeout, `ServiceUnavailable`, or `Unable to retrieve routing information`.
- **Cause**: Neo4j AuraDB Free tier instances automatically pause after several days of inactivity.
- **Architectural Recovery**:
  - MemoryWeaver features an automated **MongoDB Entity Fallback** in `server/services/providers/graphProvider.js` and `AI/MemoryRAG/graph_retrieval.py`.
  - When Neo4j is paused or unreachable, the system automatically falls back to MongoDB relational lookups (`source: "mongo_fallback"`), preserving conversational search without user disruption.
  - To restore genuine Neo4j graph traversal, log into the Neo4j Console and click "Resume" on your AuraDB instance.

### 1.2 Milvus Lite Single-Process Concurrency (`LOCK` file on Windows)
- **Symptom**: `milvus_lite` throws an error indicating that the database file `AI/memory.db` is already locked by another process.
- **Cause**: Milvus Lite is an embedded SQLite-backed vector engine. Only one OS process may hold an active write connection to `AI/memory.db` at any given time.
- **Resolution**:
  - Route all vector indexing and querying through the Flask AI Microservice (`PORT 6001`), which acts as the single dedicated gateway.
  - Avoid running independent CLI scripts that instantiate `get_milvus_client()` while `trigger_service.py` is actively running.
  - If a crashed process left a stale lock, stop background Python processes and check for `AI/memory.db/LOCK`.

### 1.3 Celery Worker Queue Configuration (Redis Only)
- **Symptom**: Celery worker fails with connection refused to `localhost:5672` or AMQP errors.
- **Cause**: Default Celery settings point to RabbitMQ if unconfigured.
- **Resolution**:
  - **RabbitMQ is NOT used in MemoryWeaver.**
  - Ensure `CELERY_BROKER_URL=redis://localhost:6379/0` is set in `AI/.env`.
  - Always launch workers with explicit queue names:
    ```bash
    celery -A celery_app worker --pool=solo -l info -Q metadata_extraction_queue,video_journal_queue
    ```

### 1.4 Cloudinary Media Delivery & 401 Unauthorized
- **Symptom**: Video streams or raw documents return `401 Unauthorized` when accessed directly by URL.
- **Cause**: MemoryWeaver uses authenticated Cloudinary delivery (`downloadAccess: "authenticated"`) to prevent direct URL leaks and unauthenticated hotlinking.
- **Resolution**:
  - Media URLs must be retrieved via server endpoints that generate HMAC-signed capability URLs with expiration timestamps.
  - For video journals, streaming requires the server-signed token parameters (`?sig=...&exp=...`).

### 1.5 Local Ollama Offline Fallback
- **Symptom**: `/api/ask` returns an error or slow response when Ollama is configured.
- **Cause**: Ollama daemon is either not running on port `11434` or the requested model (e.g. `llama3`) is not pulled.
- **Resolution**:
  - Start Ollama with `ollama serve`.
  - Pull the model: `ollama pull llama3`.
  - Alternatively, toggle to OpenAI in `Settings` or `server/.env` by supplying a valid `OPENAI_API_KEY`.

---

## 2. Emergency Recovery Runbook

### 2.1 Stopping Stale Background Processes
If ports `5000`, `6001`, or `6379` are occupied by zombie processes on Windows:
```powershell
powershell -ExecutionPolicy Bypass -File stop-memoryweaver.ps1
```

### 2.2 Re-verifying System Health
After clearing processes or updating credentials, execute the full diagnostic check:
```bash
node scripts/verify_all.mjs
```
Review the console summary for any `BLOCKED` or `FAIL` status items.
