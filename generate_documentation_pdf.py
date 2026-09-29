import os
import sys
import json
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, KeepTogether, HRFlowable, Image
)
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT, TA_JUSTIFY
from reportlab.pdfgen import canvas

# =========================================================================
# COLOR PALETTE & DESIGN SYSTEM (Warm Editorial / Academic Standard)
# =========================================================================
PRIMARY = colors.HexColor("#1E1B4B")      # Deep Indigo (Primary Brand)
SECONDARY = colors.HexColor("#4338CA")    # Royal Slate Violet (Section Banners)
ACCENT = colors.HexColor("#6366F1")       # Lavender Purple (Interactive / Highlight)
TEXT_MAIN = colors.HexColor("#0F172A")    # Slate 900 (High Contrast Text)
TEXT_MUTED = colors.HexColor("#475569")   # Slate 600 (Captions / Secondary Meta)
BG_LIGHT = colors.HexColor("#F8FAFC")     # Slate 50 (Alternate Row Fill)
BG_CARD = colors.HexColor("#FFFFFF")      # Pure White (Card Background)
BORDER_COLOR = colors.HexColor("#CBD5E1") # Slate 300 (Crisp Border)
HEADER_BG = colors.HexColor("#312E81")    # Deep Indigo Header
SUCCESS_CLR = colors.HexColor("#059669")  # Emerald 600 (Implemented Status)
WARN_CLR = colors.HexColor("#D97706")     # Amber 600 (In Progress Status)
INFO_BG = colors.HexColor("#EEF2FF")      # Soft Indigo Tint (Callouts / Highlights)
TAG_BG = colors.HexColor("#F1F5F9")       # Light Slate Tint (Diagram Boxes)

class NumberedCanvas(canvas.Canvas):
    """
    Two-pass canvas to dynamically compute and render running headers, 
    footers, rules, and exact 'Page X of Y' pagination across the document.
    """
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            super().showPage()
        super().save()

    def draw_page_decorations(self, page_count):
        if self._pageNumber == 1:
            return  # Suppress running header/footer on title cover page
        
        self.saveState()
        self.setFont("Helvetica-Bold", 8)
        self.setFillColor(SECONDARY)
        
        # Running Header
        self.drawString(36, 762, "MEMORYWEAVER | SYSTEM ARCHITECTURE & TECHNICAL SPECIFICATION")
        self.setFont("Helvetica", 8)
        self.setFillColor(TEXT_MUTED)
        self.drawRightString(576, 762, "SDC-II PROJECT EVALUATION DOSSIER")
        
        # Header Rule
        self.setStrokeColor(BORDER_COLOR)
        self.setLineWidth(0.75)
        self.line(36, 754, 576, 754)
        
        # Running Footer Rule
        self.line(36, 44, 576, 44)
        
        # Running Footer
        self.setFont("Helvetica", 8)
        self.setFillColor(TEXT_MUTED)
        self.drawString(36, 32, "CONFIDENTIAL & PROPRIETARY — ACADEMIC EVALUATION USE ONLY")
        page_str = f"Page {self._pageNumber} of {page_count}"
        self.drawRightString(576, 32, page_str)
        self.restoreState()

