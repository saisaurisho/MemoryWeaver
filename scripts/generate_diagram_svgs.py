"""
Generates high-resolution, modern SVG diagrams for MemoryWeaver's 14 architectural diagrams.
Style: Professional dark mode, crisp typography, consistent color palette, explicit legends.
Fidelity: Matches actual implemented code and verified product architecture.
"""

import os
from pathlib import Path

OUT_DIR = Path("docs/diagrams")
OUT_DIR.mkdir(parents=True, exist_ok=True)

# Common styling constants
BG_COLOR = "#0F172A"       # Dark slate
CARD_BG = "#1E293B"        # Slate-800
CARD_BORDER = "#334155"    # Slate-700
TEXT_MAIN = "#F8FAFC"      # Slate-50
TEXT_MUTED = "#94A3B8"     # Slate-400
ACCENT_CYAN = "#38BDF8"    # Sky-400
ACCENT_BLUE = "#60A5FA"    # Blue-400
ACCENT_PURPLE = "#A855F7"  # Purple-500
ACCENT_EMERALD = "#34D399" # Emerald-400
ACCENT_AMBER = "#FBBF24"   # Amber-400
ACCENT_ROSE = "#FB7185"    # Rose-400

def create_svg_wrapper(width, height, title, subtitle, content, legend=None):
    legend_svg = ""
    if legend:
        items = "".join([
            f'<rect x="{60 + i*170}" y="{height - 35}" width="14" height="14" rx="3" fill="{col}"/>'
            f'<text x="{82 + i*170}" y="{height - 23}" font-family="Inter, system-ui, sans-serif" font-size="12" fill="{TEXT_MUTED}">{lbl}</text>'
            for i, (col, lbl) in enumerate(legend)
        ])
        legend_svg = f'<g id="legend"><rect x="40" y="{height - 48}" width="{width - 80}" height="34" rx="6" fill="#111827" stroke="#374151" stroke-width="1"/>{items}</g>'

    raw_svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="100%" height="100%">
  <defs>
    <linearGradient id="headerGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="{ACCENT_CYAN}"/>
      <stop offset="100%" stop-color="{ACCENT_PURPLE}"/>
    </linearGradient>
    <marker id="arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="{ACCENT_CYAN}" />
    </marker>
    <marker id="arrow-emerald" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="{ACCENT_EMERALD}" />
    </marker>
    <marker id="arrow-purple" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="{ACCENT_PURPLE}" />
    </marker>
    <marker id="arrow-rose" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="{ACCENT_ROSE}" />
    </marker>
    <marker id="arrow-amber" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="{ACCENT_AMBER}" />
    </marker>
    <marker id="arrow-muted" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 8 5 L 0 9 z" fill="{TEXT_MUTED}" />
    </marker>
  </defs>

  <!-- Background -->
  <rect width="{width}" height="{height}" fill="{BG_COLOR}"/>

  <!-- Title Block -->
  <rect x="40" y="24" width="{width - 80}" height="70" rx="10" fill="{CARD_BG}" stroke="{CARD_BORDER}" stroke-width="1.5"/>
  <text x="64" y="55" font-family="Inter, system-ui, sans-serif" font-weight="700" font-size="22" fill="url(#headerGrad)">{title}</text>
  <text x="64" y="78" font-family="Inter, system-ui, sans-serif" font-size="13" fill="{TEXT_MUTED}">{subtitle}</text>

  <!-- Main Content -->
  <g id="diagram-content">
    {content}
  </g>

  <!-- Legend -->
  {legend_svg}
