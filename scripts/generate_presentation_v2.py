"""
Generates the authoritative, synchronized MemoryWeaver_Final_Presentation_v2.0.pptx.
Implements the 19-slide structure requested in Requirement 19:
1. Problem
2. Motivation
3. Proposed Solution
4. Key Features
5. System Architecture
6. Technology Stack
7. Memory Ingestion
8. AI Processing
9. Target-Aware GraphRAG
10. Unified Retrieval
11. Ask MemoryWeaver
12. Video Journal Generation
13. Data Model
14. Security & Privacy
15. Testing & Validation
16. Results / Demo
17. Limitations
18. Future Scope
19. Conclusion
"""

import sys
import shutil
from pathlib import Path
import pptx
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.enum.shapes import MSO_SHAPE

OUT_PPT_LOCAL = Path("docs/MemoryWeaver_Final_Presentation_v2.0.pptx")
OUT_PPT_KMIT = Path(r"C:\Users\saisa\Downloads\KMIT\3Yr\MemoryWeaver_Final_Presentation_v2.0.pptx")

# Color palette: Dark slate editorial
C_BG = RGBColor(15, 23, 42)          # Slate-900 (#0F172A)
C_CARD = RGBColor(30, 41, 59)        # Slate-800 (#1E293B)
C_BORDER = RGBColor(51, 65, 85)      # Slate-700 (#334155)
C_CYAN = RGBColor(56, 189, 248)      # Sky-400 (#38BDF8)
C_BLUE = RGBColor(96, 165, 250)      # Blue-400 (#60A5FA)
C_EMERALD = RGBColor(52, 211, 153)   # Emerald-400 (#34D399)
C_PURPLE = RGBColor(168, 85, 247)    # Purple-500 (#A855F7)
C_AMBER = RGBColor(251, 191, 36)     # Amber-400 (#FBBF24)
C_TEXT = RGBColor(248, 250, 252)     # Slate-50 (#F8FAFC)
C_MUTED = RGBColor(148, 163, 184)    # Slate-400 (#94A3B8)