def build_pdf(filename="MemoryWeaver_System_Workflow_Technology_Architecture.pdf"):
    # Page size: Letter (612 x 792 pt). Printable width = 540 pt (36 pt / 0.5 in margins)
    doc = SimpleDocTemplate(
        filename,
        pagesize=letter,
        leftMargin=36,
        rightMargin=36,
        topMargin=46,
        bottomMargin=46
    )
    
    styles = getSampleStyleSheet()
    
    # Custom Typography Styles
    title_style = ParagraphStyle(
        'CoverTitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=24,
        leading=30,
        textColor=PRIMARY,
        alignment=TA_CENTER
    )
    
    subtitle_style = ParagraphStyle(
        'CoverSubtitle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=11,
        leading=16,
        textColor=SECONDARY,
        alignment=TA_CENTER
    )
    
    h1_style = ParagraphStyle(
        'Heading1_Custom',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=12.5,
        leading=16,
        textColor=PRIMARY,
        spaceBefore=8,
        spaceAfter=4,
        keepWithNext=True
    )
    
    h2_style = ParagraphStyle(
        'Heading2_Custom',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=9.5,
        leading=13.5,
        textColor=SECONDARY,
        spaceBefore=6,
        spaceAfter=3,
        keepWithNext=True
    )

    h3_style = ParagraphStyle(
        'Heading3_Custom',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8.5,
        leading=12,
        textColor=TEXT_MAIN,
        spaceBefore=5,
        spaceAfter=2,
        keepWithNext=True
    )
    
    body_style = ParagraphStyle(
        'Body_Custom',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8,
        leading=11.2,
        textColor=TEXT_MAIN,
        alignment=TA_JUSTIFY,
        spaceAfter=4
    )
    
    bullet_style = ParagraphStyle(
        'Bullet_Custom',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8,
        leading=11,
        textColor=TEXT_MAIN,
        leftIndent=10,
        firstLineIndent=-6,
        spaceAfter=2
    )
    
    caption_style = ParagraphStyle(
        'Caption_Custom',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8,
        leading=10.5,
        textColor=SECONDARY,
        alignment=TA_CENTER,
        spaceBefore=4,
        spaceAfter=2
    )

    caption_desc_style = ParagraphStyle(
        'CaptionDesc_Custom',
        parent=styles['Normal'],
        fontName='Helvetica-Oblique',
        fontSize=7.2,
        leading=9.8,
        textColor=TEXT_MUTED,
        alignment=TA_CENTER,
        spaceAfter=6
    )

    table_header_style = ParagraphStyle(
        'TableHeader',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=7.5,
        leading=9.5,
        textColor=colors.white,
        alignment=TA_LEFT
    )

    table_cell_style = ParagraphStyle(
        'TableCell',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=7,
        leading=9.2,
        textColor=TEXT_MAIN,
        alignment=TA_LEFT
    )

    table_cell_bold = ParagraphStyle(
        'TableCellBold',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=7,
        leading=9.2,
        textColor=TEXT_MAIN,
        alignment=TA_LEFT
    )

    callout_style = ParagraphStyle(
        'CalloutText',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=7.5,
        leading=10.5,
        textColor=PRIMARY,
        alignment=TA_LEFT
    )

    story = []

    # =========================================================================
    # COVER / TITLE PAGE (PAGE 1)
    # =========================================================================
    story.append(Spacer(1, 15))
    
    inst_table = Table(
        [[Paragraph("<b>SDC-II CAPSTONE TECHNICAL DOCUMENTATION & ARCHITECTURAL SPECIFICATION</b>", ParagraphStyle('Inst', fontName='Helvetica-Bold', fontSize=8, leading=10, textColor=SECONDARY, alignment=TA_CENTER))]],
        colWidths=[540]
    )
    inst_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), INFO_BG),
        ('BOX', (0,0), (-1,-1), 1, ACCENT),
        ('ALIGN', (0,0), (-1,-1), 'CENTER'),
        ('VALIGN', (0,0), (-1,-1), 'MIDDLE'),
        ('TOPPADDING', (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
    ]))
    story.append(inst_table)
    story.append(Spacer(1, 20))

    story.append(Paragraph("MEMORYWEAVER", title_style))
    story.append(Spacer(1, 5))
    story.append(Paragraph("The Privacy-First Multimodal Personal Memory Operating System", subtitle_style))
    story.append(Spacer(1, 3))
    story.append(Paragraph("System Architecture, Workflow Pipelines, AI Model Inventories & Grounded Retrieval Engine", subtitle_style))
    story.append(Spacer(1, 10))

    story.append(HRFlowable(width="100%", thickness=1.5, color=SECONDARY, spaceBefore=2, spaceAfter=12))

    # Abstract Box
    abstract_text = (
        "<b>EXECUTIVE ABSTRACT:</b> MemoryWeaver is a full-stack, privacy-centric personal memory operating system "
        "engineered to ingest, organize, and synthesize heterogeneous personal artifacts including digital photographs, "
        "home videos, multi-format documents (PDF, DOCX, PPTX, XLSX, TXT, CSV), geographical waypoints, social relationships, "
        "and narrative journals. The platform enforces strict tenancy boundaries via isolated memory workspaces termed "
        "<b>MemSpaces</b>, executes 7-stage multimodal perception pipelines (Microsoft Florence-2, Ultralytics YOLO11n, "
        "InsightFace, DeepFace, PaddleOCR 3.7.0, OpenCLIP ViT-B/32, LAION Aesthetic Predictor) via asynchronous Celery workers, "
        "and performs dense semantic vector indexing in Milvus Lite (384-dimensional <code>all-MiniLM-L6-v2</code> embeddings). "
        "Natural language inquiries are serviced through a Unified Retrieval Orchestrator that merges dense vectors with "
        "structured MongoDB metadata under deterministic multi-factor priority ranking, feeding bounded context into swappable "
        "LLM engines (Local Ollama / Cloud OpenAI) to yield verifiable, zero-hallucination grounded responses with exact source citations."
    )
    abstract_table = Table(
        [[Paragraph(abstract_text, callout_style)]],
        colWidths=[540]
    )
    abstract_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), BG_LIGHT),
        ('BOX', (0,0), (-1,-1), 1, BORDER_COLOR),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
        ('RIGHTPADDING', (0,0), (-1,-1), 10),
        ('TOPPADDING', (0,0), (-1,-1), 8),
        ('BOTTOMPADDING', (0,0), (-1,-1), 8),
    ]))
    story.append(abstract_table)
    story.append(Spacer(1, 15))

    # Metadata Grid
    meta_data = [
        [
            Paragraph("<b>Project Phase:</b> SDC-II Academic Evaluation", table_cell_bold),
            Paragraph("<b>Runtime Node:</b> Node.js 20.x / 22.x (Port 5000)", table_cell_style)
        ],
        [
            Paragraph("<b>Frontend Stack:</b> React 19 + Vite 8.1 SPA", table_cell_bold),
            Paragraph("<b>AI Subsystem:</b> Python 3.11 + Flask (Port 6001)", table_cell_style)
        ],
        [
            Paragraph("<b>Primary Database:</b> MongoDB 6.x+ (Mongoose)", table_cell_bold),
            Paragraph("<b>Vector Store:</b> Milvus Lite (384d Dense Cosine)", table_cell_style)
        ],
        [
            Paragraph("<b>Task Queue:</b> Celery 5.x + Redis Broker", table_cell_bold),
            Paragraph("<b>Object Storage:</b> Cloudinary CDN (Media/Raw)", table_cell_style)
        ],
        [
            Paragraph("<b>LLM Inference:</b> Local Ollama & OpenAI Chat", table_cell_bold),
            Paragraph("<b>Target Audience:</b> Faculty Reviewers & System Architects", table_cell_style)
        ]
    ]
    meta_table = Table(meta_data, colWidths=[260, 260])
    meta_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), BG_CARD),
        ('BOX', (0,0), (-1,-1), 1, BORDER_COLOR),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('TOPPADDING', (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
        ('LEFTPADDING', (0,0), (-1,-1), 8),
        ('RIGHTPADDING', (0,0), (-1,-1), 8),
    ]))
    story.append(meta_table)
    story.append(Spacer(1, 15))

    story.append(Paragraph("<b>Table of Contents Overview</b>", h2_style))
    toc_data = [
        [
            Paragraph("1. Executive Technical Overview<br/>2. System Architecture & Diagram<br/>3. Component Responsibility Matrix<br/>4. Workflow Architecture & Diagram<br/>5. Grounded RAG & Ask Diagram", table_cell_style),
            Paragraph("6. Technology Stack Specification<br/>7. Deep Model Inventory & AI Specs<br/>8. Model-to-Pipeline Mapping Matrix<br/>9. Data Flow & State Transformation<br/>10. Storage Architecture & Schemas", table_cell_style),
            Paragraph("11. Asynchronous Task Lifecycle<br/>12. Service Interaction Contracts<br/>13. Security Boundaries & Isolation<br/>14. Failure Recovery & Error Flows<br/>15. Current vs Planned & Mental Model", table_cell_style)
        ]
    ]
    toc_table = Table(toc_data, colWidths=[180, 180, 180])
    toc_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), BG_LIGHT),
        ('BOX', (0,0), (-1,-1), 0.75, BORDER_COLOR),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('TOPPADDING', (0,0), (-1,-1), 5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 5),
        ('LEFTPADDING', (0,0), (-1,-1), 6),
        ('RIGHTPADDING', (0,0), (-1,-1), 6),
    ]))
    story.append(toc_table)

    story.append(PageBreak())

    # =========================================================================
    # SECTION 1 & 2: OVERVIEW & SYSTEM ARCHITECTURE (PAGE 2)
    # =========================================================================
    story.append(Paragraph("1. MemoryWeaver Technical Overview", h1_style))
    story.append(Paragraph(
        "MemoryWeaver is designed as a personal memory operating system rather than a generic SaaS file storage utility. "
        "Human memories are inherently multimodal, fragmented, and distributed across physical photographs, video clips, "
        "travel tickets, office documents, notes, voice recordings, and interpersonal relationships. MemoryWeaver provides "
        "a unified computational substrate that ingests these unstructured artifacts and transforms them into an interconnected, "
        "semantically searchable knowledge fabric.",
        body_style
    ))
    story.append(Paragraph(
        "<b>The Core Processing Paradigm:</b><br/>"
        "The system operates along a strict, unidirectional transformation lifecycle: <br/>"
        "<b>Multimodal Ingestion [-->] Asynchronous Perception [-->] Semantic Vector & Metadata Representation "
        "[-->] Multi-Provider Retrieval [-->] Bounded Context Grounding [-->] Zero-Hallucination LLM Synthesis.</b>",
        body_style
    ))
    story.append(Paragraph("<b>Primary Architectural Objectives:</b>", h3_style))
    story.append(Paragraph("&bull; <b>Unification of Fragmented Media:</b> Ingest photos, home videos, scanned documents, and notes into cohesive narrative moments.", bullet_style))
    story.append(Paragraph("&bull; <b>Strict Privacy & MemSpace Tenancy:</b> Provide hard data boundaries separating Personal, Family, and Work domains with zero cross-space leakage.", bullet_style))
    story.append(Paragraph("&bull; <b>Autonomous Vision & Face Perception:</b> Execute 7 vision models per image, cluster recurring faces via DBSCAN, and perform temporal keyframe sampling.", bullet_style))
    story.append(Paragraph("&bull; <b>Verifiable Grounded Retrieval (Ask MemoryWeaver):</b> Eliminate hallucination by providing answers strictly backed by retrieved documents and memory cards with clickable citation chips.", bullet_style))
    story.append(Paragraph("&bull; <b>100% Offline Capability:</b> Full local runtime execution using embedded Milvus Lite vectors, local Hugging Face checkpoints, and local Ollama LLMs.", bullet_style))

    story.append(Spacer(1, 4))
    story.append(Paragraph("2. System Architecture", h1_style))
    story.append(Paragraph(
        "MemoryWeaver follows a decoupled, 4-tier layered architecture separating the client interface, API gateway, "
        "asynchronous perception/AI compute engine, and heterogeneous storage systems. Communication across tiers is strictly "
        "orchestrated via authenticated REST protocols, internal API keys, and asynchronous task brokers.",
        body_style
    ))
    story.append(Spacer(1, 4))

    # EMBEDDED SYSTEM ARCHITECTURE DIAGRAM
    if os.path.exists("diagrams/system_architecture.png"):
        story.append(Image("diagrams/system_architecture.png", width=530, height=310))
        story.append(Paragraph("<b>Figure 1: MemoryWeaver Layered 4-Tier System Architecture</b>", caption_style))
        story.append(Paragraph("Diagram illustrates client-to-storage communication across React 19 SPA, Express API Gateway (:5000), Flask AI microservice (:6001), Celery workers + Redis, MongoDB persistence, and Milvus Lite vector database.", caption_desc_style))

    story.append(PageBreak())

    # =========================================================================
    # SECTION 3: SYSTEM COMPONENT INVENTORY (PAGE 3)
    # =========================================================================
    story.append(Paragraph("3. System Component Description", h1_style))
    story.append(Paragraph(
        "Every subsystem within MemoryWeaver has strictly demarcated responsibilities, defined input/output boundaries, "
        "and explicit communication contracts.",
        body_style
    ))

    comp_headers = [
        Paragraph("<b>Component</b>", table_header_style),
        Paragraph("<b>Technology</b>", table_header_style),
        Paragraph("<b>Core Responsibility</b>", table_header_style),
        Paragraph("<b>Inputs [-->] Outputs</b>", table_header_style),
        Paragraph("<b>Comms</b>", table_header_style)
    ]
    
    comp_rows = [
        [
            Paragraph("<b>Frontend SPA</b>", table_cell_bold),
            Paragraph("React 19, Vite, Lucide, Leaflet", table_cell_style),
            Paragraph("Renders responsive UI, MemSpace tenancy state, rich previews, search modals & Ask chat.", table_cell_style),
            Paragraph("<b>In:</b> User actions, files<br/><b>Out:</b> REST API payloads", table_cell_style),
            Paragraph("HTTPS / REST (Sync)", table_cell_style)
        ],
        [
            Paragraph("<b>API Gateway</b>", table_cell_bold),
            Paragraph("Node.js, Express, JWT, Multer", table_cell_style),
            Paragraph("Authenticates requests, validates payloads, enforces MemSpace tenancy, dispatches tasks.", table_cell_style),
            Paragraph("<b>In:</b> Client HTTP reqs<br/><b>Out:</b> JSON envelopes, DB mutations", table_cell_style),
            Paragraph("REST / TCP (Sync)", table_cell_style)
        ],
        [
            Paragraph("<b>Retrieval Orchestrator</b>", table_cell_bold),
            Paragraph("Node.js Service Layer", table_cell_style),
            Paragraph("Fans out queries to Document, Memory, Entity & Place providers; ranks & deduplicates.", table_cell_style),
            Paragraph("<b>In:</b> Query, memSpaceId<br/><b>Out:</b> Ranked candidate context", table_cell_style),
            Paragraph("Internal Call (Sync)", table_cell_style)
        ],
        [
            Paragraph("<b>LLM Abstraction</b>", table_cell_bold),
            Paragraph("OpenAI SDK / Fetch Ollama", table_cell_style),
            Paragraph("Synthesizes grounded answers and query rewrites with strict zero-hallucination rules.", table_cell_style),
            Paragraph("<b>In:</b> Context + Question<br/><b>Out:</b> Grounded answer text", table_cell_style),
            Paragraph("HTTP REST (Sync)", table_cell_style)
        ],
        [
            Paragraph("<b>Flask AI Service</b>", table_cell_bold),
            Paragraph("Python 3.11, Flask (Port 6001)", table_cell_style),
            Paragraph("Provides HTTP bridge to Celery task dispatch, Milvus Lite vector search, and vector cleanup.", table_cell_style),
            Paragraph("<b>In:</b> REST trigger / query<br/><b>Out:</b> Task IDs / Vector hits", table_cell_style),
            Paragraph("HTTP / JSON (Sync)", table_cell_style)
        ],
        [
            Paragraph("<b>Celery Workers</b>", table_cell_bold),
            Paragraph("Celery, Redis broker", table_cell_style),
            Paragraph("Executes asynchronous document ingestion, OCR, Florence-2 captioning, YOLO, InsightFace.", table_cell_style),
            Paragraph("<b>In:</b> Task ID, file URIs<br/><b>Out:</b> DB updates, Milvus vectors", table_cell_style),
            Paragraph("AMQP/Redis (Async)", table_cell_style)
        ],
        [
            Paragraph("<b>Document Engine</b>", table_cell_bold),
            Paragraph("PyPDF2, PyMuPDF, PaddleOCR", table_cell_style),
            Paragraph("Extracts text from digital/scanned docs, chunks with page tracking, embeds via MiniLM.", table_cell_style),
            Paragraph("<b>In:</b> Raw doc binary<br/><b>Out:</b> Chunks, 384d vectors", table_cell_style),
            Paragraph("Python / Celery (Async)", table_cell_style)
        ],
        [
            Paragraph("<b>Vision Engine</b>", table_cell_bold),
            Paragraph("Florence-2, YOLO11, InsightFace", table_cell_style),
            Paragraph("Generates dense captions, 80-class object bounding boxes, 512d face vectors, emotions, OCR.", table_cell_style),
            Paragraph("<b>In:</b> Image/Video frames<br/><b>Out:</b> ImageMetadata records", table_cell_style),
            Paragraph("Python / Celery (Async)", table_cell_style)
        ],
        [
            Paragraph("<b>Vector Store</b>", table_cell_bold),
            Paragraph("Milvus Lite (SQLite embedded)", table_cell_style),
            Paragraph("Indexes 384d document chunk vectors with COSINE distance and metadata scalar filters.", table_cell_style),
            Paragraph("<b>In:</b> Vector + chunk payload<br/><b>Out:</b> Top-k similarity hits", table_cell_style),
            Paragraph("PyMilvus SDK (Sync)", table_cell_style)
        ],
        [
            Paragraph("<b>Primary Database</b>", table_cell_bold),
            Paragraph("MongoDB 6.x, Mongoose", table_cell_style),
            Paragraph("Stores user profiles, MemSpaces, memories, documents, people, places, friendships.", table_cell_style),
            Paragraph("<b>In:</b> BSON documents<br/><b>Out:</b> Query results", table_cell_style),
            Paragraph("Mongoose / Wire (Sync)", table_cell_style)
        ],
        [
            Paragraph("<b>Object CDN</b>", table_cell_bold),
            Paragraph("Cloudinary Media API", table_cell_style),
            Paragraph("Stores high-resolution images, video files, and raw document binaries with signed URLs.", table_cell_style),
            Paragraph("<b>In:</b> Binary multipart streams<br/><b>Out:</b> CDN URLs, public IDs", table_cell_style),
            Paragraph("HTTPS REST (Sync)", table_cell_style)
        ]
    ]

    comp_table = Table([comp_headers] + comp_rows, colWidths=[80, 85, 160, 140, 75])
    comp_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), HEADER_BG),
        ('ALIGN', (0,0), (-1,-1), 'LEFT'),
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ('BOX', (0,0), (-1,-1), 1, BORDER_COLOR),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [BG_CARD, BG_LIGHT]),
        ('TOPPADDING', (0,0), (-1,-1), 3),
        ('BOTTOMPADDING', (0,0), (-1,-1), 3),
        ('LEFTPADDING', (0,0), (-1,-1), 4),
        ('RIGHTPADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(comp_table)
    story.append(Paragraph("<b>Table 1: Comprehensive Subsystem & Component Responsibility Matrix</b>", caption_style))
    story.append(Paragraph("Table defines the technology, architectural mandate, input/output data artifacts, and communication modes across all 11 system components.", caption_desc_style))

    story.append(PageBreak())

    # =========================================================================
    # SECTION 4: WORKFLOW ARCHITECTURE (PAGE 4)
    # =========================================================================
    story.append(Paragraph("4. Workflow Architecture & Processing Lifecycles", h1_style))
    story.append(Paragraph(
        "MemoryWeaver manages multiple distinct asynchronous data processing workflows optimized for specific media modalities. "
        "Unlike synchronous request-response loops, the platform immediately confirms uploads to the user while background "
        "workers execute compute-intensive perception and vectorization tasks.",
        body_style
    ))
    story.append(Spacer(1, 2))

    # EMBEDDED WORKFLOW ARCHITECTURE DIAGRAM
    if os.path.exists("diagrams/workflow_architecture.png"):
        story.append(Image("diagrams/workflow_architecture.png", width=530, height=355))
        story.append(Paragraph("<b>Figure 2: MemoryWeaver Multimodal Workflow & Processing Lifecycle Architecture</b>", caption_style))
        story.append(Paragraph("Diagram illustrates the synchronous upload lifecycle (Workflow A), deep document OCR & Milvus Lite vectorization (Workflow D), and the Unified Multi-Modal Retrieval Orchestration pipeline (Workflow E).", caption_desc_style))

    story.append(PageBreak())

    # =========================================================================
    # WORKFLOWS A, B, C & TABLE 2 (PAGE 5)
    # =========================================================================
    story.append(Paragraph("Workflow A: Memory Creation & Ingestion Lifecycle", h2_style))
    story.append(Paragraph(
        "The Memory Creation flow accepts photos, videos, and documents in a unified single-step interface. "
        "A client-generated idempotency key (<code>requestId</code>) guarantees that network retries never produce duplicate memory records.",
        body_style
    ))

    wf_a_data = [
        [Paragraph("<b>Step</b>", table_header_style), Paragraph("<b>Phase / Action</b>", table_header_style), Paragraph("<b>Execution Mode</b>", table_header_style), Paragraph("<b>Technical Operation</b>", table_header_style)],
        [Paragraph("1", table_cell_bold), Paragraph("Client Form Submission", table_cell_style), Paragraph("Synchronous (UI)", table_cell_style), Paragraph("User submits title, description, tags, and media files with unique <code>requestId</code>.", table_cell_style)],
        [Paragraph("2", table_cell_bold), Paragraph("Upload & Asset Storage", table_cell_style), Paragraph("Synchronous (API)", table_cell_style), Paragraph("Multer streams media to Cloudinary; EXIF metadata, camera make/model & GPS coordinates extracted.", table_cell_style)],
        [Paragraph("3", table_cell_bold), Paragraph("Initial Record Creation", table_cell_style), Paragraph("Synchronous (DB)", table_cell_style), Paragraph("Memory record saved to MongoDB with status <code>Processing</code>; HTTP 201 returned to frontend.", table_cell_style)],
        [Paragraph("4", table_cell_bold), Paragraph("Task Dispatch", table_cell_style), Paragraph("Asynchronous (Flask)", table_cell_style), Paragraph("Express invokes Flask trigger endpoint; Celery tasks <code>process_album</code> or <code>process_document</code> enqueued.", table_cell_style)],
        [Paragraph("5", table_cell_bold), Paragraph("Perception Execution", table_cell_style), Paragraph("Asynchronous (Worker)", table_cell_style), Paragraph("Celery worker downloads assets, executes vision/OCR extractors, generates embeddings & updates DB.", table_cell_style)],
        [Paragraph("6", table_cell_bold), Paragraph("Final Status Transition", table_cell_style), Paragraph("Asynchronous (DB)", table_cell_style), Paragraph("Memory status updated to <code>Ready</code>; auto-cover selected via aesthetic score.", table_cell_style)]
    ]
    wf_a_table = Table(wf_a_data, colWidths=[25, 115, 105, 295])
    wf_a_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), SECONDARY),
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ('BOX', (0,0), (-1,-1), 1, BORDER_COLOR),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [BG_CARD, BG_LIGHT]),
        ('TOPPADDING', (0,0), (-1,-1), 2.5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 2.5),
        ('LEFTPADDING', (0,0), (-1,-1), 4),
        ('RIGHTPADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(wf_a_table)
    story.append(Paragraph("<b>Table 2: Memory Creation Execution Lifecycle</b>", caption_style))
    story.append(Paragraph("Step-by-step breakdown distinguishing client synchronous uploads from asynchronous Celery worker execution.", caption_desc_style))

    story.append(Spacer(1, 2))
    story.append(Paragraph("Workflow B: Multimodal Image Perception Pipeline", h2_style))
    story.append(Paragraph(
        "When an image is processed via <code>tasks.album_tasks.process_album</code>, a master 7-model extraction agent "
        "(<code>AI/extractors/agent.py</code>) executes the following sequence: <br/>"
        "<b>1. OpenCLIP ViT-B/32</b> (<code>laion2b_s34b_b79k</code>) generates a 512d visual embedding for deduplication and clustering. <br/>"
        "<b>2. OpenCLIP ViT-B/32</b> (<code>openai</code> backbone) + <b>LAION Linear Predictor</b> calculates a visual aesthetic score (0.0 to 10.0). <br/>"
        "<b>3. Microsoft Florence-2 Base</b> generates dense scene captions and descriptive visual tags. <br/>"
        "<b>4. Ultralytics YOLO11 Nano</b> (<code>yolo11n.pt</code>) detects objects across 80 COCO categories with bounding boxes and confidence. <br/>"
        "<b>5. InsightFace</b> (<code>buffalo_l</code>) detects human faces, landmarks, and extracts 512d facial recognition vectors. <br/>"
        "<b>6. DeepFace</b> classifies facial emotional expressions (happy, neutral, sad, surprised, angry, fearful). <br/>"
        "<b>7. PaddleOCR 3.7.0</b> extracts visible embedded text, street signs, and document labels. <br/>"
        "<b>Output Persistence:</b> Results are structured into MongoDB <code>ImageMetadata</code> and linked to the parent <code>Memory</code>.",
        body_style
    ))

    story.append(Spacer(1, 2))
    story.append(Paragraph("Workflow C: Video Ingestion & Temporal Keyframe Processing", h2_style))
    story.append(Paragraph(
        "Video ingestion (<code>AI/pipelines/video_tasks.py</code>) handles video files via temporal keyframe sampling: <br/>"
        "&bull; <b>Temporal Sampling:</b> Extracts candidate frames at 45-frame intervals (~1.5s real-world time) to avoid processing redundant identical frames. <br/>"
        "&bull; <b>Pre-Deduplication:</b> Applies frame-level cosine similarity filtering on OpenCLIP embeddings to drop static camera scenes. <br/>"
        "&bull; <b>Vision Analysis:</b> Passes candidate keyframes through YOLO11n object detection, InsightFace face tracking, and Florence-2 captioning. <br/>"
        "&bull; <b>Metadata Aggregation:</b> Merges detected entities, identified persons, and scene descriptions into a temporal event narrative. <br/>"
        "&bull; <b>Status:</b> Keyframe extraction, analysis, and metadata persistence are <code>[IMPLEMENTED + CONNECTED]</code>. "
        "Automated video montage/story rendering is currently <code>[IN PROGRESS]</code>.",
        body_style
    ))

    story.append(PageBreak())

    # =========================================================================
    # WORKFLOW D & E: DOCUMENT & RETRIEVAL (PAGE 6)
    # =========================================================================
    story.append(Paragraph("Workflow D: Deep Document Ingestion, OCR & Vectorization Pipeline", h2_style))
    story.append(Paragraph(
        "The document pipeline (<code>AI/tasks/document_tasks.py</code>) converts heterogeneous business, academic, and personal "
        "documents into searchable dense vector embeddings within Milvus Lite.",
        body_style
    ))

    doc_wf_data = [
        [Paragraph("<b>Pipeline Stage</b>", table_header_style), Paragraph("<b>Target Format / Mechanism</b>", table_header_style), Paragraph("<b>Model / Tool Used</b>", table_header_style), Paragraph("<b>Transformation & Output</b>", table_header_style)],
        [Paragraph("1. Fetch & Validation", table_cell_bold), Paragraph("PDF, DOCX, PPTX, XLSX, TXT, CSV", table_cell_style), Paragraph("Mongoose / Internal API", table_cell_style), Paragraph("Downloads raw document from Cloudinary; rejects legacy .doc/.ppt/.xls.", table_cell_style)],
        [Paragraph("2. Native Text Parsing", table_cell_bold), Paragraph("Digital Documents", table_cell_style), Paragraph("PyPDF2, python-docx, python-pptx, openpyxl", table_cell_style), Paragraph("Extracts digital text stream, page numbers, slide titles, or worksheet rows.", table_cell_style)],
        [Paragraph("3. Scanned PDF OCR", table_cell_bold), Paragraph("Scanned PDF Pages / Images", table_cell_style), Paragraph("PyMuPDF (fitz) + PaddleOCR 3.7.0", table_cell_style), Paragraph("Detects pages lacking text; renders at 2x resolution (Matrix(2,2)) & extracts OCR text.", table_cell_style)],
        [Paragraph("4. Page-Aware Chunking", table_cell_bold), Paragraph("Normalized Text Streams", table_cell_style), Paragraph("Word-boundary chunker", table_cell_style), Paragraph("Chunks text (~1800 chars, 200 overlap) snapping to word boundaries; tracks pageStart/End.", table_cell_style)],
        [Paragraph("5. Dense Embedding", table_cell_bold), Paragraph("Text Chunks", table_cell_style), Paragraph("all-MiniLM-L6-v2", table_cell_style), Paragraph("Encodes each chunk into a normalized 384-dimensional dense float vector.", table_cell_style)],
        [Paragraph("6. Idempotent Upsert", table_cell_bold), Paragraph("Milvus Lite Vector Store", table_cell_style), Paragraph("PyMilvus Client", table_cell_style), Paragraph("Deletes stale vectors for document_id; upserts new chunk records into <code>document_chunks</code>.", table_cell_style)],
        [Paragraph("7. Status Sync", table_cell_bold), Paragraph("Express API / MongoDB", table_cell_style), Paragraph("PUT /api/internal/documents/:id/status", table_cell_style), Paragraph("Updates extractionStatus, ocrStatus, chunkingStatus, embeddingStatus to <code>complete</code>.", table_cell_style)]
    ]
    doc_wf_table = Table(doc_wf_data, colWidths=[90, 110, 130, 210])
    doc_wf_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), HEADER_BG),
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ('BOX', (0,0), (-1,-1), 1, BORDER_COLOR),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [BG_CARD, BG_LIGHT]),
        ('TOPPADDING', (0,0), (-1,-1), 2.5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 2.5),
        ('LEFTPADDING', (0,0), (-1,-1), 4),
        ('RIGHTPADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(doc_wf_table)
    story.append(Paragraph("<b>Table 3: Deep Document Processing & Vector Ingestion Lifecycle</b>", caption_style))
    story.append(Paragraph("Illustrates the complete pipeline from native/OCR extraction to word-boundary chunking, 384d MiniLM embedding, and idempotent Milvus Lite upsert.", caption_desc_style))

    story.append(Spacer(1, 2))
    story.append(Paragraph("Workflow E: Search & Unified Multi-Modal Retrieval", h2_style))
    story.append(Paragraph(
        "MemoryWeaver provides two complementary retrieval paths: <br/>"
        "<b>1. Multi-Entity Global Search (Ctrl + K):</b> Instant multi-index query across MongoDB <code>Memory</code> titles/tags, "
        "<code>Person</code> names, <code>Place</code> locations, and thematic tags scoped to the active MemSpace. <br/>"
        "<b>2. Unified Retrieval Orchestrator (RAG Pipeline):</b> Used by Ask MemoryWeaver to coordinate multi-modal providers: <br/>"
        "&bull; <code>DocumentRetrievalProvider</code>: Executes dense vector similarity search in Milvus Lite (pushed-down scalar filters). <br/>"
        "&bull; <code>EntityRetrievalProvider</code>: Scans <code>Person</code> profiles and identifies all linked memory IDs. <br/>"
        "&bull; <code>PlaceRetrievalProvider</code>: Scans <code>Place</code> coordinates and geographical spots. <br/>"
        "&bull; <code>MemoryStructuredProvider</code>: Performs temporal date-range filtering and metadata matching on MongoDB memories. <br/>"
        "<b>Deterministic Priority Ranking:</b> Candidate results are scored and ranked hierarchically: <br/>"
        "<code>entity_match</code> (Priority 4) &gt; <code>semantic_vector</code> (Priority 3) &gt; <code>temporal_filter</code> (Priority 2) &gt; <code>text_keyword</code> (Priority 1).",
        body_style
    ))

    story.append(PageBreak())

    # =========================================================================
    # SECTION 5: ASK MEMORYWEAVER GROUNDED RAG (PAGE 7)
    # =========================================================================
    story.append(Paragraph("5. Ask MemoryWeaver & Grounded RAG Architecture", h1_style))
    story.append(Paragraph(
        "The Ask MemoryWeaver subsystem enables conversational inquiry over personal memories and documents while enforcing "
        "strict grounding to prevent AI hallucinations. Natural language queries pass through LLM-guided query refinement, "
        "multi-provider retrieval, bounded context formatting, and grounded LLM answer synthesis.",
        body_style
    ))
    story.append(Spacer(1, 2))

    # EMBEDDED ASK RAG ARCHITECTURE DIAGRAM
    if os.path.exists("diagrams/ask_rag_architecture.png"):
        story.append(Image("diagrams/ask_rag_architecture.png", width=530, height=275))
        story.append(Paragraph("<b>Figure 3: Ask MemoryWeaver Grounded Retrieval & Answer Synthesis Pipeline</b>", caption_style))
        story.append(Paragraph("Diagram illustrates the query refinement layer, multi-provider vector/metadata retrieval, bounded context formatting (<16k chars), and grounded LLM answer synthesis with verifiable citation chips.", caption_desc_style))

    story.append(Spacer(1, 2))
    story.append(Paragraph(
        "<b>Anti-Hallucination Grounding Guarantee:</b><br/>"
        "If no candidate chunks or memories match the query with sufficient confidence, the orchestrator bypasses LLM inference "
        "entirely and returns <code>{ status: 'no_context' }</code>. The UI honestly presents a zero-data empty state without "
        "fabricating answers or suggesting synthetic memories.",
        body_style
    ))

    story.append(PageBreak())

    # =========================================================================
    # SECTION 6: TECHNOLOGY STACK SPECIFICATION (PAGE 8)
    # =========================================================================
    story.append(Paragraph("6. Comprehensive Technology Stack", h1_style))
    story.append(Paragraph(
        "MemoryWeaver utilizes a modern, resilient technology stack combining lightweight reactive web interfaces, "
        "high-throughput asynchronous task processing, embedded vector storage, and state-of-the-art multimodal AI checkpoints.",
        body_style
    ))

    tech_headers = [
        Paragraph("<b>Domain</b>", table_header_style),
        Paragraph("<b>Technology / Package</b>", table_header_style),
        Paragraph("<b>Exact Version / Spec</b>", table_header_style),
        Paragraph("<b>Architectural Mandate & Role in MemoryWeaver</b>", table_header_style)
    ]

    tech_rows = [
        [
            Paragraph("<b>Frontend Core</b>", table_cell_bold),
            Paragraph("React, ReactDOM, Vite", table_cell_style),
            Paragraph("React 19.2.8, Vite 8.1.1", table_cell_style),
            Paragraph("Component-driven single page application with modern concurrent rendering and hot module reloading.", table_cell_style)
        ],
        [
            Paragraph("<b>Frontend UI & Maps</b>", table_cell_bold),
            Paragraph("Lucide React, React-Leaflet, Leaflet", table_cell_style),
            Paragraph("lucide-react 1.28, leaflet 1.9.4", table_cell_style),
            Paragraph("Editorial UI iconography, interactive GPS map visualizations for places and geotagged memory clusters.", table_cell_style)
        ],
        [
            Paragraph("<b>Frontend Routing & Auth</b>", table_cell_bold),
            Paragraph("React Router, React OAuth Google", table_cell_style),
            Paragraph("react-router-dom 7.18, @react-oauth 0.13", table_cell_style),
            Paragraph("Client routing with AuthGuard and MemSpaceGuard; Google OAuth One-Tap authentication.", table_cell_style)
        ],
        [
            Paragraph("<b>Backend Runtime</b>", table_cell_bold),
            Paragraph("Node.js, Express.js", table_cell_style),
            Paragraph("Node 20.x / 22.x, Express 4.x", table_cell_style),
            Paragraph("Core REST API gateway (Port 5000), routing, JWT authentication, unified retrieval orchestration.", table_cell_style)
        ],
        [
            Paragraph("<b>Backend Storage SDKs</b>", table_cell_bold),
            Paragraph("Mongoose, Cloudinary SDK", table_cell_style),
            Paragraph("mongoose 8.x, cloudinary 2.x", table_cell_style),
            Paragraph("ODM for MongoDB schemas, compound indexing, asset streaming and signed CDN URL generation.", table_cell_style)
        ],
        [
            Paragraph("<b>Primary Database</b>", table_cell_bold),
            Paragraph("MongoDB Community Server", table_cell_style),
            Paragraph("MongoDB 6.0+ (Port 27017)", table_cell_style),
            Paragraph("Primary document database holding Users, MemSpaces, Memories, Documents, People, Places, Notifications.", table_cell_style)
        ],
        [
            Paragraph("<b>Vector Database</b>", table_cell_bold),
            Paragraph("Milvus Lite (pymilvus / milvus-lite)", table_cell_style),
            Paragraph("pymilvus 2.4+, COSINE metric", table_cell_style),
            Paragraph("Embedded SQLite-backed vector database (memory.db) storing 384d document chunk vectors with scalar filtering.", table_cell_style)
        ],
        [
            Paragraph("<b>AI Subsystem Runtime</b>", table_cell_bold),
            Paragraph("Python, Flask, PyTorch", table_cell_style),
            Paragraph("Python 3.11.x, PyTorch 2.x, Flask 3.x", table_cell_style),
            Paragraph("Microservice bridge (Port 6001), neural network inference runtime, GPU/CPU acceleration.", table_cell_style)
        ],
        [
            Paragraph("<b>Task Queue & Broker</b>", table_cell_bold),
            Paragraph("Celery, Redis / RabbitMQ", table_cell_style),
            Paragraph("Celery 5.x, Redis 7.x (or AMQP 5672)", table_cell_style),
            Paragraph("Distributed asynchronous job queue running document ingestion, video keyframe sampling, and image AI pipelines.", table_cell_style)
        ],
        [
            Paragraph("<b>Document Processing</b>", table_cell_bold),
            Paragraph("PyMuPDF, PyPDF2, python-docx, openpyxl", table_cell_style),
            Paragraph("PyMuPDF 1.24+, PyPDF2 3.0+", table_cell_style),
            Paragraph("Native text parsing for PDF/Office formats; 2x rasterization for scanned PDF pages requiring OCR.", table_cell_style)
        ],
        [
            Paragraph("<b>LLM Inference Providers</b>", table_cell_bold),
            Paragraph("Ollama (Local) & OpenAI API", table_cell_style),
            Paragraph("Ollama 0.3+, openai 4.x", table_cell_style),
            Paragraph("Swappable language model backends: local offline inference (llama3, gpt-oss:20b) or cloud API (gpt-4o, gpt-4o-mini).", table_cell_style)
        ],
        [
            Paragraph("<b>Speech & Voice</b>", table_cell_bold),
            Paragraph("OpenAI Whisper / MediaRecorder", table_cell_style),
            Paragraph("whisper-1 cloud API", table_cell_style),
            Paragraph("In-browser microphone voice dictation and speech-to-text audio transcription via /api/voice/transcribe.", table_cell_style)
        ]
    ]

    tech_table = Table([tech_headers] + tech_rows, colWidths=[95, 115, 105, 225])
    tech_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), HEADER_BG),
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ('BOX', (0,0), (-1,-1), 1, BORDER_COLOR),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [BG_CARD, BG_LIGHT]),
        ('TOPPADDING', (0,0), (-1,-1), 2.5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 2.5),
        ('LEFTPADDING', (0,0), (-1,-1), 4),
        ('RIGHTPADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(tech_table)
    story.append(Paragraph("<b>Table 4: Comprehensive Technology Stack & Dependency Matrix</b>", caption_style))
    story.append(Paragraph("Details the exact package versions, operational layers, and architectural mandates across frontend, backend, AI compute, and storage systems.", caption_desc_style))

    story.append(PageBreak())

    # =========================================================================
    # SECTION 7: DEEP MODEL INVENTORY & AI SPECIFICATIONS (PAGE 9)
    # =========================================================================
    story.append(Paragraph("7. Deep Model Inventory & AI Specifications", h1_style))
    story.append(Paragraph(
        "MemoryWeaver employs a verified suite of 10 specialized artificial intelligence and machine learning models. "
        "Every model is strictly tied to concrete code extractors in the <code>AI/</code> engine.",
        body_style
    ))

    model_headers = [
        Paragraph("<b>Model Name</b>", table_header_style),
        Paragraph("<b>Exact Checkpoint / ID</b>", table_header_style),
        Paragraph("<b>Modality & Type</b>", table_header_style),
        Paragraph("<b>Input [-->] Output</b>", table_header_style),
        Paragraph("<b>Pipeline Stage & Mandate</b>", table_header_style)
    ]

    model_rows = [
        [
            Paragraph("<b>OpenCLIP ViT-B-32</b>", table_cell_bold),
            Paragraph("<code>laion2b_s34b_b79k</code>", table_cell_style),
            Paragraph("Vision Transformer (512d Embedding)", table_cell_style),
            Paragraph("<b>In:</b> 224x224 RGB image<br/><b>Out:</b> 512d float vector", table_cell_style),
            Paragraph("<b>Image Deduplication:</b> Generates visual embeddings for cosine clustering and deduplication.", table_cell_style)
        ],
        [
            Paragraph("<b>OpenCLIP ViT-B-32</b>", table_cell_bold),
            Paragraph("<code>openai</code> backbone", table_cell_style),
            Paragraph("Vision Backbone (Linear Feature)", table_cell_style),
            Paragraph("<b>In:</b> 224x224 RGB image<br/><b>Out:</b> 512d visual features", table_cell_style),
            Paragraph("<b>Aesthetic Backbone:</b> Feeds feature representation into the LAION aesthetic linear scorer.", table_cell_style)
        ],
        [
            Paragraph("<b>LAION Aesthetic</b>", table_cell_bold),
            Paragraph("<code>sa_0_4_vit_b_32_linear.pth</code>", table_cell_style),
            Paragraph("Linear Regression Scorer", table_cell_style),
            Paragraph("<b>In:</b> 512d CLIP features<br/><b>Out:</b> Float score (0.0 - 10.0)", table_cell_style),
            Paragraph("<b>Best-Photo Picker:</b> Scores visual quality to automatically select memory cover photos.", table_cell_style)
        ],
        [
            Paragraph("<b>Microsoft Florence-2</b>", table_cell_bold),
            Paragraph("<code>florence2-base</code> (local)", table_cell_style),
            Paragraph("Vision-Language Sequence-to-Seq", table_cell_style),
            Paragraph("<b>In:</b> RGB image + prompt<br/><b>Out:</b> Detailed text caption", table_cell_style),
            Paragraph("<b>Scene Captioning:</b> Generates rich descriptive captions and scene context for memories.", table_cell_style)
        ],
        [
            Paragraph("<b>Ultralytics YOLO11n</b>", table_cell_bold),
            Paragraph("<code>yolo11n.pt</code> (5.6 MB)", table_cell_style),
            Paragraph("Object Detector (CNN/Anchor-Free)", table_cell_style),
            Paragraph("<b>In:</b> 640x640 RGB image<br/><b>Out:</b> 80-class bboxes + conf", table_cell_style),
            Paragraph("<b>Object Detection:</b> Identifies persons, vehicles, animals, food, and items in photos/videos.", table_cell_style)
        ],
        [
            Paragraph("<b>InsightFace</b>", table_cell_bold),
            Paragraph("<code>buffalo_l</code> model pack", table_cell_style),
            Paragraph("Face Detection & ArcFace (512d)", table_cell_style),
            Paragraph("<b>In:</b> RGB image crop<br/><b>Out:</b> 512d face vector + bbox", table_cell_style),
            Paragraph("<b>Face Recognition:</b> Extracts facial vectors for DBSCAN identity clustering across albums.", table_cell_style)
        ],
        [
            Paragraph("<b>DeepFace Emotion</b>", table_cell_bold),
            Paragraph("<code>facial_expression_model_weights.h5</code>", table_cell_style),
            Paragraph("Facial Expression CNN", table_cell_style),
            Paragraph("<b>In:</b> Aligned face crop<br/><b>Out:</b> 7-class emotion probs", table_cell_style),
            Paragraph("<b>Emotion Tagging:</b> Detects emotional valence (happy, neutral, sad) for moment recall.", table_cell_style)
        ],
        [
            Paragraph("<b>PaddleOCR 3.7.0</b>", table_cell_bold),
            Paragraph("<code>PP-OCRv5_server_det</code><br/><code>en_PP-OCRv5_mobile_rec</code>", table_cell_style),
            Paragraph("Two-Stage Optical Char Recog", table_cell_style),
            Paragraph("<b>In:</b> Image / 2x PDF raster<br/><b>Out:</b> Text lines + bboxes", table_cell_style),
            Paragraph("<b>Image & Document OCR:</b> Extracts text from scanned documents, street signs, and receipts.", table_cell_style)
        ],
        [
            Paragraph("<b>all-MiniLM-L6-v2</b>", table_cell_bold),
            Paragraph("HuggingFace / SentenceTransformers", table_cell_style),
            Paragraph("BERT-based Bi-Encoder (384d)", table_cell_style),
            Paragraph("<b>In:</b> Text chunk (<=512 tok)<br/><b>Out:</b> 384d dense float vector", table_cell_style),
            Paragraph("<b>Dense Vector RAG:</b> Encodes document chunks into 384d vectors for Milvus Lite similarity.", table_cell_style)
        ],
        [
            Paragraph("<b>OpenAI Whisper-1</b>", table_cell_bold),
            Paragraph("Cloud API (<code>whisper-1</code>)", table_cell_style),
            Paragraph("Encoder-Decoder Speech-to-Text", table_cell_style),
            Paragraph("<b>In:</b> Audio stream (WAV/MP3)<br/><b>Out:</b> Normalized transcript", table_cell_style),
            Paragraph("<b>Voice Dictation:</b> Transcribes spoken voice queries and audio memory notes via /api/voice.", table_cell_style)
        ],
        [
            Paragraph("<b>Local Ollama LLMs</b>", table_cell_bold),
            Paragraph("<code>llama3:latest</code> / <code>gpt-oss:20b</code>", table_cell_style),
            Paragraph("Autoregressive Decoder LLM", table_cell_style),
            Paragraph("<b>In:</b> Bounded context prompt<br/><b>Out:</b> 2-3 sentence answer", table_cell_style),
            Paragraph("<b>Offline Grounded Chat:</b> Synthesizes answers strictly from retrieved context without cloud egress.", table_cell_style)
        ],
        [
            Paragraph("<b>OpenAI Chat LLMs</b>", table_cell_bold),
            Paragraph("<code>gpt-4o</code> / <code>gpt-4o-mini</code>", table_cell_style),
            Paragraph("Multimodal Mixture-of-Experts", table_cell_style),
            Paragraph("<b>In:</b> Bounded context prompt<br/><b>Out:</b> Grounded answer + JSON", table_cell_style),
            Paragraph("<b>Cloud Grounded Chat:</b> Fast, low-latency grounded question answering and query refinement.", table_cell_style)
        ]
    ]

    model_table = Table([model_headers] + model_rows, colWidths=[90, 110, 105, 105, 130])
    model_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), HEADER_BG),
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ('BOX', (0,0), (-1,-1), 1, BORDER_COLOR),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [BG_CARD, BG_LIGHT]),
        ('TOPPADDING', (0,0), (-1,-1), 2.5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 2.5),
        ('LEFTPADDING', (0,0), (-1,-1), 4),
        ('RIGHTPADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(model_table)
    story.append(Paragraph("<b>Table 5: Verified Deep Model Inventory & Technical Specifications</b>", caption_style))
    story.append(Paragraph("Exhaustive inventory of every AI model utilized in the active codebase, including exact checkpoint identifiers, dimensionality, and input/output contracts.", caption_desc_style))

    story.append(PageBreak())

    # =========================================================================
    # SECTION 8 & 9: MODEL MAPPING & DATA FLOW (PAGE 10)
    # =========================================================================
    story.append(Paragraph("8. Model-to-Pipeline Mapping Matrix", h1_style))
    story.append(Paragraph(
        "The following matrix maps every verified model to its exact execution stage, trigger mechanism, storage target, and retrieval role.",
        body_style
    ))

    map_headers = [
        Paragraph("<b>Pipeline</b>", table_header_style),
        Paragraph("<b>Stage</b>", table_header_style),
        Paragraph("<b>Model / Checkpoint</b>", table_header_style),
        Paragraph("<b>Trigger Mechanism</b>", table_header_style),
        Paragraph("<b>Persisted Where</b>", table_header_style),
        Paragraph("<b>Retrieval?</b>", table_header_style)
    ]

    map_rows = [
        [
            Paragraph("<b>Image Pipeline</b>", table_cell_bold),
            Paragraph("Visual Embedding", table_cell_style),
            Paragraph("OpenCLIP ViT-B-32 (laion2b)", table_cell_style),
            Paragraph("Celery <code>process_album</code>", table_cell_style),
            Paragraph("MongoDB <code>ImageMetadata.clip</code>", table_cell_style),
            Paragraph("Yes (Dedup / Cluster)", table_cell_style)
        ],
        [
            Paragraph("<b>Image Pipeline</b>", table_cell_bold),
            Paragraph("Aesthetic Scoring", table_cell_style),
            Paragraph("LAION Linear + ViT-B-32", table_cell_style),
            Paragraph("Celery <code>process_album</code>", table_cell_style),
            Paragraph("MongoDB <code>ImageMetadata.aesthetic</code>", table_cell_style),
            Paragraph("Yes (Cover Picker)", table_cell_style)
        ],
        [
            Paragraph("<b>Image Pipeline</b>", table_cell_bold),
            Paragraph("Dense Captioning", table_cell_style),
            Paragraph("Microsoft Florence-2 Base", table_cell_style),
            Paragraph("Celery <code>process_album</code>", table_cell_style),
            Paragraph("MongoDB <code>ImageMetadata.caption</code>", table_cell_style),
            Paragraph("Yes (Keyword & RAG)", table_cell_style)
        ],
        [
            Paragraph("<b>Image Pipeline</b>", table_cell_bold),
            Paragraph("Object Detection", table_cell_style),
            Paragraph("Ultralytics YOLO11n", table_cell_style),
            Paragraph("Celery <code>process_album</code>", table_cell_style),
            Paragraph("MongoDB <code>ImageMetadata.objects</code>", table_cell_style),
            Paragraph("Yes (Entity / Tag Filter)", table_cell_style)
        ],
        [
            Paragraph("<b>Image Pipeline</b>", table_cell_bold),
            Paragraph("Face Recognition", table_cell_style),
            Paragraph("InsightFace (buffalo_l)", table_cell_style),
            Paragraph("Celery <code>process_album</code>", table_cell_style),
            Paragraph("MongoDB <code>ImageMetadata.faces</code>", table_cell_style),
            Paragraph("Yes (DBSCAN / Person)", table_cell_style)
        ],
        [
            Paragraph("<b>Image Pipeline</b>", table_cell_bold),
            Paragraph("Emotion Analysis", table_cell_style),
            Paragraph("DeepFace (facial_expression)", table_cell_style),
            Paragraph("Celery <code>process_album</code>", table_cell_style),
            Paragraph("MongoDB <code>ImageMetadata.emotions</code>", table_cell_style),
            Paragraph("Yes (Valence Filter)", table_cell_style)
        ],
        [
            Paragraph("<b>Image Pipeline</b>", table_cell_bold),
            Paragraph("Embedded OCR", table_cell_style),
            Paragraph("PaddleOCR 3.7.0", table_cell_style),
            Paragraph("Celery <code>process_album</code>", table_cell_style),
            Paragraph("MongoDB <code>ImageMetadata.ocr</code>", table_cell_style),
            Paragraph("Yes (Text Search)", table_cell_style)
        ],
        [
            Paragraph("<b>Video Pipeline</b>", table_cell_bold),
            Paragraph("Keyframe Perception", table_cell_style),
            Paragraph("YOLO11n + Florence-2 + Face", table_cell_style),
            Paragraph("Celery <code>process_video</code>", table_cell_style),
            Paragraph("MongoDB <code>ImageMetadata</code> (per frame)", table_cell_style),
            Paragraph("Yes (Video Search)", table_cell_style)
        ],
        [
            Paragraph("<b>Document Pipeline</b>", table_cell_bold),
            Paragraph("Scanned OCR", table_cell_style),
            Paragraph("PyMuPDF 2x + PaddleOCR", table_cell_style),
            Paragraph("Celery <code>process_document</code>", table_cell_style),
            Paragraph("MongoDB <code>Document.pages</code>", table_cell_style),
            Paragraph("Yes (Text & Embed)", table_cell_style)
        ],
        [
            Paragraph("<b>Document Pipeline</b>", table_cell_bold),
            Paragraph("Dense Embedding", table_cell_style),
            Paragraph("all-MiniLM-L6-v2 (384d)", table_cell_style),
            Paragraph("Celery <code>process_document</code>", table_cell_style),
            Paragraph("Milvus Lite <code>document_chunks</code>", table_cell_style),
            Paragraph("<b>Yes (Vector RAG)</b>", table_cell_style)
        ],
        [
            Paragraph("<b>Ask MemoryWeaver</b>", table_cell_bold),
            Paragraph("Query Refinement", table_cell_style),
            Paragraph("OpenAI / Ollama LLM", table_cell_style),
            Paragraph("Express <code>POST /api/ask</code>", table_cell_style),
            Paragraph("Ephemeral Query Memory", table_cell_style),
            Paragraph("Yes (Prompt Rewriter)", table_cell_style)
        ],
        [
            Paragraph("<b>Ask MemoryWeaver</b>", table_cell_bold),
            Paragraph("Grounded Synthesis", table_cell_style),
            Paragraph("OpenAI / Ollama LLM", table_cell_style),
            Paragraph("Express <code>POST /api/ask</code>", table_cell_style),
            Paragraph("Client View (Response JSON)", table_cell_style),
            Paragraph("Yes (Answer Generator)", table_cell_style)
        ]
    ]

    map_table = Table([map_headers] + map_rows, colWidths=[80, 85, 115, 100, 110, 50])
    map_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), HEADER_BG),
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ('BOX', (0,0), (-1,-1), 1, BORDER_COLOR),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [BG_CARD, BG_LIGHT]),
        ('TOPPADDING', (0,0), (-1,-1), 2.5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 2.5),
        ('LEFTPADDING', (0,0), (-1,-1), 4),
        ('RIGHTPADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(map_table)
    story.append(Paragraph("<b>Table 6: Model-to-Pipeline Execution & Persistence Mapping Matrix</b>", caption_style))
    story.append(Paragraph("Explicit mapping connecting each neural model to its triggering task, storage destination, and downstream retrieval role.", caption_desc_style))

    story.append(Spacer(1, 2))
    story.append(Paragraph("9. Data Flow & State Transformation", h1_style))
    story.append(Paragraph(
        "Data undergoes progressive transformation across 8 discrete states, maintaining strict lineage and origin metadata:",
        body_style
    ))

    df_text = (
        "<b>[1. Raw Binary Input]</b> User uploads JPG, PNG, MP4, PDF, DOCX, XLSX, TXT via Multipart form [-->] <br/>"
        "<b>[2. Stored Media & EXIF]</b> Persisted in Cloudinary; GPS coordinates, camera model, and capture timestamp extracted [-->] <br/>"
        "<b>[3. Structured Metadata]</b> Memory record saved to MongoDB with title, tags, and MemSpace boundary [-->] <br/>"
        "<b>[4. Extracted Multimodal Perception]</b> Florence-2 captions, YOLO11 objects, InsightFace 512d vectors, and PaddleOCR text saved to <code>ImageMetadata</code> [-->] <br/>"
        "<b>[5. Page-Aware Document Chunks]</b> Normalized text chunked into ~1800 character blocks tracking exact pageStart/End [-->] <br/>"
        "<b>[6. Dense Vector Indexing]</b> Encoded into 384d MiniLM vectors and indexed into Milvus Lite <code>document_chunks</code> [-->] <br/>"
        "<b>[7. Retrieved Context Assembly]</b> Top-k candidate vectors merged with MongoDB Person/Place records and formatted into structured context blocks [-->] <br/>"
        "<b>[8. Grounded LLM Response]</b> Synthesized into a factual 2-3 sentence answer with exact source citations linking to documents and memory cards."
    )
    df_table = Table([[Paragraph(df_text, callout_style)]], colWidths=[540])
    df_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,-1), BG_LIGHT),
        ('BOX', (0,0), (-1,-1), 1, SECONDARY),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
        ('RIGHTPADDING', (0,0), (-1,-1), 10),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
    ]))
    story.append(df_table)

    story.append(PageBreak())

    # =========================================================================
    # SECTION 10 & 11: STORAGE & ASYNC TASK LIFECYCLE (PAGE 11)
    # =========================================================================
    story.append(Paragraph("10. Storage Architecture & Data Schemas", h1_style))
    story.append(Paragraph(
        "MemoryWeaver employs three complementary storage engines: MongoDB for relational/document metadata, "
        "Milvus Lite for dense vector indexing, and Cloudinary for media asset delivery.",
        body_style
    ))

    store_headers = [
        Paragraph("<b>Data Entity</b>", table_header_style),
        Paragraph("<b>Storage Engine</b>", table_header_style),
        Paragraph("<b>Schema / Collection Format</b>", table_header_style),
        Paragraph("<b>Lifecycle & Retention</b>", table_header_style),
        Paragraph("<b>Core Purpose</b>", table_header_style)
    ]

    store_rows = [
        [
            Paragraph("<b>User Accounts</b>", table_cell_bold),
            Paragraph("MongoDB", table_cell_style),
            Paragraph("<code>User</code> (bcrypt password, Google auth)", table_cell_style),
            Paragraph("Permanent (until deletion)", table_cell_style),
            Paragraph("User authentication, preferences, onboarding state.", table_cell_style)
        ],
        [
            Paragraph("<b>MemSpaces</b>", table_cell_bold),
            Paragraph("MongoDB", table_cell_style),
            Paragraph("<code>MemSpace</code> (userId, tags, contributors)", table_cell_style),
            Paragraph("Permanent (cascading merge/delete)", table_cell_style),
            Paragraph("Hard data tenancy boundaries for memories & docs.", table_cell_style)
        ],
        [
            Paragraph("<b>Memories</b>", table_cell_bold),
            Paragraph("MongoDB", table_cell_style),
            Paragraph("<code>Memory</code> (media array, timeline, tags)", table_cell_style),
            Paragraph("Permanent (user managed)", table_cell_style),
            Paragraph("Core narrative records, EXIF metadata, covers.", table_cell_style)
        ],
        [
            Paragraph("<b>Documents</b>", table_cell_bold),
            Paragraph("MongoDB", table_cell_style),
            Paragraph("<code>Document</code> (pages, chunks, status flags)", table_cell_style),
            Paragraph("Permanent (linked to Memory)", table_cell_style),
            Paragraph("Tracks extraction, OCR, and vectorization status.", table_cell_style)
        ],
        [
            Paragraph("<b>Document Vectors</b>", table_cell_bold),
            Paragraph("Milvus Lite", table_cell_style),
            Paragraph("<code>document_chunks</code> (384d COSINE, scalar filters)", table_cell_style),
            Paragraph("Purged/Reindexed atomically", table_cell_style),
            Paragraph("Dense semantic vector retrieval for Ask MemoryWeaver.", table_cell_style)
        ],
        [
            Paragraph("<b>AI Vision Metadata</b>", table_cell_bold),
            Paragraph("MongoDB", table_cell_style),
            Paragraph("<code>ImageMetadata</code> (captions, CLIP, faces, YOLO)", table_cell_style),
            Paragraph("Permanent (per image ID)", table_cell_style),
            Paragraph("Stores raw AI perception outputs for search & RAG.", table_cell_style)
        ],
        [
            Paragraph("<b>Face Clusters</b>", table_cell_bold),
            Paragraph("MongoDB", table_cell_style),
            Paragraph("<code>FaceCluster</code> (512d centroid, crops, personId)", table_cell_style),
            Paragraph("Updated via DBSCAN run", table_cell_style),
            Paragraph("Enables interactive face labeling in People view.", table_cell_style)
        ],
        [
            Paragraph("<b>People & Places</b>", table_cell_bold),
            Paragraph("MongoDB", table_cell_style),
            Paragraph("<code>Person</code>, <code>Place</code> (relations, geo coords)", table_cell_style),
            Paragraph("Permanent (MemSpace scoped)", table_cell_style),
            Paragraph("Knowledge graph entities for structured retrieval.", table_cell_style)
        ],
        [
            Paragraph("<b>Raw Media Assets</b>", table_cell_bold),
            Paragraph("Cloudinary", table_cell_style),
            Paragraph("Images, Videos, Raw document binaries", table_cell_style),
            Paragraph("Permanent (CDN cached)", table_cell_style),
            Paragraph("High-resolution media streaming & thumbnail delivery.", table_cell_style)
        ]
    ]

    store_table = Table([store_headers] + store_rows, colWidths=[85, 75, 130, 105, 145])
    store_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), HEADER_BG),
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ('BOX', (0,0), (-1,-1), 1, BORDER_COLOR),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [BG_CARD, BG_LIGHT]),
        ('TOPPADDING', (0,0), (-1,-1), 2.5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 2.5),
        ('LEFTPADDING', (0,0), (-1,-1), 4),
        ('RIGHTPADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(store_table)
    story.append(Paragraph("<b>Table 7: Storage Architecture & Entity Persistence Matrix</b>", caption_style))
    story.append(Paragraph("Details the target storage engines, schema designs, retention lifecycles, and functional purposes across all data entities.", caption_desc_style))

    story.append(Spacer(1, 2))
    story.append(Paragraph("11. Asynchronous Processing & Worker Lifecycle", h1_style))
    story.append(Paragraph(
        "Heavy perception and embedding workloads run asynchronously via Celery off the Node.js event loop: <br/>"
        "&bull; <b>Concurrency Model:</b> Celery workers run with <code>--pool=solo</code> on Windows development environments to prevent "
        "file-lock contention on Milvus Lite's embedded SQLite database file (<code>AI/memory.db</code>). <br/>"
        "&bull; <b>Atomic Task Locking:</b> Document re-indexing uses a 5-minute atomic lock window on <code>POST /api/documents/:id/retry</code> "
        "to prevent multiple concurrent workers from processing the same document. <br/>"
        "&bull; <b>Idempotent Vector Upsert:</b> Prior to inserting new embeddings, <code>delete_document_vectors</code> purges all pre-existing vectors "
        "for the target <code>document_id</code>, guaranteeing that re-indexing or text shrinkage leaves zero orphaned vectors in Milvus Lite. <br/>"
        "&bull; <b>Partial Failure Tolerance:</b> If vision perception fails on one image in an album, the error is recorded in <code>ImageMetadata</code> "
        "while the remaining photos continue processing. The parent memory transitions to <code>Ready</code> with available assets.",
        body_style
    ))

    story.append(PageBreak())

    # =========================================================================
    # SECTION 12, 13, 14: INTERACTION, SECURITY & ERROR FLOWS (PAGE 12)
    # =========================================================================
    story.append(Paragraph("12. API & Service Interaction Topology", h1_style))
    story.append(Paragraph(
        "The system maintains strict network boundaries across services: <br/>"
        "&bull; <b>React Frontend &lt;--&gt; Express Gateway (Port 5000):</b> Authenticated via JWT Bearer tokens in the <code>Authorization</code> header. "
        "All mutation requests pass the active <code>memSpaceId</code> in the payload or query parameters. <br/>"
        "&bull; <b>Express Gateway &lt;--&gt; Flask AI Microservice (Port 6001):</b> Internal service-to-service communication protected by "
        "the <code>X-Service-Key</code> header matching <code>SERVICE_API_KEY</code>. <br/>"
        "&bull; <b>Flask AI Service &lt;--&gt; Celery Workers:</b> Job dispatch via Redis message broker (<code>celery_app.py</code>). <br/>"
        "&bull; <b>Celery Workers &lt;--&gt; Express Gateway:</b> Status callbacks via protected internal endpoint <code>PUT /api/internal/documents/:id/status</code>.",
        body_style
    ))

    story.append(Spacer(1, 2))
    story.append(Paragraph("13. Security Boundaries & Multi-Tenant Data Isolation", h1_style))
    story.append(Paragraph(
        "Security and privacy are enforced at every architectural tier: <br/>"
        "&bull; <b>JWT Session Authentication:</b> Passwords hashed using bcrypt (10 salt rounds). JWT tokens signed with HMAC-SHA256 and verified via Express middleware. <br/>"
        "&bull; <b>MemSpace Multi-Tenancy:</b> Every database query explicitly asserts <code>{ userId, memSpaceId }</code>. Users cannot read or mutate memories belonging to another MemSpace without an approved contributor role (<code>viewer</code>, <code>editor</code>, <code>admin</code>). <br/>"
        "&bull; <b>Pushed-Down Vector Filtering:</b> Milvus Lite vector queries include scalar filter expressions <code>user_id == '...' and mem_space_id == '...'</code>, preventing cross-tenant vector contamination at the database level. <br/>"
        "&bull; <b>Per-Memory Friend Restrictions:</b> The <code>restrictedUsers</code> array on each Memory allows users to selectively hide sensitive memories from specific accepted friends.",
        body_style
    ))

    story.append(Spacer(1, 2))
    story.append(Paragraph("14. Error Handling & Failure Recovery Matrix", h1_style))
    story.append(Paragraph(
        "The system implements graceful degradation and comprehensive recovery pathways across all failure modes:",
        body_style
    ))

    err_headers = [
        Paragraph("<b>Failure Mode</b>", table_header_style),
        Paragraph("<b>Detection Point</b>", table_header_style),
        Paragraph("<b>System Recovery Behavior</b>", table_header_style),
        Paragraph("<b>User Impact & UI State</b>", table_header_style)
    ]

    err_rows = [
        [
            Paragraph("<b>Upload Interruption</b>", table_cell_bold),
            Paragraph("Multer / Express upload", table_cell_style),
            Paragraph("Multer cleans up temp files; transaction aborted; no partial memory created.", table_cell_style),
            Paragraph("Immediate error toast; user prompted to retry upload.", table_cell_style)
        ],
        [
            Paragraph("<b>Worker Crash</b>", table_cell_bold),
            Paragraph("Celery task exception", table_cell_style),
            Paragraph("Document status marked <code>failed</code> with error text; unlock window clears after 5 min.", table_cell_style),
            Paragraph("Document card displays 'Failed' badge with one-click 'Retry Processing' button.", table_cell_style)
        ],
        [
            Paragraph("<b>Scanned PDF Missing Text</b>", table_cell_bold),
            Paragraph("PyPDF2 extraction", table_cell_style),
            Paragraph("Detects zero character length; triggers PyMuPDF 2x rasterizer and PaddleOCR fallback.", table_cell_style),
            Paragraph("Transparent to user; document marked <code>origin: 'ocr'</code>.", table_cell_style)
        ],
        [
            Paragraph("<b>Zero Retrieval Context</b>", table_cell_bold),
            Paragraph("Unified Retrieval Orchestrator", table_cell_style),
            Paragraph("Candidate pool empty; API returns <code>{ status: 'no_context' }</code> without calling LLM.", table_cell_style),
            Paragraph("UI displays honest 'No information found in your memories' state; zero hallucination.", table_cell_style)
        ],
        [
            Paragraph("<b>LLM Provider Offline</b>", table_cell_bold),
            Paragraph("llmProvider.js fetch", table_cell_style),
            Paragraph("Catches connection timeout or connection refused; returns HTTP 503 Service Unavailable.", table_cell_style),
            Paragraph("UI displays 'LLM Service Offline' banner with instructions to start Ollama or configure API key.", table_cell_style)
        ],
        [
            Paragraph("<b>Memory Deletion Cleanup</b>", table_cell_bold),
            Paragraph("DELETE /api/memories/:id", table_cell_style),
            Paragraph("Cascading deletion: purges Cloudinary CDN, deletes Milvus vectors, removes MongoDB records.", table_cell_style),
            Paragraph("Item removed immediately from UI; vector database stays clean of orphan embeddings.", table_cell_style)
        ]
    ]

    err_table = Table([err_headers] + err_rows, colWidths=[95, 100, 185, 160])
    err_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), HEADER_BG),
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ('BOX', (0,0), (-1,-1), 1, BORDER_COLOR),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [BG_CARD, BG_LIGHT]),
        ('TOPPADDING', (0,0), (-1,-1), 2.5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 2.5),
        ('LEFTPADDING', (0,0), (-1,-1), 4),
        ('RIGHTPADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(err_table)
    story.append(Paragraph("<b>Table 8: Comprehensive Error Handling & Failure Recovery Matrix</b>", caption_style))
    story.append(Paragraph("Specifies detection mechanisms, automated system recovery actions, and user-facing UI degradation states across failure modes.", caption_desc_style))

    story.append(PageBreak())

    # =========================================================================
    # SECTION 15 & 16: STATUS MATRIX & DECISIONS (PAGE 13)
    # =========================================================================
    story.append(Paragraph("15. Current vs Planned Architecture Matrix", h1_style))
    story.append(Paragraph(
        "To ensure absolute academic rigor for SDC-II evaluation, the following table strictly delineates implemented, "
        "partially implemented, and future planned capabilities.",
        body_style
    ))

    status_headers = [
        Paragraph("<b>Architectural Subsystem</b>", table_header_style),
        Paragraph("<b>Capability / Module</b>", table_header_style),
        Paragraph("<b>Status</b>", table_header_style),
        Paragraph("<b>Technical Verification & Details</b>", table_header_style)
    ]

    status_rows = [
        [
            Paragraph("<b>Core Workspace</b>", table_cell_bold),
            Paragraph("MemSpace Tenancy & Dashboard", table_cell_style),
            Paragraph("<b>[IMPLEMENTED]</b>", ParagraphStyle('St1', parent=table_cell_style, textColor=SUCCESS_CLR)),
            Paragraph("Full MemSpace isolation, creation, contributor invites, merging, and metrics.", table_cell_style)
        ],
        [
            Paragraph("<b>Media Ingestion</b>", table_cell_bold),
            Paragraph("One-Step Upload & EXIF", table_cell_style),
            Paragraph("<b>[IMPLEMENTED]</b>", ParagraphStyle('St2', parent=table_cell_style, textColor=SUCCESS_CLR)),
            Paragraph("Multipart streaming to Cloudinary, EXIF/GPS extraction, client idempotency keys.", table_cell_style)
        ],
        [
            Paragraph("<b>Image AI Perception</b>", table_cell_bold),
            Paragraph("7-Model Vision Pipeline", table_cell_style),
            Paragraph("<b>[IMPLEMENTED]</b>", ParagraphStyle('St3', parent=table_cell_style, textColor=SUCCESS_CLR)),
            Paragraph("Florence-2, YOLO11n, InsightFace, DeepFace, PaddleOCR, OpenCLIP, LAION aesthetic.", table_cell_style)
        ],
        [
            Paragraph("<b>Face Clustering</b>", table_cell_bold),
            Paragraph("DBSCAN Face Identification", table_cell_style),
            Paragraph("<b>[IMPLEMENTED]</b>", ParagraphStyle('St4', parent=table_cell_style, textColor=SUCCESS_CLR)),
            Paragraph("Groups 512d InsightFace vectors across albums; interactive labeling dialog in People view.", table_cell_style)
        ],
        [
            Paragraph("<b>Document Engine</b>", table_cell_bold),
            Paragraph("Multi-Format Parsing & OCR", table_cell_style),
            Paragraph("<b>[IMPLEMENTED]</b>", ParagraphStyle('St5', parent=table_cell_style, textColor=SUCCESS_CLR)),
            Paragraph("PDF, DOCX, PPTX, XLSX, TXT, CSV; PyMuPDF 2x raster + PaddleOCR fallback for scans.", table_cell_style)
        ],
        [
            Paragraph("<b>Vector Storage & RAG</b>", table_cell_bold),
            Paragraph("Milvus Lite & MiniLM 384d", table_cell_style),
            Paragraph("<b>[IMPLEMENTED]</b>", ParagraphStyle('St6', parent=table_cell_style, textColor=SUCCESS_CLR)),
            Paragraph("Page-aware chunking, 384d dense embeddings in Milvus Lite <code>document_chunks</code>.", table_cell_style)
        ],
        [
            Paragraph("<b>Ask MemoryWeaver</b>", table_cell_bold),
            Paragraph("Unified Grounded Q&A", table_cell_style),
            Paragraph("<b>[IMPLEMENTED]</b>", ParagraphStyle('St7', parent=table_cell_style, textColor=SUCCESS_CLR)),
            Paragraph("Query refinement, multi-provider retrieval, verifiable citation cards, Ollama & OpenAI.", table_cell_style)
        ],
        [
            Paragraph("<b>Social System</b>", table_cell_bold),
            Paragraph("Friendships & Privacy Lists", table_cell_style),
            Paragraph("<b>[IMPLEMENTED]</b>", ParagraphStyle('St8', parent=table_cell_style, textColor=SUCCESS_CLR)),
            Paragraph("Bilateral friend requests, shared stats, and per-memory <code>restrictedUsers</code> privacy lists.", table_cell_style)
        ],
        [
            Paragraph("<b>Video Montage AI</b>", table_cell_bold),
            Paragraph("Automated Story Generation", table_cell_style),
            Paragraph("<b>[IN PROGRESS]</b>", ParagraphStyle('St9', parent=table_cell_style, textColor=WARN_CLR)),
            Paragraph("Keyframe sampling & vision extractors complete; automated video montage rendering in progress.", table_cell_style)
        ],
        [
            Paragraph("<b>Knowledge Graph</b>", table_cell_bold),
            Paragraph("Live Neo4j Graph-RAG", table_cell_style),
            Paragraph("<b>[PLANNED]</b>", ParagraphStyle('St10', parent=table_cell_style, textColor=TEXT_MUTED)),
            Paragraph("Standalone ingestion script (<code>kg_ingest.py</code>) exists; live graph traversal RAG planned.", table_cell_style)
        ],
        [
            Paragraph("<b>Authentication</b>", table_cell_bold),
            Paragraph("Two-Factor Auth (2FA / TOTP)", table_cell_style),
            Paragraph("<b>[PLANNED]</b>", ParagraphStyle('St11', parent=table_cell_style, textColor=TEXT_MUTED)),
            Paragraph("TOTP Authenticator App support planned for post-SDC-II production release.", table_cell_style)
        ]
    ]

    status_table = Table([status_headers] + status_rows, colWidths=[90, 110, 85, 255])
    status_table.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), HEADER_BG),
        ('VALIGN', (0,0), (-1,-1), 'TOP'),
        ('BOX', (0,0), (-1,-1), 1, BORDER_COLOR),
        ('INNERGRID', (0,0), (-1,-1), 0.5, BORDER_COLOR),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [BG_CARD, BG_LIGHT]),
        ('TOPPADDING', (0,0), (-1,-1), 2.5),
        ('BOTTOMPADDING', (0,0), (-1,-1), 2.5),
        ('LEFTPADDING', (0,0), (-1,-1), 4),
        ('RIGHTPADDING', (0,0), (-1,-1), 4),
    ]))
    story.append(status_table)
    story.append(Paragraph("<b>Table 9: Subsystem Implementation Status & Maturity Matrix</b>", caption_style))
    story.append(Paragraph("Strict academic classification separating fully operational components from in-progress modules and planned roadmap milestones.", caption_desc_style))

    story.append(Spacer(1, 2))
    story.append(Paragraph("16. Key Architectural Decisions & Trade-Offs", h1_style))
    story.append(Paragraph(
        "<b>1. Embedded Milvus Lite vs Dedicated Vector Cluster:</b> <br/>"
        "&bull; <i>Rationale:</i> Enables 100% private, self-contained local execution without requiring a distributed Docker cluster. <br/>"
        "&bull; <i>Trade-off:</i> Single-process SQLite file locks require Celery workers to run with <code>--pool=solo</code> during local development. <br/>"
        "<b>2. Swappable Dual LLM Provider (Local Ollama + OpenAI):</b> <br/>"
        "&bull; <i>Rationale:</i> Guarantees complete data privacy for sensitive personal memories while offering high-speed cloud inference when desired. <br/>"
        "&bull; <i>Trade-off:</i> Local models require dedicated host RAM/VRAM; API provides graceful 503 fallback if Ollama is offline. <br/>"
        "<b>3. Deterministic Multi-Provider Ranking vs Pure Vector Search:</b> <br/>"
        "&bull; <i>Rationale:</i> Pure vector search frequently fails on specific temporal dates or exact personal names. Combining <code>entity_match</code> "
        "and <code>temporal_filter</code> with <code>semantic_vector</code> ensures predictable, highly accurate retrieval.",
        body_style
    ))

    story.append(PageBreak())

    # =========================================================================
    # SECTION 17, 18, 19: END-TO-END MENTAL MODEL & GLOSSARY (PAGE 14)
    # =========================================================================
    story.append(Paragraph("17. Comprehensive End-to-End System Mental Model", h1_style))
    story.append(Paragraph(
        "Figure 4 presents the unified, one-page mental model of the complete MemoryWeaver architecture across all operational layers:",
        body_style
    ))
    story.append(Spacer(1, 2))

    # EMBEDDED END-TO-END MENTAL MODEL DIAGRAM
    if os.path.exists("diagrams/end_to_end_architecture.png"):
        story.append(Image("diagrams/end_to_end_architecture.png", width=530, height=330))
        story.append(Paragraph("<b>Figure 4: Comprehensive End-to-End System Mental Model & Data Ingestion/Retrieval Journey</b>", caption_style))
        story.append(Paragraph("One-page architectural mental model illustrating the complete lifecycle from user ingestion and perception to retrieval and grounded answer synthesis.", caption_desc_style))

    story.append(Spacer(1, 2))
    story.append(Paragraph("18. Technical Glossary", h1_style))
    story.append(Paragraph(
        "&bull; <b>MemSpace:</b> An isolated tenancy partition within MemoryWeaver separating personal, family, or work memories and documents. <br/>"
        "&bull; <b>Retrieval-Augmented Generation (RAG):</b> An AI architecture that retrieves verifiable documents/memories to ground LLM responses. <br/>"
        "&bull; <b>Dense Embedding:</b> A continuous numerical vector (e.g. 384d MiniLM, 512d CLIP/ArcFace) capturing semantic meaning in mathematical space. <br/>"
        "&bull; <b>DBSCAN:</b> Density-Based Spatial Clustering of Applications with Noise; used to group facial embeddings into identity clusters. <br/>"
        "&bull; <b>Milvus Lite:</b> Embedded, SQLite-backed vector database engine running in-process for lightweight, zero-dependency vector indexing. <br/>"
        "&bull; <b>Page-Aware Chunking:</b> Document text splitting algorithm that snaps to word boundaries while preserving exact starting and ending page numbers. <br/>"
        "&bull; <b>Context Grounding:</b> Enforcing strict LLM prompting boundaries such that models only answer using verified retrieved evidence.",
        body_style
    ))

    story.append(Spacer(1, 2))
    story.append(Paragraph("19. System Summary & SDC-II Evaluation Conclusion", h1_style))
    story.append(Paragraph(
        "MemoryWeaver represents a comprehensive, production-grade realization of a personal memory operating system. "
        "By fusing modern web engineering (React 19, Express, MongoDB) with asynchronous distributed task queues (Celery, Redis), "
        "multimodal computer vision (Florence-2, YOLO11, InsightFace, DeepFace, PaddleOCR), dense embedded vector storage (Milvus Lite), "
        "and verifiable grounded retrieval (Ask MemoryWeaver with Local Ollama & OpenAI), the project demonstrates exceptional "
        "architectural rigor, strict privacy enforcement, and end-to-end technical cohesion suitable for SDC-II academic evaluation.",
        body_style
    ))

    # Build Document
    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"PDF successfully generated: {filename}")

if __name__ == "__main__":
    build_pdf()
