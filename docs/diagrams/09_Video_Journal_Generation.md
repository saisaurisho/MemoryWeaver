# 09 · Video Journal Generation Pipeline

**Status**: IMPLEMENTED & VERIFIED
**Diagram Reference**: [09_Video_Journal_Generation.svg](./09_Video_Journal_Generation.svg)
**Description**: Verified execution pipeline from prompt and source selection through agents to MP4 compilation

---

## 1. Visual Architecture Diagram

![09 · Video Journal Generation Pipeline](./09_Video_Journal_Generation.svg)

---

## 2. Mermaid Diagram Specification

```mermaid
flowchart TD
    React["React 19 Client"] -->|1. POST /api/video-journals| Express["Express API Server"]
    Express -->|2. Authorize & Create Journal (generating)| DBJournal[("Journal Record in MongoDB")]
    Express -->|3. POST /trigger/video-journal (X-Service-Key)| Flask["Flask Trigger Service"]
    Flask -->|4. celery_app.send_task| Redis["Redis (Queue: video_journal_generation)"]
    Redis -->|5. Worker Dequeues Task| Worker["Celery AI Worker (tasks/video_journal_tasks.py)"]

    subgraph PipelineExecution["Celery Worker Execution Pipeline"]
        Worker --> Step1["1. Scoped Source Memory & Media Lookup (Owner & Space Revalidation)"]
        Step1 --> Step2["2. Dual Hybrid Retrieval (Knowledge Graph + OpenCLIP RAG)"]
        Step2 --> Step3["3. Deduplication (URL Dedup + 15s Burst Suppression)"]
        Step3 --> Step4["4. Memory Selection Agent (select_memories: caps count, filters redundant embeddings)"]
        Step4 --> Step5["5. Story Agent (get_narration_agent_output: generates title, narrative, scene timing)"]
        Step5 --> Step6["6. Chronological Arrangement (arrange_images_chronologically along narrative timeline)"]
        Step6 --> Step7["7. Video Composer (compile_video_journal: OpenCV / MoviePy rendering 1080p @ 24fps)"]
    end

    Step7 --> MP4File["Local File: assets/video_journals/video_journal_{taskId}.mp4"]
    Step7 --> StatusJSON["Local File: assets/video_journals/status_{taskId}.json"]

    StatusJSON --> StatusEndpoint["GET /api/video-journals/:taskId/status"]
    StatusEndpoint -->|Status Completed| UpdateReady["Journal status: ready, output.fileSize, output.duration"]
    StatusEndpoint --> StreamURL["Generate Signed Stream URL: /api/video-journals/stream/..."]

```

---

## 3. Architectural Explanation & Implementation Grounding

### Video Synthesis Architecture Facts
- **No RabbitMQ**: Celery is backed exclusively by Redis (`redis://localhost:6379/0`).
- **Memory Selection Agent**: Enforces target duration constraints (e.g., 30 seconds requires ~6 diverse hero photos) and suppresses visual near-duplicates.
- **Story Agent & Chronological Reordering**: Arranges photos in temporal sequence according to the generated narrative timeline rather than raw retrieval score order.
- **Video Composer**: Renders full HD MP4 (1920x1080) with title cards, ken-burns motion, visual transitions, and scene caption overlays (visual rendering; audio/TTS narration not implemented).