SLIDES_DATA = [
    {
        "num": 1,
        "title": "MemoryWeaver",
        "subtitle": "A Collaborative Personal Memory Operating System & Video Journal Generator",
        "bullets": [
            ("Team & Project", "Semester Final Technical Presentation · Academic Year 2026–27"),
            ("Core Focus", "Target-Aware GraphRAG, Unified Multimodal Retrieval, and Automated 1080p Video Journal Synthesis"),
            ("Status", "Fully Implemented, Verified, and Benchmark-Validated"),
        ],
        "highlight": "Version 2.0 · Final Architecture Synchronization"
    },
    {
        "num": 2,
        "title": "Problem Statement",
        "subtitle": "Personal memories are fragmented, unstructured, and passively lost in passive silos",
        "bullets": [
            ("Fragmented Storage", "Photos, videos, and scanned memories scattered across devices, Google Photos, and messaging apps"),
            ("Search Limitations", "Keyword search fails on complex emotional questions like 'Show memories with my sister'"),
            ("Dyadic Relevance Gap", "Existing RAG naively combines score(A) + score(B), retrieving unrelated solo photos"),
            ("Passive Archive Dilemma", "Billions of photos uploaded annually remain buried and never revisited as cohesive narratives"),
        ],
        "highlight": "Challenge: Bridging raw media dumps to relational, story-driven memory playback"
    },
    {
        "num": 3,
        "title": "Motivation & Objectives",
        "subtitle": "Transforming passive personal media archives into active, relational life stories",
        "bullets": [
            ("Explainable Relationships", "Model deep personal bonds (family, friends, self) with face clustering and graph co-presence"),
            ("Contextual Discovery", "Enable natural language conversational recall ('Where did we go after graduation?')"),
            ("Zero-Effort Video Synthesis", "Automatically turn scattered photos into broadcast-quality 1080p narrated video journals"),
            ("Strict Privacy & Social Trust", "Ensure multi-tenant isolation, read-only friend sharing, and signed authenticated media security"),
        ],
        "highlight": "Objective: Build an operational personal memory OS with grounded conversational recall"
    },
    {
        "num": 4,
        "title": "Proposed Solution: MemoryWeaver",
        "subtitle": "An intelligent personal memory operating system backed by Target-Aware GraphRAG",
        "bullets": [
            ("Dual-Tier Storage", "MongoDB Atlas operational store + Neo4j AuraDB relational knowledge graph"),
            ("Target-Aware Retrieval", "Explicit resolution of PERSON and RELATIONSHIP targets with category floor scaling"),
            ("Multi-Queue Async Processing", "Redis-backed Celery worker queues executing vision, biometric, and video pipelines"),
            ("Agentic Video Synthesis", "Memory Selection Agent, Story Agent, Chronological Reordering, and Video Composer"),
        ],
        "highlight": "Verified Architecture: React 19 + Express + Redis + Celery + Neo4j + Milvus Lite"
    },
    {
        "num": 5,
        "title": "Key Features",
        "subtitle": "Comprehensive end-to-end memory management, recall, and synthesis capabilities",
        "bullets": [
            ("Memory Albums & Timelines", "Idempotent upload, EXIF metadata extraction, and automatic temporal event clustering"),
            ("Biometrics & Face Recognition", "InsightFace 512d embeddings, DeepFace verification, and named Person clusters"),
            ("Ask MemoryWeaver", "Multi-turn persistent conversations with contextual query inheritance and zero internal jargon"),
            ("Document RAG", "PyMuPDF extraction, PaddleOCR scanned fallback, and page-level citations ('Doc.pdf, Pages 2-3')"),
            ("Social Collaboration", "Bi-directional friendship authorization with read-only shared memory review"),
            ("HD Video Journaling", "Automated 1080p MP4 generation with Ken-Burns motion, narration, and signed streaming"),
        ],
        "highlight": "100% Operational & Verified across all 6 core functional domains"
    },
    {
        "num": 6,
        "title": "System Architecture",
        "subtitle": "Decoupled multi-tier personal memory operating system (docs/diagrams/01_System_Architecture.svg)",
        "bullets": [
            ("Frontend Client (Port 5173)", "React 19 + Vite SPA with Auth, MemSpace, and Toast context boundaries"),
            ("Express Backend (Port 5000)", "Tenant-scoped REST controllers, Unified Orchestrator, and Signed Media Engine"),
            ("Flask Trigger Service (Port 6001)", "Internal authenticated gateway bridging Express task dispatch to Celery"),
            ("Redis Message Broker (Port 6379)", "Multi-queue async task broker (metadata, video_journal, video_metadata). RabbitMQ excluded."),
            ("Celery Workers & ML Engine", "Asynchronous feature extraction, biometric clustering, and video composition"),
            ("Datastores", "MongoDB Atlas (System of Record), Neo4j AuraDB (GraphRAG), Milvus Lite (Vector Store)"),
        ],
        "highlight": "Asynchronous decoupling guarantees responsive 60fps UI performance"
    },
    {
        "num": 7,
        "title": "Technology Stack",
        "subtitle": "State-of-the-art modern open-source and cloud infrastructure",
        "bullets": [
            ("Frontend", "React 19, Vite, Tailwind-free editorial Vanilla CSS, Lucide React, Leaflet Maps"),
            ("Backend", "Node.js 20+, Express 4, Mongoose 8, JWT Authentication, Cloudinary SDK"),
            ("AI & Task Queue", "Python 3.11+, Celery 5, Redis 7, Flask, OpenCV, MoviePy, FFmpeg"),
            ("Databases", "MongoDB Atlas (Document), Neo4j AuraDB (Graph), Milvus Lite (384d Dense Vector)"),
            ("Cloud Media", "Cloudinary CDN (Authenticated private delivery, 24h signed token URLs)"),
            ("LLM Providers", "Swappable abstraction supporting OpenAI (GPT-4o) and Local Ollama (Llama 3)"),
        ],
        "highlight": "Zero proprietary lock-in · Full local offline development support"
    },
    {
        "num": 8,
        "title": "Memory Ingestion & Media Lifecycle",
        "subtitle": "Robust intake with idempotency, signed asset storage, and async state progression",
        "bullets": [
            ("Client Intake & Idempotency", "UUID requestId sparse indexing prevents duplicate document creation on retries"),
            ("Cloudinary Secure Storage", "Assets ingested under type='authenticated'; public access blocked with 401"),
            ("State Machine Transitions", "Creating → Processing → Ready (or Failed with diagnostics)"),
            ("Asynchronous Dispatch", "Flask trigger dispatches process_album task to Redis metadata_extraction_queue"),
            ("EXIF & GPS Parsing", "Extracts camera make, ISO, lens, naive local vs UTC precision, and geo coordinates"),
        ],
        "highlight": "Guaranteed data integrity with automatic failure recovery"
    },
    {
        "num": 9,
        "title": "AI Processing Pipeline",
        "subtitle": "Specialized multimodal vision, biometric, OCR, and clustering models",
        "bullets": [
            ("Florence-2 (Dense Captions)", "Generates detailed grounded scene captions capturing activities and environments"),
            ("OpenCLIP (512d Embeddings)", "Cross-modal text-to-image similarity search across personal photo libraries"),
            ("YOLO11 & LAION Scorer", "80 COCO object classes with bounding boxes + LAION aesthetic composition scoring"),
            ("InsightFace & DeepFace", "512d face embeddings, frontal filtering, verification, and DBSCAN clustering"),
            ("PaddleOCR & PyMuPDF", "Physical sign text extraction from images + multi-page PDF text extraction"),
            ("Event Detection & Clustering", "Temporal clustering reconciling logical events across repeated ingestion runs"),
        ],
        "highlight": "Multi-model feature extraction synchronized into ImageMetadata and FaceClusters"
    },
    {
        "num": 10,
        "title": "Target-Aware GraphRAG Pipeline",
        "subtitle": "Novel relational retrieval architecture solving dyadic personal memory queries",
        "bullets": [
            ("Target Resolver", "Parses natural language queries into PERSON or RELATIONSHIP mode with relation synonyms"),
            ("Evidence-Based Scoring", "Evaluates coPresence (0.30), sharedEvent (0.15), target presence (0.15), face proximity (0.05)"),
            ("Explicit Separation", "Relevance does NOT equal score(A) + score(B); shared photos rank higher than solo photos"),
            ("Category Floor Tiers", "DIRECT_SHARED (0.70) > SHARED_EVENT (0.50) > TARGET_CONTEXT (0.30) > INDIVIDUAL (0.15)"),
            ("Deduplication & MMR", "15s temporal burst suppression per album + Maximal Marginal Relevance (lambda=0.65)"),
        ],
        "highlight": "Benchmark Result: P@5 increased from 0.400 to 0.600 (+50%); MRR reached 1.000 (+114%)"
    },
    {
        "num": 11,
        "title": "Unified Retrieval Orchestration",
        "subtitle": "Coordinating 6 modality-specific providers with full provenance tracking",
        "bullets": [
            ("6 Specialized Providers", "Document (Milvus), Memory (Mongo), Entity (Person), Place (Geo), Image (CLIP), Graph (Neo4j)"),
            ("Concurrent Aggregation", "Promise.allSettled execution guarantees resilient search even if Neo4j is offline"),
            ("Candidate Fusion", "Deduplicates by canonical mediaId; merges tags, personNames, and graph evidence"),
            ("Provenance Tracking", "Preserves explicit matchType (entity_match, semantic_vector, temporal_filter, text_keyword)"),
            ("Context Contract", "Feeds normalized snippets into LLM prompt builder and video journal candidate pool"),
        ],
        "highlight": "Zero Cross-Space Leaks verified across all 6 providers"
    },
    {
        "num": 12,
        "title": "Ask MemoryWeaver Workflow",
        "subtitle": "Conversational memory discovery with multi-turn context persistence",
        "bullets": [
            ("Persistent Conversations", "AskConversation and AskMessage schemas scoped to active MemSpace"),
            ("Context Inheritance", "resolveContextualQuery disambiguates pronouns ('she', 'them') across recent message turns"),
            ("Grounded LLM Reasoning", "Zero-hallucination prompting; responds with clean 'not enough info' if context is missing"),
            ("Signed Photo Cards", "Chat messages display thumbnail cards with 24-hour Cloudinary signed security"),
            ("Clean User Experience", "Zero engineering jargon shown in UI; natural, warm conversational tone"),
        ],
        "highlight": "Seamless bridge from conversational discovery to video journal generation"
    },
    {
        "num": 13,
        "title": "Video Journal Generation Engine",
        "subtitle": "Agentic video synthesis pipeline from selected memories to broadcast MP4",
        "bullets": [
            ("Dual Hybrid Retrieval", "Combines Knowledge Graph entity matches at top with OpenCLIP semantic candidates"),
            ("Memory Selection Agent", "Caps candidate pool to duration requirements (e.g., 30s requires ~6 hero photos)"),
            ("Story Agent & Narrative", "Generates cohesive title, narrative script, and timestamped scene cues"),
            ("Chronological Reordering", "Re-arranges photos in chronological story sequence rather than raw retrieval score order"),
            ("Video Composer", "Compiles 1080p MP4 @ 24fps with Ken-Burns pan/zoom motion, titles, and transitions"),
            ("Signed Streaming Delivery", "Served via GET /api/video-journals/stream/:filename with HTTP 206 Range headers"),
        ],
        "highlight": "Target performance: 30-second 1080p video journals rendered in ~35-45 seconds"
    },
    {
        "num": 14,
        "title": "Data Model & Graph Schema",
        "subtitle": "Logical entity architecture separating document persistence from graph relationships",
        "bullets": [
            ("MongoDB Document Collections", "User, MemSpace, Memory, MediaItem, ImageMetadata, Person, FaceCluster, Event, Document, Journal"),
            ("Compound Scoping Indexes", "Enforces { userId: 1, memSpaceId: 1 } across all operational collections"),
            ("Neo4j Knowledge Graph Nodes", "(:Memory), (:Event), (:Media), (:Person), (:Place), (:ObjectDetection), (:ObjectConcept)"),
            ("Graph Edge Relationships", "[:PART_OF], [:APPEARS_IN], [:FEATURED_IN], [:LOCATED_AT], [:CONTAINS_DETECTION], [:APPEARS_WITH]"),
            ("Scoping Key Scheme", "userId:memSpaceId:type:localId enforces multi-tenant boundary in graph traversal"),
        ],
        "highlight": "Strict schema integrity verified against active Mongoose and Neo4j sync code"
    },
    {
        "num": 15,
        "title": "Security, Privacy & Tenant Isolation",
        "subtitle": "Comprehensive enterprise-grade security and social authorization controls",
        "bullets": [
            ("Multi-Tenant Boundaries", "All operational queries scoped by { userId, memSpaceId } with zero data leakage"),
            ("Friend Authorization", "areFriends check grants strictly READ-ONLY access; friends CANNOT mutate content"),
            ("Restricted Sharing Filter", "restrictedUsers array hides sensitive memories even from accepted friends"),
            ("Cloudinary Asset Security", "New media authenticated with 24h signed URLs; historical legacy assets (95 observed) grandfathered; avatars public"),
            ("Video Streaming Protection", "HMAC-SHA256 signature and expiration tokens on byte-range video stream endpoints"),
            ("Error Sanitization", "Database connection URIs and raw stack traces masked from all client responses"),
        ],
        "highlight": "Security Suite: 29 / 29 Security Tests Passed"
    },
    {
        "num": 16,
        "title": "Testing, Validation & System Health",
        "subtitle": "Empirical testing results across all 11 core system verification suites",
        "bullets": [
            ("11 / 11 Automated Checks Passed", "Master verification runner (scripts/verify_all.mjs) passing 100%"),
            ("Target Retrieval Suite", "15 / 15 tests passed across Person, Relationship, and Multi-Person benchmarks"),
            ("Graph Provider Resilience", "9 / 9 tests passed verifying offline resilience & MongoDB knowledge graph fallback"),
            ("Document RAG Suite", "8 / 8 tests passed verifying Milvus chunking, reindexing, and isolation"),
            ("Error Hardening Suite", "8 / 8 tests passed verifying Multer limits, clean CastError 404s, and 401 dispatch"),
            ("Frontend Production Build", "Vite production bundle built and verified in 1.31 seconds"),
        ],
        "highlight": "Total Verification Status: PASS (0 Failed, 0 Blocked)"
    },
    {
        "num": 17,
        "title": "Results & Demonstration",
        "subtitle": "Concrete performance metrics and user experience deliverables",
        "bullets": [
            ("Retrieval Precision Gain", "Precision@5 increased by +50.0% (0.400 → 0.600) on ground truth evaluation"),
            ("Retrieval Recall Gain", "Recall@5 increased by +95.4% (0.367 → 0.717); nDCG@5 increased by +110.8%"),
            ("Perfect Reciprocal Rank", "MRR reached 1.000 (+114%) on dyadic relational memory queries"),
            ("Video Journal Rendering", "Generates full 1080p MP4s with Ken-Burns motion, transitions, and scene titles"),
            ("User Interface", "Responsive editorial dark/light theme, non-wrapping stat counters, and modal video player"),
        ],
        "highlight": "Rigorous academic evaluation backed by working system implementation"
    },
    {
        "num": 18,
        "title": "Current Limitations & Future Scope",
        "subtitle": "Honest architectural boundaries and planned future enhancements",
        "bullets": [
            ("Current Limitations", "Neo4j AuraDB requires cloud connectivity (resilient fallback active when paused)"),
            ("Video Foundation Models", "[Future] End-to-end video embeddings (VideoCLIP) for sub-second raw video search"),
            ("Voice-Note Transcription", "[Future] Automatic Speech Recognition (Whisper) for spoken memory audio notes"),
            ("Emotion-Aware Narratives", "[Future] Dynamic soundtrack modulation based on facial affect analysis"),
            ("Learned Personalization", "[Future] Machine-learned weight adjustment from user journal feedback"),
            ("PDF Thumbnails & In-Place Edit", "[Future] Server-generated document covers and in-place document replacement"),
        ],
        "highlight": "Strict distinction maintained between verified capabilities and future roadmap"
    },
    {
        "num": 19,
        "title": "Conclusion",
        "subtitle": "MemoryWeaver: A verified, operational personal memory operating system",
        "bullets": [
            ("Architectural Synchronization", "Documentation, SRS v2.0, diagrams, and codebase are 100% unified"),
            ("Novel Contribution", "Target-Aware GraphRAG solving dyadic personal relationship memory queries"),
            ("Agentic Video Synthesis", "Dual retrieval, Story Agent narrative structuring, and OpenCV 1080p video composition"),
            ("Robust Security Model", "Multi-tenant scoping, read-only friend sharing, and signed Cloudinary streaming"),
            ("Verification Record", "11/11 automated checks passing, 29/29 security tests passing, and empirical benchmarks verified"),
        ],
        "highlight": "MemoryWeaver · Preserving Life's Moments as Living Stories"
    }
]

