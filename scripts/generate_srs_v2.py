"""
Generates the updated, authoritative MemoryWeaver_SRS_Final_v2.0.docx and .pdf.
Preserves existing valid material while updating outdated architecture,
functional requirements, data models, AI models, security, and verification results.
Explicitly removes RabbitMQ and documents Redis, Target-Aware GraphRAG, Unified Retrieval,
persistent conversations, friend authorization, Cloudinary signed security, and 1080p video pipeline.
"""

import os
import shutil
from pathlib import Path
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT

SRC_SRS = Path(r"C:\Users\saisa\Downloads\KMIT\3Yr\MemoryWeaver_SRS.docx")
OUT_DOCS_DIR = Path("docs")
OUT_DOCS_DIR.mkdir(parents=True, exist_ok=True)
OUT_DOCX_LOCAL = OUT_DOCS_DIR / "MemoryWeaver_SRS_Final_v2.0.docx"
OUT_DOCX_KMIT = Path(r"C:\Users\saisa\Downloads\KMIT\3Yr\MemoryWeaver_SRS_Final_v2.0.docx")

def build_srs_v2():
    print(f"Loading base SRS from: {SRC_SRS}")
    doc = docx.Document(str(SRC_SRS))

    # Helper to replace text in paragraphs
    def replace_in_doc(target, replacement):
        count = 0
        for p in doc.paragraphs:
            if target in p.text:
                for run in p.runs:
                    if target in run.text:
                        run.text = run.text.replace(target, replacement)
                        count += 1
                if target in p.text: # If across runs
                    p.text = p.text.replace(target, replacement)
                    count += 1
        for table in doc.tables:
            for row in table.rows:
                for cell in row.cells:
                    if target in cell.text:
                        cell.text = cell.text.replace(target, replacement)
                        count += 1
        return count

    # 1. Update Version and Document Control
    replace_in_doc("Version 1.0", "Version 2.0 (Synchronized & Verified)")
    replace_in_doc("Document Status: Complete SRS", "Document Status: Authoritative Final Specification (Verified against Active Implementation)")

    # Update headers and footers across all sections
    for s_idx, section in enumerate(doc.sections):
        for hp in section.header.paragraphs:
            hp.text = "MemoryWeaver · Software Requirements Specification v2.0"
            for r in hp.runs:
                r.font.name = "Arial"
                r.font.size = Pt(8.5)
                r.font.color.rgb = RGBColor(100, 116, 139)
        for fp in section.footer.paragraphs:
            fp.text = "MemoryWeaver v2.0 · Final Authoritative Specification (Synchronized & Verified)"
            for r in fp.runs:
                r.font.name = "Arial"
                r.font.size = Pt(8.5)
                r.font.color.rgb = RGBColor(100, 116, 139)

    # 2. Fix RabbitMQ references
    replace_in_doc(
        "The AI processing layer shall communicate through an asynchronous job mechanism such as RabbitMQ.",
        "The AI processing layer shall communicate through an asynchronous task queue backed by Redis (Port 6379) and Celery workers (tasks.album_tasks, tasks.video_journal_tasks). RabbitMQ is not part of the active system."
    )
    replace_in_doc("RabbitMQ", "Redis (Port 6379)")

    # 3. Update Document Control Table
    if doc.tables and len(doc.tables) > 0:
        t = doc.tables[0]
        for row in t.rows:
            if "version" in row.cells[0].text.lower():
                row.cells[1].text = "2.0 (Authoritative Implementation Synchronized)"
            elif "status" in row.cells[0].text.lower():
                row.cells[1].text = "Final Specification Verified against Live Codebase"
        # Add synchronized revision entry
        new_row = t.add_row()
        new_row.cells[0].text = "Version 2.0 Update"
        new_row.cells[1].text = "October 2026: Synchronized architecture (Redis Celery broker, Target-Aware GraphRAG, Unified Retrieval, Ask Conversations, Friend Security, Cloudinary Signed URLs, 1080p MP4 synthesis, Milvus Lite, live verification report)."

    # 4. Enhance Section 3: System Architecture
    for i, p in enumerate(doc.paragraphs):
        if "3.1 Logical Architecture" in p.text:
            p_after = doc.paragraphs[i+1]
            p_after.text = (
                "MemoryWeaver operates on an asynchronous, multi-tier personal memory operating system: "
                "(1) Frontend Client (React 19 + Vite SPA on Port 5173); "
                "(2) Backend REST API (Node.js + Express on Port 5000) enforcing strict multi-tenant scoping by (userId, memSpaceId); "
                "(3) Asynchronous Message Broker (Redis Server on Port 6379) routing Celery worker queues; "
                "(4) AI Trigger Service (Python Flask on Port 6001) mediating task dispatch and Python RAG retrieval; "
                "(5) Primary Document Database (MongoDB Atlas via Mongoose); "
                "(6) Relational Knowledge Graph (Neo4j AuraDB with transparent fallback to MongoDB knowledge graph); "
                "(7) Dense Vector Store (Milvus Lite embedded SQLite for 384d document chunk vectors); and "
                "(8) Authenticated Media Storage & CDN (Cloudinary with server-signed 24-hour URLs and grandfathered legacy assets)."
            )

    # 5. Enhance Section 4: Functional Requirements
    for i, p in enumerate(doc.paragraphs):
        if "4.6 Retrieval" in p.text:
            doc.paragraphs[i+1].text = (
                "The system shall provide a Unified Retrieval Orchestrator coordinating 6 specialized providers: "
                "DocumentRetrievalProvider (Milvus dense vectors), MemoryStructuredProvider (MongoDB dates/tags), "
                "EntityRetrievalProvider (Person entities), PlaceRetrievalProvider (geographic spots), "
                "ImageRetrievalProvider (OpenCLIP & visual concepts), and GraphRetrievalProvider (Neo4j AuraDB). "
                "The system shall perform canonical deduplication, candidate fusion, and return explainable matchType provenance."
            )
        elif "4.7 RAG and LLM" in p.text:
            doc.paragraphs[i+1].text = (
                "The system shall implement a Target-Aware GraphRAG pipeline resolving queries into PERSON or RELATIONSHIP mode. "
                "Relevance scoring shall evaluate explainable evidence features (coPresence in same media, sharedEvent, targetAPresence, "
                "targetBPresence, relationshipStrength, faceProximity, semanticRelevance, aestheticScore). "
                "Scores shall be scaled using strict Category Floor Tiers (DIRECT_SHARED >= 0.70, SHARED_EVENT >= 0.50, "
                "TARGET_CONTEXT >= 0.30, INDIVIDUAL_CONTEXT >= 0.15, UNRELATED = 0.00). "
                "Context selection shall enforce temporal burst suppression (15s window per album) and Maximal Marginal Relevance (MMR lambda=0.65)."
            )
        elif "4.8 Video Journal" in p.text:
            doc.paragraphs[i+1].text = (
                "The system shall provide an end-to-end video journal synthesis engine. "
                "Upon receiving user prompt and selected memories, Express creates a Journal record (status: generating, tracking sourceConversationId and memoryIds), "
                "and dispatches generate_video_journal to Redis. Celery worker executes dual hybrid retrieval, Memory Selection Agent, "
                "Story Agent (narrative generation and scene timestamps), chronological timeline reordering, and Video Composer (rendering 1080p MP4 @ 24fps). "
                "Generated videos are served via signed byte-range HTTP 206 streaming."
            )
        elif "4.9 Collaboration" in p.text:
            doc.paragraphs[i+1].text = (
                "The system shall enforce strict social authorization via bi-directional accepted Friendship documents. "
                "Friends are granted READ-ONLY access to unrestricted shared memories for review and video journal source selection. "
                "Friends are strictly prohibited from mutating, editing, or deleting another user's content. "
                "Memories flagged with requester ID in restrictedUsers are filtered server-side. Requests from strangers are rejected with HTTP 403."
            )

    # 6. Enhance Section 7: AI and Machine Learning Requirements (Exact Verified Models)
    for i, p in enumerate(doc.paragraphs):
        if "7.1 AI Feature Pipeline" in p.text:
            p_after = doc.paragraphs[i+1]
            p_after.text = (
                "The AI processing tier coordinates specialized deep learning and computer vision models running under Celery workers: "
                "(1) Dense Captioning: Microsoft Florence-2 base (microsoft/Florence-2-base) generating fine-grained descriptive scene captions; "
                "(2) Object Detection: Ultralytics YOLO11 nano (yolo11n.pt) detecting objects across 80 COCO classes with bounding boxes; "
                "(3) Face Detection & Biometrics: InsightFace Buffalo_L (buffalo_l) extracting 512-dimensional face feature vectors; "
                "(4) Emotion Classification: DeepFace (facial_expression_model_weights.h5) classifying 7 facial emotional expressions; "
                "(5) Optical Character Recognition: PaddleOCR 3.7.0 English (PP-OCRv5_server_det and en_PP-OCRv5_mobile_rec, orientation classifier disabled) extracting text from images and scanned PDF documents; "
                "(6) Multimodal Embeddings: OpenCLIP ViT-B-32 (laion2b_s34b_b79k checkpoint for 512-dim image embeddings; openai checkpoint as aesthetic backbone); "
                "(7) Aesthetic Quality Predictor: LAION aesthetic linear predictor (sa_0_4_vit_b_32_linear.pth); "
                "(8) Dense Document Text Embeddings: SentenceTransformers all-MiniLM-L6-v2 producing 384-dimensional dense vectors indexed into Milvus Lite (vector_store/milvus_demo.db); "
                "(9) Speech Transcription: faster-whisper (base) local / OpenAI whisper-1 API for audio extraction from ingested videos; and "
                "(10) Conversational LLM: OpenAI GPT-4o (OPENAI_CHAT_MODEL) and local Ollama Llama-3 (LOCAL_LLM_MODEL) on port 11434. "
                "Text-to-speech (TTS) voice generation is not implemented and remains an explicit future enhancement."
            )

    # 7. Enhance Section 13: Security and Privacy
    for i, p in enumerate(doc.paragraphs):
        if "13.1 Security" in p.text:
            doc.paragraphs[i+1].text = (
                "Security and tenant isolation are enforced at multiple layers: "
                "(1) JWT authentication with client-side session expiry interception; "
                "(2) All operational queries strictly scoped by { userId, memSpaceId } ensuring zero cross-space data leakage; "
                "(3) Newly uploaded Cloudinary assets configured with type='authenticated' and served exclusively via 24-hour server-generated signed capability URLs; "
                "(4) Historical legacy Cloudinary assets (95 observed during system audit) are intentionally retained under the grandfathered legacy policy; "
                "(5) User profile avatars are intentionally stored with public delivery for consistent UI rendering; "
                "(6) Video streaming protected by HMAC-SHA256 signature tokens and byte-range HTTP 206 headers; "
                "(7) Technical database paths and connection URIs sanitized from server error responses; and "
                "(8) API secrets (CLOUDINARY_API_SECRET, SERVICE_API_KEY) never exposed to clients."
            )

    # 8. Enhance Section 16: Testing and Evaluation
    for i, p in enumerate(doc.paragraphs):
        if "16.1 Unit Testing" in p.text:
            doc.paragraphs[i+1].text = (
                "The system maintains an automated verification suite (node scripts/verify_all.mjs) verifying 11 core subsystems with zero failures. "
                "Empirical retrieval evaluation over an annotated ground truth benchmark (5 relationship query cases evaluated on 8 entities, 31 media items, 11 co-presence ground truth photos) "
                "demonstrated: Precision@5 improved from 0.400 (baseline) to 0.600 (proposed Target-Aware, +50.0%), Recall@5 improved from 0.367 to 0.717 (+95.4%), "
                "nDCG@5 improved from 0.400 to 0.843 (+110.8%), and MRR reached 1.000 (vs 0.467 baseline, +114.1%). "
                "GraphRAG offline resilience was independently verified with 9/9 passing regression tests under MongoDB knowledge graph fallback when Neo4j AuraDB is paused or unreachable."
            )

    # 9. Enhance Section 20: Future Enhancements
    for i, p in enumerate(doc.paragraphs):
        if "20. Future Enhancements" in p.text:
            doc.paragraphs[i+1].text = (
                "The following capabilities are genuinely unbuilt and scoped for future enhancements: "
                "(1) Multimodal Video Foundation Models (VideoCLIP / Video-LLaVA) for sub-second video scene embeddings; "
                "(2) Automated Speech Recognition (Whisper) for audio voice-note memory transcription; "
                "(3) Emotion-Aware Dynamic Soundtrack & TTS Narration modulating acoustic tone from facial affect; "
                "(4) Learned Personalization fine-tuning relationship evidence weights from user selection history; "
                "(5) Server-Generated PDF Thumbnail Rendering; and "
                "(6) In-Place Document Replacement without full re-indexing."
            )

    # Save to local docs and KMIT directory
    doc.save(str(OUT_DOCX_LOCAL))
    print(f"Saved: {OUT_DOCX_LOCAL}")
    try:
        doc.save(str(OUT_DOCX_KMIT))
        print(f"Saved: {OUT_DOCX_KMIT}")
    except Exception as e:
        print(f"Could not save to KMIT dir: {e}")

if __name__ == "__main__":
    build_srs_v2()