</svg>"""
    import re
    return re.sub(r'&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[a-fA-F0-9]+);)', '&amp;', raw_svg)

def card(x, y, w, h, title, subtitle=None, badge=None, border_color=CARD_BORDER, bg_color=CARD_BG, title_color=TEXT_MAIN):
    sub_svg = f'<text x="{x + 16}" y="{y + 44}" font-family="Inter, system-ui, sans-serif" font-size="12" fill="{TEXT_MUTED}">{subtitle}</text>' if subtitle else ""
    badge_svg = ""
    if badge:
        badge_svg = f'<rect x="{x + w - 90}" y="{y + 12}" width="78" height="20" rx="4" fill="{badge[1]}"/><text x="{x + w - 51}" y="{y + 26}" font-family="Inter, system-ui, sans-serif" font-size="10" font-weight="600" fill="#FFFFFF" text-anchor="middle">{badge[0]}</text>'

    return f"""
    <rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{bg_color}" stroke="{border_color}" stroke-width="1.5"/>
    <text x="{x + 16}" y="{y + 26}" font-family="Inter, system-ui, sans-serif" font-weight="600" font-size="14" fill="{title_color}">{title}</text>
    {badge_svg}
    {sub_svg}
    """

def arrow(x1, y1, x2, y2, label=None, marker="arrow", stroke=ACCENT_CYAN, stroke_width="2", dash=None):
    dash_attr = f'stroke-dasharray="{dash}"' if dash else ""
    lbl_svg = ""
    if label:
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2 - 8
        lbl_svg = f'<text x="{mx}" y="{my}" font-family="Inter, system-ui, sans-serif" font-size="11" fill="{TEXT_MUTED}" text-anchor="middle">{label}</text>'
    return f"""
    <line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{stroke}" stroke-width="{stroke_width}" marker-end="url(#{marker})" {dash_attr}/>
    {lbl_svg}
    """

# -------------------------------------------------------------
# 01 System Architecture
# -------------------------------------------------------------
def gen_01():
    w, h = 1200, 750
    c = []
    c.append(card(60, 130, 320, 170, "Frontend Client", "React 19 + Vite SPA (Port 5173)", ("CLIENT", ACCENT_BLUE)))
    c.append('<text x="76" y="210" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Contexts: Auth, MemSpace, Toast</text>')
    c.append('<text x="76" y="232" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Pages: Dashboard, Memories, Ask, Journals</text>')
    c.append('<text x="76" y="254" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Modals: Video Player, Source Picker, Detail</text>')
    c.append('<text x="76" y="276" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• REST & Signed Media Streaming (JWT)</text>')

    c.append(card(440, 130, 420, 250, "Express Backend API", "Node.js + Express (Port 5000)", ("CORE API", ACCENT_CYAN)))
    c.append('<text x="456" y="210" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Route Scoping: userId + memSpaceId</text>')
    c.append('<text x="456" y="232" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Unified Retrieval Orchestrator (6 Providers)</text>')
    c.append('<text x="456" y="254" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Target Resolver & Relevance Scorer (Person/Rel)</text>')
    c.append('<text x="456" y="276" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Ask Conversations & Message Persistence</text>')
    c.append('<text x="456" y="298" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Friendship Authorization & Cloudinary Signing</text>')
    c.append('<text x="456" y="320" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Swappable LLM Provider (OpenAI / Ollama)</text>')
    c.append('<text x="456" y="342" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Signed Streaming Endpoints & Error Sanitizer</text>')

    c.append(card(920, 130, 220, 100, "MongoDB Atlas", "Primary Document Store", ("DATABASE", ACCENT_EMERALD)))
    c.append(card(920, 250, 220, 100, "Cloudinary CDN", "Authenticated Asset Storage", ("MEDIA", ACCENT_AMBER)))
    c.append(card(920, 370, 220, 100, "Neo4j AuraDB", "Knowledge Graph (GraphRAG)", ("GRAPH", ACCENT_PURPLE)))

    c.append(card(440, 420, 420, 95, "Flask Trigger Service", "Python Microservice (Port 6001)", ("GATEWAY", ACCENT_BLUE)))
    c.append('<text x="456" y="480" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Authenticated task dispatch via X-Service-Key</text>')
    c.append('<text x="456" y="500" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Python RAG bridge (/retrieve/rag, /milvus/legacy)</text>')

    c.append(card(60, 560, 320, 120, "Redis Message Broker", "Task Queue (Port 6379)", ("BROKER", ACCENT_ROSE)))
    c.append('<text x="76" y="625" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Broker URL: redis://localhost:6379/0</text>')
    c.append('<text x="76" y="645" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Queues: metadata, video_journal, video_metadata</text>')

    c.append(card(440, 560, 420, 120, "Celery AI Workers", "Asynchronous Processing & Compilation", ("ASYNC", ACCENT_EMERALD)))
    c.append('<text x="456" y="625" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Vision: Florence-2, YOLO11, InsightFace, DeepFace</text>')
    c.append('<text x="456" y="645" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Text/Doc: PaddleOCR, PyMuPDF, MiniLM-L6</text>')
    c.append('<text x="456" y="665" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Video: Memory Selection + Story Agent + Composer</text>')

    c.append(card(920, 560, 220, 120, "Milvus Lite", "Local Vector Store (384d)", ("VECTORS", ACCENT_CYAN)))

    c.append(arrow(380, 210, 440, 210, "REST / JWT"))
    c.append(arrow(860, 180, 920, 180, "Mongoose"))
    c.append(arrow(860, 290, 920, 290, "SDK / Signed"))
    c.append(arrow(860, 390, 920, 390, "Live / Fallback"))
    c.append(arrow(650, 380, 650, 420, "HTTP Trigger (Key)"))
    c.append(arrow(440, 470, 220, 560, "Enqueue Task"))
    c.append(arrow(380, 620, 440, 620, "Consume Task"))
    c.append(arrow(860, 620, 920, 620, "Dense Search"))

    legend = [
        (ACCENT_BLUE, "Frontend"),
        (ACCENT_CYAN, "Express API"),
        (ACCENT_ROSE, "Redis Broker"),
        (ACCENT_EMERALD, "Workers & DB"),
        (ACCENT_PURPLE, "Neo4j AuraDB"),
        (ACCENT_AMBER, "Cloudinary"),
    ]
    return create_svg_wrapper(w, h, "01 · System Architecture", "Verified multi-tier architecture with Redis-backed Celery async processing and multi-tenant scoping", "\n".join(c), legend)

# -------------------------------------------------------------
# 02 User Flow
# -------------------------------------------------------------
def gen_02():
    w, h = 1200, 700
    c = []
    c.append(card(60, 130, 200, 110, "1. Landing & Auth", "Signup / Login / OAuth", ("ENTRY", ACCENT_BLUE)))
    c.append('<text x="76" y="200" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">• JWT Auth & Session</text>')
    c.append('<text x="76" y="218" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">• MemSpace Resolution</text>')

    c.append(card(300, 130, 200, 110, "2. Dashboard", "Overview & Quick Actions", ("HUB", ACCENT_CYAN)))
    c.append('<text x="316" y="200" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">• Recent Memories</text>')
    c.append('<text x="316" y="218" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">• Quick Search & Stats</text>')

    c.append(card(540, 130, 260, 110, "3. Memories & Documents", "Upload & Exploration", ("CONTENT", ACCENT_EMERALD)))
    c.append('<text x="556" y="200" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">• Ingestion: Photos, Videos, PDFs</text>')
    c.append('<text x="556" y="218" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">• Progress & Status Badges</text>')

    c.append(card(840, 130, 300, 110, "4. People, Places, Timeline", "Entity Views & Clustering", ("ENTITIES", ACCENT_PURPLE)))
    c.append('<text x="856" y="200" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">• Recognized Faces & Cluster Mgmt</text>')
    c.append('<text x="856" y="218" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">• Geo Spots & Chronological Flow</text>')

    # Step 5 & 6
    c.append(card(160, 340, 380, 160, "5. Ask MemoryWeaver", "Conversational Memory Assistant", ("CONVERSATION", ACCENT_CYAN)))
    c.append('<text x="176" y="415" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Natural language queries ("Photos of Tulasi")</text>')
    c.append('<text x="176" y="435" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Persistent conversation history & messages</text>')
    c.append('<text x="176" y="455" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Grounded LLM response with signed media cards</text>')
    c.append('<text x="176" y="475" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Source picker: own & authorized friend memories</text>')

    c.append(card(660, 340, 380, 160, "6. Video Journal Creation", "Synthesis from Selected Sources", ("ACTION", ACCENT_AMBER)))
    c.append('<text x="676" y="415" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• One-click journal generation from retrieved context</text>')
    c.append('<text x="676" y="435" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Source conversation ID & memory IDs linked</text>')
    c.append('<text x="676" y="455" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Asynchronous rendering (Celery worker)</text>')
    c.append('<text x="676" y="475" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Real-time progress polling & failure detection</text>')

    # Step 7
    c.append(card(400, 540, 400, 110, "7. Journals Page & Player", "Playback & Management", ("DELIVERY", ACCENT_EMERALD)))
    c.append('<text x="416" y="605" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Watch HD 1080p MP4 via signed byte-range streaming</text>')
    c.append('<text x="416" y="625" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Filter: Ready, Generating, Failed | Delete / Retry</text>')

    c.append(arrow(260, 185, 300, 185, ""))
    c.append(arrow(500, 185, 540, 185, ""))
    c.append(arrow(800, 185, 840, 185, ""))
    c.append(arrow(400, 240, 350, 340, "Ask Query"))
    c.append(arrow(540, 420, 660, 420, "Select Sources"))
    c.append(arrow(850, 500, 600, 540, "Ready"))

    legend = [
        (ACCENT_BLUE, "Auth"),
        (ACCENT_CYAN, "Navigation & Ask"),
        (ACCENT_EMERALD, "Content & Journals"),
        (ACCENT_PURPLE, "Entities"),
        (ACCENT_AMBER, "Video Generation"),
    ]
    return create_svg_wrapper(w, h, "02 · User Flow & Experience Journey", "User navigation paths across core functional domains and conversational journal creation", "\n".join(c), legend)

# -------------------------------------------------------------
# 03 Memory Ingestion
# -------------------------------------------------------------
def gen_03():
    w, h = 1200, 650
    c = []
    stages = [
        ("1. Upload & Validate", "Client Upload", "MemSpace & File Validation\nIdempotency (requestId)", ACCENT_BLUE, 60),
        ("2. Cloudinary Store", "Asset Ingestion", "Upload type: authenticated\nPublic ID: memoryweaver/*", ACCENT_AMBER, 290),
        ("3. Memory Draft", "Mongo Record", "status: Creating\nInitial Media Items saved", ACCENT_CYAN, 520),
        ("4. Async Dispatch", "Flask / Redis", "POST /trigger/album\nmetadata_extraction_queue", ACCENT_ROSE, 750),
        ("5. Processing Ready", "State Finalized", "status: Ready\nEmbeddings & KG Synced", ACCENT_EMERALD, 980),
    ]

    for title, badge_lbl, desc, col, x in stages:
        c.append(card(x, 150, 190, 140, title, None, (badge_lbl, col)))
        lines = desc.split("\n")
        for i, l in enumerate(lines):
            c.append(f'<text x="{x + 14}" y="{215 + i*20}" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">• {l}</text>')

    c.append(arrow(250, 220, 290, 220))
    c.append(arrow(480, 220, 520, 220))
    c.append(arrow(710, 220, 750, 220))
    c.append(arrow(940, 220, 980, 220))

    # Async AI Substeps Box below
    c.append(card(160, 340, 880, 210, "Detailed Async Processing Substeps (Celery Worker: process_album)", "Idempotent extraction and reconciliation", ("CELERY PIPELINE", ACCENT_PURPLE)))
    substeps = [
        ("A. Vision & Captions", "Florence-2 dense captions\nYOLO11 object bounding boxes"),
        ("B. Faces & People", "InsightFace 512d embeddings\nDeepFace verification & DBSCAN"),
        ("C. Text Extraction", "PaddleOCR text on photos\nEXIF datetime & GPS extraction"),
        ("D. Event & Graph Sync", "Temporal clustering & Events\nNeo4j graph write & reconcil."),
    ]
    for i, (st, sd) in enumerate(substeps):
        sx = 190 + i*210
        c.append(card(sx, 400, 195, 120, st, None, None, CARD_BORDER, "#0B1329", ACCENT_CYAN))
        for j, sl in enumerate(sd.split("\n")):
            c.append(f'<text x="{sx + 10}" y="{445 + j*20}" font-family="Inter, sans-serif" font-size="11" fill="#94A3B8">• {sl}</text>')

    legend = [
        (ACCENT_BLUE, "Client Validation"),
        (ACCENT_AMBER, "Cloudinary"),
        (ACCENT_CYAN, "MongoDB"),
        (ACCENT_ROSE, "Queue Dispatch"),
        (ACCENT_PURPLE, "AI Processing"),
        (ACCENT_EMERALD, "Ready State"),
    ]
    return create_svg_wrapper(w, h, "03 · Memory Ingestion Pipeline", "Synchronous intake, secure authenticated media upload, and asynchronous worker orchestration", "\n".join(c), legend)

# -------------------------------------------------------------
# 04 AI Processing Pipeline
# -------------------------------------------------------------
def gen_04():
    w, h = 1200, 720
    c = []
    # Ingestion input
    c.append(card(60, 140, 220, 180, "Media Ingestion", "Photos, Videos, Documents", ("INPUT", ACCENT_BLUE)))
    c.append('<text x="76" y="215" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• High-res JPEG / PNG</text>')
    c.append('<text x="76" y="237" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• MP4 video keyframes</text>')
    c.append('<text x="76" y="259" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Multi-page PDF docs</text>')
    c.append('<text x="76" y="281" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• EXIF metadata parsing</text>')

    # 4 processing columns
    models = [
        ("Vision & Captions", "Florence-2 & OpenCLIP", ["Florence-2 dense captions", "OpenCLIP 512d embeddings", "Visual concept tags", "Scene classification"], ACCENT_CYAN, 320),
        ("Object & Quality", "YOLO11 & LAION", ["YOLO11 object detection", "80 COCO concept classes", "Bounding box normalization", "LAION aesthetic score (0-1)"], ACCENT_EMERALD, 530),
        ("Biometrics & Identity", "InsightFace & DeepFace", ["InsightFace 512d face embeds", "DeepFace verification", "Pose & frontal filtering", "DBSCAN FaceClustering"], ACCENT_PURPLE, 740),
        ("Text & Document OCR", "PaddleOCR & PyMuPDF", ["PyMuPDF native text", "PaddleOCR scanned fallback", "Page-level extraction", "MiniLM-L6 dense embeddings"], ACCENT_AMBER, 950),
    ]

    for title, sub, bullets, col, x in models:
        c.append(card(x, 140, 195, 230, title, sub, None, CARD_BORDER, CARD_BG, col))
        for i, b in enumerate(bullets):
            c.append(f'<text x="{x + 12}" y="{215 + i*24}" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">• {b}</text>')

    c.append(arrow(280, 230, 320, 230))
    c.append(arrow(280, 230, 530, 230))
    c.append(arrow(280, 230, 740, 230))
    c.append(arrow(280, 230, 950, 230))

    # Downstream sinks
    c.append(card(160, 450, 400, 170, "MongoDB Metadata & Clusters", "Mongoose Persistence", ("PRIMARY", ACCENT_EMERALD)))
    c.append('<text x="176" y="520" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• ImageMetadata: caption, clip, objects, faces, ocr</text>')
    c.append('<text x="176" y="542" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• FaceCluster: centroid, personId, occurrences</text>')
    c.append('<text x="176" y="564" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Event: reconciled cluster, dateStart, mediaIds</text>')
    c.append('<text x="176" y="586" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Document: pages[], chunks[], embeddingStatus</text>')

    c.append(card(640, 450, 440, 170, "Multi-Index Storage Layer", "Vector & Graph Systems", ("RETRIEVAL", ACCENT_PURPLE)))
    c.append('<text x="656" y="520" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Milvus Lite: 384d document chunk vectors</text>')
    c.append('<text x="656" y="542" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Neo4j AuraDB: live GraphRAG knowledge graph</text>')
    c.append('<text x="656" y="564" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Graph Sync: userId:memSpaceId:type:localId keys</text>')
    c.append('<text x="656" y="586" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Resilient Fallback: offline-safe retrieval</text>')

    c.append(arrow(530, 370, 360, 450, "Persist"))
    c.append(arrow(740, 370, 860, 450, "Index"))

    legend = [
        (ACCENT_BLUE, "Input"),
        (ACCENT_CYAN, "Vision"),
        (ACCENT_EMERALD, "Objects & DB"),
        (ACCENT_PURPLE, "Faces & Graph"),
        (ACCENT_AMBER, "OCR & Docs"),
    ]
    return create_svg_wrapper(w, h, "04 · AI Processing Pipeline", "Specialized vision, biometric, OCR, and clustering pipelines producing structured metadata", "\n".join(c), legend)

# -------------------------------------------------------------
# 05 Target-Aware GraphRAG
# -------------------------------------------------------------
def gen_05():
    w, h = 1200, 780
    c = []
    # Pipeline stages left to right / top to bottom
    c.append(card(60, 130, 240, 110, "1. User Query", "Natural Language", ("INPUT", ACCENT_BLUE)))
    c.append('<text x="76" y="195" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">"Photos of Tulasi"</text>')
    c.append('<text x="76" y="215" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">"Photos of me and my sister"</text>')

    c.append(card(340, 130, 260, 110, "2. Target Resolver", "Deterministic Resolution", ("RESOLVER", ACCENT_CYAN)))
    c.append('<text x="356" y="195" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">• Self / Person / Relationship</text>')
    c.append('<text x="356" y="215" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">• Synonyms: sister, sis, mom, bro</text>')

    c.append(card(640, 130, 240, 110, "3. Target Context", "Structured Contract", ("CONTEXT", ACCENT_PURPLE)))
    c.append('<text x="656" y="195" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">• mode: PERSON | RELATIONSHIP</text>')
    c.append('<text x="656" y="215" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">• targets: [TargetA, TargetB]</text>')

    c.append(card(920, 130, 220, 110, "4. Multi-Source Retrieval", "Candidate Gathering", ("RETRIEVAL", ACCENT_EMERALD)))
    c.append('<text x="936" y="195" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">• EntityProvider (MongoDB)</text>')
    c.append('<text x="936" y="215" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">• GraphProvider (Neo4j / Fallback)</text>')

    c.append(arrow(300, 185, 340, 185))
    c.append(arrow(600, 185, 640, 185))
    c.append(arrow(880, 185, 920, 185))

    # Candidate Fusion & Evidence Scoring
    c.append(card(60, 280, 520, 250, "5. Candidate Fusion & Evidence Features", "server/services/relevanceScorer.js", ("EVIDENCE", ACCENT_AMBER)))
    c.append('<text x="76" y="340" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• targetAPresence (w: 0.15) & targetBPresence (w: 0.15)</text>')
    c.append('<text x="76" y="365" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• coPresence (w: 0.30): Both people in the exact same photo/video</text>')
    c.append('<text x="76" y="390" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• sharedEvent (w: 0.15): Both people present in the same memory event</text>')
    c.append('<text x="76" y="415" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• relationshipStrength (w: 0.10): Graph evidence / co-occurrence count</text>')
    c.append('<text x="76" y="440" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• faceProximity (w: 0.05): Normalized distance between face boxes</text>')
    c.append('<text x="76" y="465" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• semanticRelevance (w: 0.05) & aestheticScore (w: 0.05): LAION quality</text>')
    c.append('<text x="76" y="495" font-family="Inter, sans-serif" font-size="12" fill="#F8FAFC" font-weight="600">Explicit Separation: Score ≠ Score(A) + Score(B)</text>')

    c.append(card(620, 280, 520, 250, "6. Category Floor Tier Scaling", "Guaranteed separation across relationship tiers", ("CATEGORIES", ACCENT_ROSE)))
    c.append('<text x="636" y="345" font-family="Inter, sans-serif" font-size="12" fill="#38BDF8">• DIRECT_SHARED (Floor 0.70): Both targets co-present in same media</text>')
    c.append('<text x="636" y="380" font-family="Inter, sans-serif" font-size="12" fill="#34D399">• SHARED_EVENT (Floor 0.50): Both targets in same memory container</text>')
    c.append('<text x="636" y="415" font-family="Inter, sans-serif" font-size="12" fill="#FBBF24">• TARGET_CONTEXT (Floor 0.30): One present + joint text mentions</text>')
    c.append('<text x="636" y="450" font-family="Inter, sans-serif" font-size="12" fill="#A855F7">• INDIVIDUAL_CONTEXT (Floor 0.15): Only one target present</text>')
    c.append('<text x="636" y="485" font-family="Inter, sans-serif" font-size="12" fill="#94A3B8">• UNRELATED (Floor 0.00): Neither target present (dampened x0.1)</text>')

    # Step 7 & 8
    c.append(card(60, 560, 520, 130, "7. Deduplication & MMR Context Selection", "targetContextSelector.js & image_deduplication.py", ("DIVERSITY", ACCENT_CYAN)))
    c.append('<text x="76" y="620" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Exact URL / mediaId deduplication</text>')
    c.append('<text x="76" y="640" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Temporal burst suppression: 15s window per album</text>')
    c.append('<text x="76" y="660" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Maximal Marginal Relevance (MMR λ=0.65) & Event diversity caps</text>')

    c.append(card(620, 560, 520, 130, "8. Downstream Grounded Synthesis", "Grounded Context → LLM / Video Journal", ("OUTPUT", ACCENT_EMERALD)))
    c.append('<text x="636" y="620" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Ask MemoryWeaver: Grounded answers with signed photo cards</text>')
    c.append('<text x="636" y="640" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Video Journal Generator: Selected source memories & media</text>')
    c.append('<text x="636" y="660" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Full provenance metadata: matchType, category, evidence</text>')

    c.append(arrow(1030, 240, 1030, 280, "Raw Candidates"))
    c.append(arrow(580, 405, 620, 405, "Score & Tier"))
    c.append(arrow(320, 530, 320, 560, "Scored List"))
    c.append(arrow(580, 625, 620, 625, "Diverse Context"))

    legend = [
        (ACCENT_BLUE, "Query"),
        (ACCENT_CYAN, "Resolver"),
        (ACCENT_PURPLE, "Target Context"),
        (ACCENT_AMBER, "Evidence Scoring"),
        (ACCENT_ROSE, "Category Floors"),
        (ACCENT_EMERALD, "Synthesis"),
    ]
    return create_svg_wrapper(w, h, "05 · Target-Aware GraphRAG Pipeline", "Complete target resolution, multi-factor evidence scoring, category tier floors, and MMR diversity selection", "\n".join(c), legend)

# -------------------------------------------------------------
# 06 Unified Retrieval
# -------------------------------------------------------------
def gen_06():
    w, h = 1200, 700
    c = []
    c.append(card(60, 140, 220, 110, "Incoming Query", "Query + User Context", ("QUERY", ACCENT_BLUE)))
    c.append('<text x="76" y="205" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• query: string</text>')
    c.append('<text x="76" y="225" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• userId + memSpaceId</text>')

    c.append(card(320, 140, 560, 240, "Unified Retrieval Orchestrator", "server/services/unifiedRetrieval.js", ("ORCHESTRATOR", ACCENT_CYAN)))
    c.append('<text x="336" y="200" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">Coordinates 6 Modality & Store Specific Providers:</text>')
    providers = [
        ("DocumentRetrievalProvider", "Milvus Lite 384d chunk vectors"),
        ("MemoryStructuredProvider", "MongoDB dates, tags, titles"),
        ("EntityRetrievalProvider", "Person entities & sharedMemories"),
        ("PlaceRetrievalProvider", "Place entities & coordinates"),
        ("ImageRetrievalProvider", "Visual concept & CLIP retrieval"),
        ("GraphRetrievalProvider", "Neo4j AuraDB & offline fallback"),
    ]
    for i, (pname, pdesc) in enumerate(providers):
        py = 225 + i*22
        c.append(f'<text x="350" y="{py}" font-family="Inter, sans-serif" font-size="11" fill="#F8FAFC">• <tspan fill="{ACCENT_CYAN}">{pname}</tspan>: <tspan fill="#94A3B8">{pdesc}</tspan></text>')

    c.append(card(920, 140, 220, 240, "Candidate Pool & Fusion", "Fusion & Deduplication", ("FUSION", ACCENT_PURPLE)))
    c.append('<text x="936" y="205" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Canonical ID mapping</text>')
    c.append('<text x="936" y="227" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Deduplication by mediaId</text>')
    c.append('<text x="936" y="249" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Merge tags & personNames</text>')
    c.append('<text x="936" y="271" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Merge graph evidence</text>')
    c.append('<text x="936" y="293" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Keep max provider score</text>')

    c.append(arrow(280, 195, 320, 195))
    c.append(arrow(880, 260, 920, 260, "Gather"))

    # Branching
    c.append(card(160, 430, 400, 180, "Branch A: Target-Aware Context", "When targetContext.targets present", ("TARGET-AWARE", ACCENT_AMBER)))
    c.append('<text x="176" y="495" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">1. Relevance Scorer evaluates evidence features</text>')
    c.append('<text x="176" y="520" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">2. Category Floor scaling (DIRECT_SHARED, etc.)</text>')
    c.append('<text x="176" y="545" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">3. Select Target Context (event caps & temporal)</text>')
    c.append('<text x="176" y="570" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">4. Stable downstream formatRetrievalOutput contract</text>')

    c.append(card(640, 430, 400, 180, "Branch B: Standard Prioritized Retrieval", "When targetContext is absent", ("STANDARD", ACCENT_BLUE)))
    c.append('<text x="656" y="495" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">1. Priority Weight ranking:</text>')
    c.append('<text x="680" y="520" font-family="Inter, sans-serif" font-size="11" fill="#94A3B8">entity_match (4) > semantic_vector (3) > temporal_filter (2) > text_keyword (1)</text>')
    c.append('<text x="656" y="545" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">2. Numerical score descending secondary sort</text>')
    c.append('<text x="656" y="570" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">3. Slice top-K candidates (default 8)</text>')

    c.append(arrow(980, 380, 360, 430, "Has Targets"))
    c.append(arrow(1030, 380, 840, 430, "No Targets"))

    legend = [
        (ACCENT_BLUE, "Input"),
        (ACCENT_CYAN, "Orchestrator"),
        (ACCENT_PURPLE, "Fusion"),
        (ACCENT_AMBER, "Target-Aware"),
        (ACCENT_EMERALD, "Standard"),
    ]
    return create_svg_wrapper(w, h, "06 · Unified Retrieval Orchestration", "Coordination across dense vectors, graph nodes, and structured models with provenance tracking", "\n".join(c), legend)

# -------------------------------------------------------------
# 07 Ask MemoryWeaver
# -------------------------------------------------------------
def gen_07():
    w, h = 1200, 720
    c = []
    c.append(card(60, 130, 240, 140, "User Ask Interface", "AskMemoryWeaverPage.jsx", ("UI", ACCENT_BLUE)))
    c.append('<text x="76" y="195" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Text or Speech-to-Text</text>')
    c.append('<text x="76" y="215" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Sidebar conversation list</text>')
    c.append('<text x="76" y="235" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Zero internal engineering jargon</text>')

    c.append(card(340, 130, 460, 140, "Conversation History & Context", "server/routes/ask.js", ("PERSISTENCE", ACCENT_CYAN)))
    c.append('<text x="356" y="195" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• AskConversation: userId, memSpaceId, title, messageCount</text>')
    c.append('<text x="356" y="215" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• AskMessage: conversationId, role, content, sources, targetContext</text>')
    c.append('<text x="356" y="235" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• buildConversationContext: resolves pronouns ("she", "them")</text>')

    c.append(card(840, 130, 300, 140, "Target-Aware Retrieval", "unifiedRetrieval.js", ("RETRIEVAL", ACCENT_PURPLE)))
    c.append('<text x="856" y="195" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• TargetContext resolved</text>')
    c.append('<text x="856" y="215" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Evidence scored candidates</text>')
    c.append('<text x="856" y="235" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Diverse context selection</text>')

    c.append(arrow(300, 200, 340, 200))
    c.append(arrow(800, 200, 840, 200))

    # Lower tier
    c.append(card(160, 340, 380, 180, "LLM Grounded Synthesis", "server/services/llmProvider.js", ("LLM", ACCENT_AMBER)))
    c.append('<text x="176" y="405" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• OpenAI (GPT-4o) or Local Ollama (Llama 3)</text>')
    c.append('<text x="176" y="430" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Strict ground-truth context prompt</text>')
    c.append('<text x="176" y="455" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Zero hallucination: fails if context missing</text>')
    c.append('<text x="176" y="480" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Graceful fallback to raw snippets if offline</text>')

    c.append(card(660, 340, 380, 180, "Conversational Output", "Signed Response Cards", ("DELIVERY", ACCENT_EMERALD)))
    c.append('<text x="676" y="405" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Conversational grounded explanation</text>')
    c.append('<text x="676" y="430" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Signed Cloudinary photo cards (24h expiry)</text>')
    c.append('<text x="676" y="455" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Source memories list with date & location</text>')
    c.append('<text x="676" y="480" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• "Create Video Journal" one-click action</text>')

    c.append(arrow(990, 270, 350, 340, "Context"))
    c.append(arrow(540, 430, 660, 430, "Generated Answer"))
    c.append(arrow(850, 520, 180, 270, "Stream Back to UI"))

    legend = [
        (ACCENT_BLUE, "UI Client"),
        (ACCENT_CYAN, "Context Persistence"),
        (ACCENT_PURPLE, "Retrieval"),
        (ACCENT_AMBER, "LLM Grounding"),
        (ACCENT_EMERALD, "Signed Output"),
    ]
    return create_svg_wrapper(w, h, "07 · Ask MemoryWeaver Workflow", "Conversational retrieval, multi-turn context persistence, grounded LLM reasoning, and signed media delivery", "\n".join(c), legend)

# -------------------------------------------------------------
# 08 Ask to Journal
# -------------------------------------------------------------
def gen_08():
    w, h = 1200, 650
    c = []
    c.append(card(60, 140, 240, 130, "1. Conversational Query", "Ask MemoryWeaver", ("QUERY", ACCENT_BLUE)))
    c.append('<text x="76" y="205" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• "Create a journal with my sister"</text>')
    c.append('<text x="76" y="225" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• TargetContext resolved: Me + Sister</text>')
    c.append('<text x="76" y="245" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Retrieved candidate memories</text>')

    c.append(card(340, 140, 240, 130, "2. Source Picker Modal", "Candidate Confirmation", ("SELECTION", ACCENT_CYAN)))
    c.append('<text x="356" y="205" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Auto-selected top candidates</text>')
    c.append('<text x="356" y="225" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• User can toggle / add memories</text>')
    c.append('<text x="356" y="245" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Friend memories where authorized</text>')

    c.append(card(620, 140, 260, 130, "3. Journal Record Creation", "Express POST /api/video-journals", ("DATABASE", ACCENT_PURPLE)))
    c.append('<text x="636" y="205" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• status: "generating"</text>')
    c.append('<text x="636" y="225" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• sourceConversationId linked</text>')
    c.append('<text x="636" y="245" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• memoryIds array persisted</text>')

    c.append(card(920, 140, 220, 130, "4. Celery Task Enqueue", "Flask / Redis Gateway", ("QUEUE", ACCENT_ROSE)))
    c.append('<text x="936" y="205" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• POST /trigger/video-journal</text>')
    c.append('<text x="936" y="225" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• taskId returned to client</text>')
    c.append('<text x="936" y="245" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• HTTP 202 Accepted</text>')

    c.append(arrow(300, 205, 340, 205))
    c.append(arrow(580, 205, 620, 205))
    c.append(arrow(880, 205, 920, 205))

    # Lower level completion
    c.append(card(260, 360, 320, 150, "5. Celery Worker Pipeline", "Dual RAG + Selection + Narration + Composer", ("COMPOSITION", ACCENT_AMBER)))
    c.append('<text x="276" y="425" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Scoped source validation</text>')
    c.append('<text x="276" y="445" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Story Agent timeline ordering</text>')
    c.append('<text x="276" y="465" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Compiles 1080p MP4</text>')
    c.append('<text x="276" y="485" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Writes status_{taskId}.json</text>')

    c.append(card(660, 360, 320, 150, "6. Journal Persistence & Streaming", "Journal Page & Video Player", ("READY", ACCENT_EMERALD)))
    c.append('<text x="676" y="425" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• status: "ready", output.url set</text>')
    c.append('<text x="676" y="445" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Signed video streaming URL</text>')
    c.append('<text x="676" y="465" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Range header 206 Partial Content</text>')
    c.append('<text x="676" y="485" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Playback in dedicated player</text>')

    c.append(arrow(1030, 270, 420, 360, "Process"))
    c.append(arrow(580, 435, 660, 435, "Finalize"))

    legend = [
        (ACCENT_BLUE, "Ask Conversation"),
        (ACCENT_CYAN, "Selection Modal"),
        (ACCENT_PURPLE, "Database"),
        (ACCENT_ROSE, "Task Dispatch"),
        (ACCENT_AMBER, "Video Assembly"),
        (ACCENT_EMERALD, "Streaming Playback"),
    ]
    return create_svg_wrapper(w, h, "08 · Ask-to-Journal Flow", "End-to-end transition from conversational Q&A to durable video journal creation and playback", "\n".join(c), legend)

# -------------------------------------------------------------
# 09 Video Journal Generation
# -------------------------------------------------------------
def gen_09():
    w, h = 1200, 750
    c = []
    # 8 distinct sequential steps
    steps = [
        ("1. React Client", "POST /video-journals", "Prompt, duration, style\nSelected memoryIds", ACCENT_BLUE, 60, 130),
        ("2. Express Backend", "Authorization Check", "Verify space & friend access\nCreate Journal (generating)", ACCENT_CYAN, 340, 130),
        ("3. Flask Trigger", "POST /trigger/video-journal", "Authenticated gateway\nDispatches Celery task", ACCENT_PURPLE, 620, 130),
        ("4. Redis Queue", "video_journal_generation", "Task queued in Redis\nWorker picks up job", ACCENT_ROSE, 900, 130),

        ("5. Dual Retrieval", "RAG + Graph Retrieval", "Source memory media\nKG entity match + vector", ACCENT_AMBER, 60, 360),
        ("6. Selection Agent", "MMR & Burst Suppression", "Filters near-duplicates\nCaps count for duration", ACCENT_CYAN, 340, 360),
        ("7. Story Agent", "Narration & Timeline", "Generates title & scenes\nArranges chronologically", ACCENT_PURPLE, 620, 360),
        ("8. Video Composer", "OpenCV / MoviePy", "Renders 1080p MP4\nWrites status.json file", ACCENT_EMERALD, 900, 360),
    ]

    for title, badge_lbl, desc, col, x, y in steps:
        c.append(card(x, y, 240, 140, title, badge_lbl, None, CARD_BORDER, CARD_BG, col))
        for i, l in enumerate(desc.split("\n")):
            c.append(f'<text x="{x + 14}" y="{y + 85 + i*22}" font-family="Inter, sans-serif" font-size="11" fill="#CBD5E1">• {l}</text>')

    c.append(arrow(300, 200, 340, 200))
    c.append(arrow(580, 200, 620, 200))
    c.append(arrow(860, 200, 900, 200))
    c.append(arrow(1020, 270, 180, 360, "Dequeued"))
    c.append(arrow(300, 430, 340, 430))
    c.append(arrow(580, 430, 620, 430))
    c.append(arrow(860, 430, 900, 430))

    # Delivery Box
    c.append(card(260, 560, 680, 110, "9. Final Delivery: Journal Status Polling & Signed Video Streaming", "Zero RabbitMQ · Signed streaming with token & expiry", ("DELIVERY", ACCENT_EMERALD)))
    c.append('<text x="276" y="620" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Express polls status_{taskId}.json → updates Journal status to "ready"</text>')
    c.append('<text x="276" y="640" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Streaming endpoint: GET /api/video-journals/stream/video_journal_{taskId}.mp4</text>')

    c.append(arrow(1020, 500, 600, 560, "Video Ready"))

    legend = [
        (ACCENT_BLUE, "Frontend"),
        (ACCENT_CYAN, "Express API"),
        (ACCENT_PURPLE, "Agents & Gateway"),
        (ACCENT_ROSE, "Redis Queue"),
        (ACCENT_AMBER, "Dual Retrieval"),
        (ACCENT_EMERALD, "Synthesis & Delivery"),
    ]
    return create_svg_wrapper(w, h, "09 · Video Journal Generation Pipeline", "Verified execution pipeline from prompt and source selection through agents to MP4 compilation", "\n".join(c), legend)

# -------------------------------------------------------------
# 10 Data Model
# -------------------------------------------------------------
def gen_10():
    w, h = 1200, 800
    c = []
    # Left: MongoDB Models
    c.append(card(60, 130, 500, 600, "MongoDB / Mongoose Collections", "Multi-tenant tenant-scoped documents (userId, memSpaceId)", ("MONGODB", ACCENT_EMERALD)))
    mongo_models = [
        ("User", "name, displayName, username, email, password, profilePicture"),
        ("MemSpace", "userId, name, description, contributors[{email, role, status}]"),
        ("Memory", "userId, memSpaceId, title, coverImage, status, media[], timeline[]"),
        ("MediaItem (sub)", "id, url, thumbnailUrl, publicId, caption, mimeType, capturedAt"),
        ("ImageMetadata", "memoryId, imageId, caption, clip, objects, faces, ocr, aesthetic"),
        ("Person", "userId, memSpaceId, key, name, relation, avatar, sharedMemories[]"),
        ("FaceCluster", "clusterId, personId, centroid[], representativeFace, occurrences[]"),
        ("Event", "memoryId, title, dateStart, dateEnd, mediaIds[], signalWeights"),
        ("Document", "memoryId, mediaId, name, status, pages[], chunks[], embeddingStatus"),
        ("AskConversation", "userId, memSpaceId, title, messageCount, lastMessageAt, archived"),
        ("AskMessage", "conversationId, userId, role, content, targetContext, sources[]"),
        ("Journal", "userId, memSpaceId, title, status, memoryIds[], sourceConversationId, output"),
        ("Friendship", "requester, recipient, status (pending, accepted, rejected)"),
    ]
    for i, (mname, fields) in enumerate(mongo_models):
        my = 185 + i*40
        c.append(f'<rect x="80" y="{my}" width="460" height="34" rx="4" fill="#0B1329" stroke="#334155" stroke-width="1"/>')
        c.append(f'<text x="96" y="{my + 21}" font-family="Inter, sans-serif" font-weight="600" font-size="12" fill="{ACCENT_CYAN}">{mname}: <tspan font-weight="400" fill="#94A3B8">{fields}</tspan></text>')

    # Right: Neo4j Graph Entities & Relationships
    c.append(card(600, 130, 540, 600, "Neo4j Knowledge Graph (GraphRAG)", "Scoping key: userId:memSpaceId:type:localId", ("NEO4J", ACCENT_PURPLE)))
    c.append('<text x="620" y="195" font-family="Inter, sans-serif" font-weight="600" font-size="13" fill="#F8FAFC">Graph Nodes (Entities):</text>')
    nodes = [
        ("(:Memory)", "Container node for imported memory albums"),
        ("(:Event)", "Derived occurrence cluster inside Memory"),
        ("(:Media)", "Individual photo or video frame"),
        ("(:Person)", "Identified person entity"),
        ("(:Place)", "Geographic or named location"),
        ("(:ObjectConcept)", "Canonical object class (e.g. 'dog', 'cake')"),
        ("(:ObjectDetection)", "Specific detection instance in photo"),
    ]
    for i, (nlabel, ndesc) in enumerate(nodes):
        ny = 220 + i*32
        c.append(f'<text x="636" y="{ny}" font-family="Inter, sans-serif" font-size="12" fill="{ACCENT_PURPLE}">{nlabel} <tspan fill="#CBD5E1">- {ndesc}</tspan></text>')

    c.append('<text x="620" y="470" font-family="Inter, sans-serif" font-weight="600" font-size="13" fill="#F8FAFC">Graph Relationships (Edges):</text>')
    edges = [
        ("(:Event)-[:PART_OF]->(:Memory)", "Containment of events in memory"),
        ("(:Media)-[:PART_OF]->(:Event)", "Media assigned to detected event"),
        ("(:Person)-[:APPEARS_IN]->(:Media)", "Face detection association"),
        ("(:Person)-[:FEATURED_IN]->(:Event)", "Key person featured in event"),
        ("(:Event)-[:LOCATED_AT]->(:Place)", "Event location binding"),
        ("(:Media)-[:CONTAINS_DETECTION]->(:ObjectDetection)", "Bounding box detection"),
        ("(:ObjectDetection)-[:INSTANCE_OF]->(:ObjectConcept)", "Concept taxonomy"),
        ("(:Person)-[:APPEARS_WITH]-(:Person)", "Derived co-presence edge"),
    ]
    for i, (elabel, edesc) in enumerate(edges):
        ey = 500 + i*24
        c.append(f'<text x="636" y="{ey}" font-family="Inter, sans-serif" font-size="11" fill="{ACCENT_CYAN}">{elabel} <tspan fill="#94A3B8">({edesc})</tspan></text>')

    legend = [
        (ACCENT_EMERALD, "MongoDB Collections"),
        (ACCENT_PURPLE, "Neo4j Nodes"),
        (ACCENT_CYAN, "Neo4j Edges & Models"),
    ]
    return create_svg_wrapper(w, h, "10 · Logical Data Model & Knowledge Graph Schema", "Dual-persistence architecture separating MongoDB document storage from Neo4j GraphRAG relationships", "\n".join(c), legend)

# -------------------------------------------------------------
# 11 Security & Tenant Isolation
# -------------------------------------------------------------
def gen_11():
    w, h = 1200, 720
    c = []
    c.append(card(60, 130, 240, 140, "Incoming Request", "HTTP / REST Request", ("AUTH", ACCENT_BLUE)))
    c.append('<text x="76" y="195" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Authorization: Bearer JWT</text>')
    c.append('<text x="76" y="215" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Verified user identity</text>')
    c.append('<text x="76" y="235" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• memSpaceId header/query</text>')

    c.append(card(340, 130, 260, 140, "Tenant Authorization", "server/middleware/auth.js", ("GATEKEEPER", ACCENT_CYAN)))
    c.append('<text x="356" y="195" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• req.user extracted & verified</text>')
    c.append('<text x="356" y="215" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• MemSpace owner / contributor check</text>')
    c.append('<text x="356" y="235" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• ObjectId validity enforcement</text>')

    c.append(card(640, 130, 500, 140, "Multi-Tenant Scoped Persistence Layer", "Zero Cross-Space Leakage Guarantee", ("ISOLATION", ACCENT_EMERALD)))
    c.append('<text x="656" y="195" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• MongoDB Queries: ALWAYS scoped by { userId, memSpaceId }</text>')
    c.append('<text x="656" y="215" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Neo4j AuraDB Queries: MATCH using userId:memSpaceId:* graph keys</text>')
    c.append('<text x="656" y="235" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Milvus Lite Queries: Expr filtered by expr="memSpaceId == \'{id}\'"</text>')

    c.append(arrow(300, 200, 340, 200))
    c.append(arrow(600, 200, 640, 200))

    # Lower Security Controls
    c.append(card(60, 330, 340, 220, "Friendship Authorization", "Read-Only Social Sharing", ("FRIENDS", ACCENT_PURPLE)))
    c.append('<text x="76" y="395" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• areFriends(userId, friendId) verification</text>')
    c.append('<text x="76" y="420" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• restrictedUsers filter: owner can hide memories</text>')
    c.append('<text x="76" y="445" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• READ-ONLY ACCESS: friends CANNOT mutate</text>')
    c.append('<text x="76" y="470" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Strangers blocked before querying database</text>')
    c.append('<text x="76" y="495" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Friend memories selectable for video journals</text>')

    c.append(card(430, 330, 370, 220, "Cloudinary Media Protection", "Signed URLs & Grandfathering Policy", ("MEDIA", ACCENT_AMBER)))
    c.append('<text x="446" y="395" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• NEW MEDIA: uploaded with type="authenticated"</text>')
    c.append('<text x="446" y="420" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Direct unsigned URLs return 401 Unauthorized</text>')
    c.append('<text x="446" y="445" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Server signs URLs with 24-hour expiration</text>')
    c.append('<text x="446" y="470" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• LEGACY MEDIA: historical assets (95 observed) grandfathered</text>')
    c.append('<text x="446" y="495" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Avatars remain public; raw download URLs signed</text>')

    c.append(card(830, 330, 310, 220, "Streaming & API Hardening", "Infrastructure Protection", ("HARDENING", ACCENT_ROSE)))
    c.append('<text x="846" y="395" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Signed video streaming (HMAC signature)</text>')
    c.append('<text x="846" y="420" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Range header 206 Partial Content streaming</text>')
    c.append('<text x="846" y="445" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Sanitized server errors (zero DB leakage)</text>')
    c.append('<text x="846" y="470" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Secrets protection (API_SECRET never exposed)</text>')
    c.append('<text x="846" y="495" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Client 401 auth-expiry event dispatch</text>')

    legend = [
        (ACCENT_BLUE, "JWT Auth"),
        (ACCENT_CYAN, "Tenant Scoping"),
        (ACCENT_EMERALD, "Database Isolation"),
        (ACCENT_PURPLE, "Friend Security"),
        (ACCENT_AMBER, "Cloudinary Signing"),
        (ACCENT_ROSE, "API Hardening"),
    ]
    return create_svg_wrapper(w, h, "11 · Security & Tenant Isolation Architecture", "End-to-end multi-tenant isolation, signed media delivery, and grandfathered legacy asset handling", "\n".join(c), legend)

# -------------------------------------------------------------
# 12 Deployment Architecture
# -------------------------------------------------------------
def gen_12():
    w, h = 1200, 750
    c = []
    c.append(card(60, 140, 260, 220, "Client Layer", "User Environment", ("BROWSER", ACCENT_BLUE)))
    c.append('<text x="76" y="210" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Desktop & Mobile Browsers</text>')
    c.append('<text x="76" y="235" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• React 19 SPA (Vite Dev / Prod Dist)</text>')
    c.append('<text x="76" y="260" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Default Port: 5173</text>')
    c.append('<text x="76" y="285" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Responsive editorial theme</text>')
    c.append('<text x="76" y="310" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• HTML5 Video Player</text>')

    c.append(card(380, 140, 360, 220, "API & Trigger Services", "Node.js & Python Services", ("SERVICES", ACCENT_CYAN)))
    c.append('<text x="396" y="210" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Express API Server (Port 5000)</text>')
    c.append('<text x="396" y="235" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Flask AI Trigger Service (Port 6001)</text>')
    c.append('<text x="396" y="260" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Secured via SERVICE_API_KEY</text>')
    c.append('<text x="396" y="285" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Local Ollama (Optional Port 11434)</text>')
    c.append('<text x="396" y="310" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Start script: start-memoryweaver.bat</text>')

    c.append(card(800, 140, 340, 220, "Cloud Managed Services", "SaaS Infrastructure", ("CLOUD SAAS", ACCENT_AMBER)))
    c.append('<text x="816" y="210" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• MongoDB Atlas (Replica Set)</text>')
    c.append('<text x="816" y="235" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Neo4j AuraDB (Cloud Instance)</text>')
    c.append('<text x="816" y="260" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Cloudinary CDN (Media & Streaming)</text>')
    c.append('<text x="816" y="285" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• OpenAI API (Grounded LLM Synthesizer)</text>')

    c.append(arrow(320, 230, 380, 230, "HTTP / REST"))
    c.append(arrow(740, 230, 800, 230, "Cloud Connections"))

    # Background Async Tier
    c.append(card(200, 440, 360, 180, "Redis Message Broker", "In-Memory Broker (Port 6379)", ("BROKER", ACCENT_ROSE)))
    c.append('<text x="216" y="505" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Local Redis Server on Windows</text>')
    c.append('<text x="216" y="530" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• CELERY_BROKER_URL: redis://localhost:6379/0</text>')
    c.append('<text x="216" y="555" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• AMQP / RabbitMQ: NOT USED (Deprecated)</text>')
    c.append('<text x="216" y="580" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Queues: metadata, video_journal, video_metadata</text>')

    c.append(card(640, 440, 420, 180, "Celery Workers & Vector Store", "Local Python AI Workers", ("WORKERS", ACCENT_EMERALD)))
    c.append('<text x="656" y="505" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Celery Worker: celery_app.py</text>')
    c.append('<text x="656" y="530" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Milvus Lite: local SQLite vector file (memory.db)</text>')
    c.append('<text x="656" y="555" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• PyTorch & Vision Models in AI/.venv</text>')
    c.append('<text x="656" y="580" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Generated videos: AI/assets/video_journals/</text>')

    c.append(arrow(540, 360, 380, 440, "Dispatch Task"))
    c.append(arrow(560, 520, 640, 520, "Consume Task"))

    legend = [
        (ACCENT_BLUE, "Client"),
        (ACCENT_CYAN, "API & Trigger"),
        (ACCENT_ROSE, "Redis Broker"),
        (ACCENT_EMERALD, "Celery & Milvus"),
        (ACCENT_AMBER, "Cloud SaaS"),
    ]
    return create_svg_wrapper(w, h, "12 · Deployment Architecture", "Verified deployment topology specifying actual runtime ports, process boundaries, and cloud services", "\n".join(c), legend)

# -------------------------------------------------------------
# 13 Journal Lifecycle
# -------------------------------------------------------------
def gen_13():
    w, h = 1200, 650
    c = []
    # 4 Main states
    c.append(card(60, 180, 220, 130, "Draft / Sources", "status: draft", ("DRAFT", ACCENT_BLUE)))
    c.append('<text x="76" y="245" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Memories selected</text>')
    c.append('<text x="76" y="265" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Duration & style configured</text>')
    c.append('<text x="76" y="285" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Source conversation linked</text>')

    c.append(card(360, 180, 240, 130, "Generating", "status: generating", ("ACTIVE", ACCENT_AMBER)))
    c.append('<text x="376" y="245" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Journal record saved</text>')
    c.append('<text x="376" y="265" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• output.taskId assigned</text>')
    c.append('<text x="376" y="285" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Polled every 6 seconds</text>')

    c.append(card(680, 180, 240, 130, "Ready", "status: ready", ("COMPLETED", ACCENT_EMERALD)))
    c.append('<text x="696" y="245" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• 1080p MP4 generated</text>')
    c.append('<text x="696" y="265" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• output.url & duration set</text>')
    c.append('<text x="696" y="285" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Signed streaming link</text>')

    c.append(card(680, 420, 240, 130, "Failed", "status: failed", ("ERROR", ACCENT_ROSE)))
    c.append('<text x="696" y="485" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Error detail in metadata</text>')
    c.append('<text x="696" y="505" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Insufficient data flagged</text>')
    c.append('<text x="696" y="525" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• User notified via UI</text>')

    c.append(card(360, 420, 240, 130, "Retry / Reprocess", "Action: Re-dispatch", ("RECOVERY", ACCENT_CYAN)))
    c.append('<text x="376" y="485" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Re-trigger with new prompt</text>')
    c.append('<text x="376" y="505" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Adjust source memories</text>')
    c.append('<text x="376" y="525" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Allow lower threshold</text>')

    c.append(card(980, 280, 180, 110, "Deleted", "status: removed", ("DELETED", TEXT_MUTED)))
    c.append('<text x="996" y="345" font-family="Inter, sans-serif" font-size="11" fill="#94A3B8">• Journal doc deleted</text>')
    c.append('<text x="996" y="365" font-family="Inter, sans-serif" font-size="11" fill="#94A3B8">• Sources preserved</text>')

    c.append(arrow(280, 245, 360, 245, "Create API"))
    c.append(arrow(600, 245, 680, 245, "Completed"))
    c.append(arrow(480, 310, 700, 420, "Failure / Error"))
    c.append(arrow(680, 485, 600, 485, "User Retry"))
    c.append(arrow(480, 420, 480, 310, "Re-Enqueue"))
    c.append(arrow(920, 245, 980, 310, "Delete"))
    c.append(arrow(920, 485, 980, 350, "Delete"))

    legend = [
        (ACCENT_BLUE, "Draft"),
        (ACCENT_AMBER, "Generating"),
        (ACCENT_EMERALD, "Ready"),
        (ACCENT_ROSE, "Failed"),
        (ACCENT_CYAN, "Retry"),
        (TEXT_MUTED, "Deleted"),
    ]
    return create_svg_wrapper(w, h, "13 · Journal Lifecycle State Machine", "Lifecycle states, polling transitions, failure recovery, and source preservation during deletion", "\n".join(c), legend)

# -------------------------------------------------------------
# 14 Document RAG
# -------------------------------------------------------------
def gen_14():
    w, h = 1200, 680
    c = []
    c.append(card(60, 140, 220, 130, "1. Document Upload", "POST /api/documents/upload", ("INTAKE", ACCENT_BLUE)))
    c.append('<text x="76" y="205" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• PDF upload to Cloudinary (raw)</text>')
    c.append('<text x="76" y="225" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Mongoose Document created</text>')
    c.append('<text x="76" y="245" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• status: "uploaded"</text>')

    c.append(card(320, 140, 260, 130, "2. Extraction & OCR", "Celery process_document", ("EXTRACTION", ACCENT_CYAN)))
    c.append('<text x="336" y="205" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• PyMuPDF native text extraction</text>')
    c.append('<text x="336" y="225" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• PaddleOCR for scanned pages</text>')
    c.append('<text x="336" y="245" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• DocumentPage tracking</text>')

    c.append(card(620, 140, 260, 130, "3. Semantic Chunking", "Page-Aware Chunking", ("CHUNKING", ACCENT_PURPLE)))
    c.append('<text x="636" y="205" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• ~500 chars with 100 overlap</text>')
    c.append('<text x="636" y="225" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• pageStart & pageEnd preserved</text>')
    c.append('<text x="636" y="245" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• DocumentChunk Schema</text>')

    c.append(card(920, 140, 220, 130, "4. Dense Vector Index", "Milvus Lite (384d)", ("VECTORS", ACCENT_EMERALD)))
    c.append('<text x="936" y="205" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• all-MiniLM-L6-v2 embeddings</text>')
    c.append('<text x="936" y="225" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Multi-tenant expr filtering</text>')
    c.append('<text x="936" y="245" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Document status: "ready"</text>')

    c.append(arrow(280, 205, 320, 205))
    c.append(arrow(580, 205, 620, 205))
    c.append(arrow(880, 205, 920, 205))

    # Retrieval Tier
    c.append(card(160, 360, 400, 180, "5. Unified Document Retrieval", "DocumentRetrievalProvider.js", ("QUERY", ACCENT_AMBER)))
    c.append('<text x="176" y="425" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• User query in Ask MemoryWeaver</text>')
    c.append('<text x="176" y="450" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Python /retrieve/documents service call</text>')
    c.append('<text x="176" y="475" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Scoped by userId & memSpaceId (Zero leak)</text>')
    c.append('<text x="176" y="500" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• matchType: "semantic_vector"</text>')

    c.append(card(640, 360, 400, 180, "6. Grounded Answer & Citations", "LLM Grounding & UI Response", ("CITATION", ACCENT_EMERALD)))
    c.append('<text x="656" y="425" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Grounded LLM answer based strictly on doc text</text>')
    c.append('<text x="656" y="450" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Page-level citations: "Document.pdf (Pages 2-3)"</text>')
    c.append('<text x="656" y="475" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Signed download link for original raw PDF</text>')
    c.append('<text x="656" y="500" font-family="Inter, sans-serif" font-size="12" fill="#CBD5E1">• Zero hallucination: fails if content missing</text>')

    c.append(arrow(1030, 270, 480, 360, "Indexed Vectors"))
    c.append(arrow(560, 450, 640, 450, "Retrieved Chunks"))

    legend = [
        (ACCENT_BLUE, "Upload"),
        (ACCENT_CYAN, "OCR & Extraction"),
        (ACCENT_PURPLE, "Chunking"),
        (ACCENT_EMERALD, "Milvus Vectors"),
        (ACCENT_AMBER, "Retrieval Provider"),
    ]
    return create_svg_wrapper(w, h, "14 · Document RAG Pipeline", "PDF ingestion, OCR extraction, semantic chunking, Milvus dense vector indexing, and page-level citations", "\n".join(c), legend)

# -------------------------------------------------------------
# Generate all 14 files
# -------------------------------------------------------------
generators = [
    ("01_System_Architecture.svg", gen_01),
    ("02_User_Flow.svg", gen_02),
    ("03_Memory_Ingestion.svg", gen_03),
    ("04_AI_Processing_Pipeline.svg", gen_04),
    ("05_Target_Aware_GraphRAG.svg", gen_05),
    ("06_Unified_Retrieval.svg", gen_06),
    ("07_Ask_MemoryWeaver.svg", gen_07),
    ("08_Ask_to_Journal.svg", gen_08),
    ("09_Video_Journal_Generation.svg", gen_09),
    ("10_Data_Model.svg", gen_10),
    ("11_Security_Tenant_Isolation.svg", gen_11),
    ("12_Deployment_Architecture.svg", gen_12),
    ("13_Journal_Lifecycle.svg", gen_13),
    ("14_Document_RAG.svg", gen_14),
]

import xml.etree.ElementTree as ET

for filename, fn in generators:
    out_path = OUT_DIR / filename
    svg_data = fn()
    # Explicit XML well-formedness validation
    try:
        ET.fromstring(svg_data)
    except Exception as err:
        print(f"[ERROR] {filename} XML validation failed: {err}")
        raise err
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(svg_data)
    print(f"Generated & validated {filename}")

print(f"\nAll {len(generators)} SVG diagrams successfully generated in {OUT_DIR}!")