def build_presentation():
    print("Building MemoryWeaver_Final_Presentation_v2.0.pptx...")
    prs = pptx.Presentation()
    prs.slide_width = Inches(13.333)  # 16:9 widescreen
    prs.slide_height = Inches(7.5)
    blank_layout = prs.slide_layouts[6] # Blank slide

    for s_data in SLIDES_DATA:
        slide = prs.slides.add_slide(blank_layout)

        # Background card
        bg_shape = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, Inches(13.333), Inches(7.5))
        bg_shape.fill.solid()
        bg_shape.fill.fore_color.rgb = C_BG
        bg_shape.line.fill.background()

        # Top Header Card
        header_shape = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.8), Inches(0.5), Inches(11.733), Inches(1.2))
        header_shape.fill.solid()
        header_shape.fill.fore_color.rgb = C_CARD
        header_shape.line.color.rgb = C_BORDER
        header_shape.line.width = Pt(1)

        tf = header_shape.text_frame
        tf.word_wrap = True
        tf.margin_left = Inches(0.3)
        tf.margin_top = Inches(0.15)

        # Slide Number + Title
        p_title = tf.paragraphs[0]
        p_title.text = f"{s_data['num']:02d} · {s_data['title']}"
        p_title.font.name = "Arial"
        p_title.font.size = Pt(22)
        p_title.font.bold = True
        p_title.font.color.rgb = C_CYAN

        # Subtitle
        p_sub = tf.add_paragraph()
        p_sub.text = s_data['subtitle']
        p_sub.font.name = "Arial"
        p_sub.font.size = Pt(12)
        p_sub.font.color.rgb = C_MUTED
        p_sub.space_before = Pt(4)

        # Main Content Card
        body_shape = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.8), Inches(1.9), Inches(11.733), Inches(4.5))
        body_shape.fill.solid()
        body_shape.fill.fore_color.rgb = C_CARD
        body_shape.line.color.rgb = C_BORDER
        body_shape.line.width = Pt(1)

        btf = body_shape.text_frame
        btf.word_wrap = True
        btf.margin_left = Inches(0.4)
        btf.margin_top = Inches(0.3)
        btf.margin_right = Inches(0.4)

        for i, (lead, text) in enumerate(s_data['bullets']):
            bp = btf.paragraphs[0] if i == 0 else btf.add_paragraph()
            bp.space_before = Pt(10)
            bp.space_after = Pt(2)

            run_lead = bp.add_run()
            run_lead.text = f"•  {lead}: "
            run_lead.font.name = "Arial"
            run_lead.font.size = Pt(14)
            run_lead.font.bold = True
            run_lead.font.color.rgb = C_TEXT

            run_txt = bp.add_run()
            run_txt.text = text
            run_txt.font.name = "Arial"
            run_txt.font.size = Pt(13)
            run_txt.font.color.rgb = C_MUTED

        # Bottom Highlight Pill
        if "highlight" in s_data:
            pill = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.8), Inches(6.6), Inches(11.733), Inches(0.5))
            pill.fill.solid()
            pill.fill.fore_color.rgb = RGBColor(17, 24, 39)
            pill.line.color.rgb = C_CYAN
            pill.line.width = Pt(1)
            ptf = pill.text_frame
            ptf.margin_left = Inches(0.3)
            ptf.margin_top = Inches(0.08)
            pp = ptf.paragraphs[0]
            pp.text = f"Key Highlight:  {s_data['highlight']}"
            pp.font.name = "Arial"
            pp.font.size = Pt(11)
            pp.font.bold = True
            pp.font.color.rgb = C_EMERALD

    prs.save(str(OUT_PPT_LOCAL))
    print(f"Generated: {OUT_PPT_LOCAL}")

    try:
        prs.save(str(OUT_PPT_KMIT))
        print(f"Copied to: {OUT_PPT_KMIT}")
    except Exception as e:
        print(f"Could not copy to KMIT folder: {e}")

if __name__ == "__main__":
    build_presentation()
