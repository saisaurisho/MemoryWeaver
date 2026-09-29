import os
import matplotlib.pyplot as plt
import matplotlib.patches as patches

os.makedirs("diagrams", exist_ok=True)

plt.rcParams['font.sans-serif'] = 'Arial'
plt.rcParams['font.family'] = 'sans-serif'

def draw_system_architecture():
    fig, ax = plt.subplots(figsize=(12, 7.5), dpi=300)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')
    
    fig.patch.set_facecolor('#F8FAFC')
    ax.set_facecolor('#F8FAFC')

    # Title Banner
    title_box = patches.FancyBboxPatch((5, 92), 90, 6, boxstyle="round,pad=0.5", ec="#4338CA", fc="#1E1B4B", lw=1.5)
    ax.add_patch(title_box)
    ax.text(50, 95, "MEMORYWEAVER - 4-TIER SYSTEM ARCHITECTURE", color="#FFFFFF", fontsize=12, fontweight='bold', ha='center', va='center')

    # --- TIER 1: Presentation Layer ---
    t1_box = patches.FancyBboxPatch((5, 74), 90, 14, boxstyle="round,pad=0.8", ec="#6366F1", fc="#EEF2FF", lw=1.5)
    ax.add_patch(t1_box)
    ax.text(7, 85.5, "TIER 1: CLIENT & PRESENTATION LAYER (React 19 + Vite 8.1 SPA)", color="#1E1B4B", fontsize=9.5, fontweight='bold', ha='left')
    
    ui_items = [
        ("Memory Dashboard\n(Overview & Stories)", 7, 76, 16, 7),
        ("Create Memory Flow\n(Drag & Drop / Idempotent)", 25, 76, 17, 7),
        ("People & Faces\n(DBSCAN Identification)", 44, 76, 16, 7),
        ("Document Explorer\n(Multi-format Preview)", 62, 76, 15, 7),
        ("Ask MemoryWeaver\n(Grounded RAG Chat)", 79, 76, 15, 7)
    ]
    for name, x, y, w, h in ui_items:
        b = patches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.3", ec="#CBD5E1", fc="#FFFFFF", lw=1)
        ax.add_patch(b)
        ax.text(x + w/2, y + h/2, name, color="#0F172A", fontsize=7, fontweight='bold', ha='center', va='center')

    # Arrow 1 -> 2
    ax.annotate("", xy=(50, 69.5), xytext=(50, 74), arrowprops=dict(arrowstyle="->", lw=2, color="#4338CA"))
    ax.text(50, 71.5, "HTTPS / REST (JWT Bearer Auth & X-MemSpace-Id Boundary)", color="#4338CA", fontsize=7.5, fontweight='bold', ha='center', va='center', bbox=dict(boxstyle="round,pad=0.2", fc="#FFFFFF", ec="#CBD5E1", lw=0.5))

    # --- TIER 2: API Gateway Layer ---
    t2_box = patches.FancyBboxPatch((5, 48), 90, 19, boxstyle="round,pad=0.8", ec="#4338CA", fc="#FFFFFF", lw=1.5)
    ax.add_patch(t2_box)
    ax.text(7, 64.5, "TIER 2: APPLICATION & API GATEWAY LAYER (Node.js / Express — Port 5000)", color="#1E1B4B", fontsize=9.5, fontweight='bold', ha='left')

    ctrls = [
        ("Route Controllers\n(Auth, Memories, Docs,\nFriends, MemSpaces, Places)", 7, 50.5, 26, 11),
        ("Unified Retrieval Orchestrator\n(DocumentProvider, MemoryProvider,\nEntityProvider, PlaceProvider)", 35, 50.5, 30, 11),
        ("LLM Abstraction Layer\n(Zero-Hallucination Prompting,\nOpenAI SDK & Ollama Client)", 67, 50.5, 27, 11)
    ]
    for name, x, y, w, h in ctrls:
        b = patches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.3", ec="#E2E8F0", fc="#F8FAFC", lw=1)
        ax.add_patch(b)
        ax.text(x + w/2, y + h/2, name, color="#1E1B4B", fontsize=7, ha='center', va='center')

    # Arrows 2 -> 3 and 2 -> 4
    ax.annotate("", xy=(25, 43.5), xytext=(25, 48), arrowprops=dict(arrowstyle="->", lw=1.8, color="#4338CA"))
    ax.text(25, 45.5, "Service Auth (X-Service-Key)", color="#4338CA", fontsize=6.5, fontweight='bold', ha='center', va='center', bbox=dict(boxstyle="round,pad=0.15", fc="#FFFFFF", ec="#CBD5E1", lw=0.5))

    ax.annotate("", xy=(75, 25.5), xytext=(75, 48), arrowprops=dict(arrowstyle="->", lw=1.8, color="#059669"))
    ax.text(75, 37, "Mongoose ODM & Cloudinary SDK", color="#059669", fontsize=6.5, fontweight='bold', ha='center', va='center', bbox=dict(boxstyle="round,pad=0.15", fc="#FFFFFF", ec="#CBD5E1", lw=0.5))

    # --- TIER 3: Processing & AI Layer ---
    t3_box = patches.FancyBboxPatch((5, 26), 55, 17, boxstyle="round,pad=0.8", ec="#D97706", fc="#FFFBEB", lw=1.5)
    ax.add_patch(t3_box)
    ax.text(7, 40.5, "TIER 3: PROCESSING & AI COMPUTATION LAYER (Python 3.11 Subsystem)", color="#92400E", fontsize=8.5, fontweight='bold', ha='left')
    
    ai_sub = [
        ("Flask Microservice (Port 6001)\nREST Trigger & Vector Search", 7, 28, 25, 10),
        ("Celery Workers + Redis Queue\nVision: Florence-2, YOLO11n, InsightFace\nDocs: PyMuPDF + PaddleOCR + MiniLM", 34, 28, 24.5, 10)
    ]
    for name, x, y, w, h in ai_sub:
        b = patches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.3", ec="#FDE68A", fc="#FFFFFF", lw=1)
        ax.add_patch(b)
        ax.text(x + w/2, y + h/2, name, color="#78350F", fontsize=6.5, ha='center', va='center')

    # Arrow 3 -> 4
    ax.annotate("", xy=(30, 21.5), xytext=(30, 26), arrowprops=dict(arrowstyle="->", lw=1.8, color="#D97706"))
    ax.text(30, 23.5, "PyMilvus SDK & PyMongo Client", color="#D97706", fontsize=6.5, fontweight='bold', ha='center', va='center', bbox=dict(boxstyle="round,pad=0.15", fc="#FFFFFF", ec="#CBD5E1", lw=0.5))

    # --- TIER 4: Data Layer ---
    t4_box = patches.FancyBboxPatch((5, 4), 90, 17, boxstyle="round,pad=0.8", ec="#059669", fc="#ECFDF5", lw=1.5)
    ax.add_patch(t4_box)
    ax.text(7, 18.5, "TIER 4: HETEROGENEOUS STORAGE & DATA LAYER", color="#065F46", fontsize=9.5, fontweight='bold', ha='left')

    dbs = [
        ("MongoDB Database (Port 27017)\nUsers, MemSpaces, Memories, Documents,\nPeople, Places, FaceClusters, ImageMetadata", 7, 6, 30, 10.5),
        ("Milvus Lite Vector Store (memory.db)\n'document_chunks' collection\n384d Dense all-MiniLM-L6-v2 Vectors (COSINE)", 39, 6, 30, 10.5),
        ("Cloudinary Object Storage\nPhotos, Home Videos, Raw Docs,\nTransformed thumbnails & Previews", 71, 6, 23, 10.5)
    ]
    for name, x, y, w, h in dbs:
        b = patches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.3", ec="#A7F3D0", fc="#FFFFFF", lw=1)
        ax.add_patch(b)
        ax.text(x + w/2, y + h/2, name, color="#064E3B", fontsize=6.8, ha='center', va='center')

    plt.tight_layout()
    output_path = "diagrams/system_architecture.png"
    plt.savefig(output_path, dpi=300, facecolor=fig.get_facecolor(), edgecolor='none', bbox_inches='tight')
    plt.close()
    print(f"Generated: {output_path}")

def draw_workflow_architecture():
    fig, ax = plt.subplots(figsize=(12, 8.5), dpi=300)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    fig.patch.set_facecolor('#F8FAFC')
    ax.set_facecolor('#F8FAFC')

    # Title Banner
    title_box = patches.FancyBboxPatch((5, 93), 90, 5.5, boxstyle="round,pad=0.5", ec="#4338CA", fc="#1E1B4B", lw=1.5)
    ax.add_patch(title_box)
    ax.text(50, 95.8, "MEMORYWEAVER - MULTIMODAL WORKFLOW & LIFECYCLE ARCHITECTURE", color="#FFFFFF", fontsize=11, fontweight='bold', ha='center', va='center')

    # --- PIPELINE 1: Memory Ingestion (Workflow A) ---
    p1_box = patches.FancyBboxPatch((5, 72), 90, 19, boxstyle="round,pad=0.6", ec="#6366F1", fc="#FFFFFF", lw=1.2)
    ax.add_patch(p1_box)
    ax.text(7, 88.5, "WORKFLOW A: MEMORY CREATION & ASYNCHRONOUS INGESTION LIFECYCLE", color="#1E1B4B", fontsize=8.5, fontweight='bold')

    steps_a = [
        ("1. Upload Form\n(Photos/Videos/Docs)\n[UI Sync]", 7, 74, 14, 12),
        ("2. Cloudinary CDN\n(Asset Storage +\nEXIF/GPS Extract)", 23, 74, 15, 12),
        ("3. MongoDB Record\n(Status: 'Processing'\nIdempotent reqId)", 40, 74, 15, 12),
        ("4. Celery Dispatch\n(Flask trigger :6001\nprocess_album task)", 57, 74, 15, 12),
        ("5. Perception AI\n(Florence-2 + YOLO11n\nInsightFace + OCR)", 74, 74, 20, 12)
    ]
    for i, (name, x, y, w, h) in enumerate(steps_a):
        b = patches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.2", ec="#CBD5E1", fc="#EEF2FF" if i < 3 else "#FEF3C7", lw=1)
        ax.add_patch(b)
        ax.text(x + w/2, y + h/2, name, color="#1E1B4B", fontsize=6.8, ha='center', va='center')
        if i < len(steps_a) - 1:
            ax.annotate("", xy=(x + w + 1.8, y + h/2), xytext=(x + w + 0.2, y + h/2), arrowprops=dict(arrowstyle="->", lw=1.5, color="#4338CA"))

    # --- PIPELINE 2: Document Ingestion & RAG (Workflow D) ---
    p2_box = patches.FancyBboxPatch((5, 48), 90, 21, boxstyle="round,pad=0.6", ec="#059669", fc="#FFFFFF", lw=1.2)
    ax.add_patch(p2_box)
    ax.text(7, 66.5, "WORKFLOW D: DEEP DOCUMENT PARSING, OCR & MILVUS LITE VECTORIZATION", color="#065F46", fontsize=8.5, fontweight='bold')

    steps_d = [
        ("1. Multi-Format Doc\nPDF, DOCX, PPTX,\nXLSX, TXT, CSV", 7, 50, 14, 14),
        ("2. Text Parser\nPyPDF2 / python-docx\nNative Stream", 23, 50, 15, 14),
        ("3. Scanned Fallback\nPyMuPDF 2x Raster\nPaddleOCR 3.7.0", 40, 50, 15, 14),
        ("4. Page-Aware Chunk\n~1800 char / 200 overlap\nSnaps Word Bounds", 57, 50, 15, 14),
        ("5. Dense Indexing\nall-MiniLM-L6-v2 (384d)\nMilvus Lite Upsert", 74, 50, 20, 14)
    ]
    for i, (name, x, y, w, h) in enumerate(steps_d):
        b = patches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.2", ec="#A7F3D0", fc="#ECFDF5", lw=1)
        ax.add_patch(b)
        ax.text(x + w/2, y + h/2, name, color="#064E3B", fontsize=6.8, ha='center', va='center')
        if i < len(steps_d) - 1:
            ax.annotate("", xy=(x + w + 1.8, y + h/2), xytext=(x + w + 0.2, y + h/2), arrowprops=dict(arrowstyle="->", lw=1.5, color="#059669"))

    # --- PIPELINE 3: Unified Retrieval & Ask MemoryWeaver (Workflow E & Ask) ---
    p3_box = patches.FancyBboxPatch((5, 4), 90, 41, boxstyle="round,pad=0.6", ec="#D97706", fc="#FFFFFF", lw=1.2)
    ax.add_patch(p3_box)
    ax.text(7, 42.5, "WORKFLOW E & ASK MEMORYWEAVER: UNIFIED MULTI-MODAL RETRIEVAL & GROUNDED RAG", color="#92400E", fontsize=8.5, fontweight='bold')

    b_q = patches.FancyBboxPatch((7, 24), 16, 16, boxstyle="round,pad=0.3", ec="#CBD5E1", fc="#EEF2FF", lw=1)
    ax.add_patch(b_q)
    ax.text(15, 32, "User Question\n+ MemSpace Scoping\n(e.g. 'Trip to Kyoto')", color="#1E1B4B", fontsize=6.8, fontweight='bold', ha='center', va='center')

    ax.annotate("", xy=(24.5, 32), xytext=(23, 32), arrowprops=dict(arrowstyle="->", lw=1.5, color="#4338CA"))

    b_ref = patches.FancyBboxPatch((25, 24), 18, 16, boxstyle="round,pad=0.3", ec="#CBD5E1", fc="#F8FAFC", lw=1)
    ax.add_patch(b_ref)
    ax.text(34, 32, "Query Refiner (LLM)\n(Preserves names,\ndates, places; zero\nfact invention)", color="#0F172A", fontsize=6.8, ha='center', va='center')

    ax.annotate("", xy=(44.5, 32), xytext=(43, 32), arrowprops=dict(arrowstyle="->", lw=1.5, color="#4338CA"))

    b_orch = patches.FancyBboxPatch((45, 12), 24, 28, boxstyle="round,pad=0.4", ec="#FDE68A", fc="#FFFBEB", lw=1.2)
    ax.add_patch(b_orch)
    ax.text(57, 37.5, "Unified Retrieval Orchestrator", color="#78350F", fontsize=7.2, fontweight='bold', ha='center')
    
    provs = [
        ("DocumentProvider (Milvus 384d)", 46.5, 30.5, 21, 5),
        ("EntityProvider (Person graph)", 46.5, 24.5, 21, 5),
        ("PlaceProvider (Geo coordinates)", 46.5, 18.5, 21, 5),
        ("MemoryProvider (Temporal filters)", 46.5, 12.5, 21, 5)
    ]
    for p_name, px, py, pw, ph in provs:
        pb = patches.FancyBboxPatch((px, py), pw, ph, boxstyle="round,pad=0.2", ec="#F59E0B", fc="#FFFFFF", lw=0.8)
        ax.add_patch(pb)
        ax.text(px + pw/2, py + ph/2, p_name, color="#92400E", fontsize=6.2, ha='center', va='center')

    ax.annotate("", xy=(70.5, 32), xytext=(69, 32), arrowprops=dict(arrowstyle="->", lw=1.5, color="#D97706"))

    b_ctx = patches.FancyBboxPatch((71, 24), 23, 16, boxstyle="round,pad=0.3", ec="#A7F3D0", fc="#ECFDF5", lw=1)
    ax.add_patch(b_ctx)
    ax.text(82.5, 32, "Bounded Context &\nSwappable LLM Synthesis\n(Ollama / OpenAI gpt-4o)\nExact Source Citations", color="#065F46", fontsize=6.8, fontweight='bold', ha='center', va='center')

    b_rule = patches.FancyBboxPatch((7, 6), 86, 5, boxstyle="round,pad=0.2", ec="#CBD5E1", fc="#F1F5F9", lw=0.8)
    ax.add_patch(b_rule)
    ax.text(50, 8.5, "DETERMINISTIC RANKING PRIORITY: entity_match (4) > semantic_vector (3) > temporal_filter (2) > text_keyword (1)", color="#1E1B4B", fontsize=6.8, fontweight='bold', ha='center', va='center')

    plt.tight_layout()
    output_path = "diagrams/workflow_architecture.png"
    plt.savefig(output_path, dpi=300, facecolor=fig.get_facecolor(), edgecolor='none', bbox_inches='tight')
    plt.close()
    print(f"Generated: {output_path}")

def draw_ask_rag_architecture():
    fig, ax = plt.subplots(figsize=(12, 6.5), dpi=300)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    fig.patch.set_facecolor('#F8FAFC')
    ax.set_facecolor('#F8FAFC')

    title_box = patches.FancyBboxPatch((5, 91), 90, 6.5, boxstyle="round,pad=0.5", ec="#4338CA", fc="#1E1B4B", lw=1.5)
    ax.add_patch(title_box)
    ax.text(50, 94.2, "ASK MEMORYWEAVER - GROUNDED RETRIEVAL & ANSWER SYNTHESIS", color="#FFFFFF", fontsize=11, fontweight='bold', ha='center', va='center')

    # Step 1
    s1 = patches.FancyBboxPatch((5, 62), 26, 25, boxstyle="round,pad=0.5", ec="#6366F1", fc="#EEF2FF", lw=1.2)
    ax.add_patch(s1)
    ax.text(18, 83, "1. USER QUESTION", color="#1E1B4B", fontsize=8, fontweight='bold', ha='center')
    ax.text(18, 73, "Natural language query\nwith active memSpaceId\n(e.g., 'Where did we stay\nwith Sarah in Kyoto?')", color="#334155", fontsize=6.8, ha='center')

    ax.annotate("", xy=(34, 74.5), xytext=(31.5, 74.5), arrowprops=dict(arrowstyle="->", lw=1.8, color="#4338CA"))

    # Step 2
    s2 = patches.FancyBboxPatch((35, 62), 28, 25, boxstyle="round,pad=0.5", ec="#6366F1", fc="#FFFFFF", lw=1.2)
    ax.add_patch(s2)
    ax.text(49, 83, "2. QUERY REFINEMENT", color="#1E1B4B", fontsize=8, fontweight='bold', ha='center')
    ax.text(49, 73, "LLM rewrites question into\nclean search terms;\npreserves all dates, names,\nand entities with zero hallucination", color="#334155", fontsize=6.8, ha='center')

    ax.annotate("", xy=(66, 74.5), xytext=(63.5, 74.5), arrowprops=dict(arrowstyle="->", lw=1.8, color="#4338CA"))

    # Step 3
    s3 = patches.FancyBboxPatch((67, 62), 28, 25, boxstyle="round,pad=0.5", ec="#D97706", fc="#FFFBEB", lw=1.2)
    ax.add_patch(s3)
    ax.text(81, 83, "3. MULTI-PROVIDER SEARCH", color="#92400E", fontsize=8, fontweight='bold', ha='center')
    ax.text(81, 73, "Milvus Lite 384d Vectors\nMongoDB Person & Places\nMongoDB Memory Timelines\nDeterministic Ranking", color="#78350F", fontsize=6.8, ha='center')

    # Step 4
    ax.annotate("", xy=(81, 56.5), xytext=(81, 62), arrowprops=dict(arrowstyle="->", lw=1.8, color="#D97706"))

    s4 = patches.FancyBboxPatch((52, 28), 43, 28, boxstyle="round,pad=0.5", ec="#059669", fc="#ECFDF5", lw=1.2)
    ax.add_patch(s4)
    ax.text(73.5, 52, "4. BOUNDED CONTEXT & GROUNDED LLM", color="#065F46", fontsize=8, fontweight='bold', ha='center')
    ax.text(73.5, 40, "Formats verified text chunks & memory cards (<16k chars).\nInvokes OpenAI (gpt-4o-mini) or Local Ollama (llama3).\nStrict prompt: 'Answer using only the supplied context.'", color="#064E3B", fontsize=6.8, ha='center')

    # Step 5
    ax.annotate("", xy=(46.5, 42), xytext=(52, 42), arrowprops=dict(arrowstyle="->", lw=1.8, color="#059669"))

    s5 = patches.FancyBboxPatch((5, 28), 41, 28, boxstyle="round,pad=0.5", ec="#4338CA", fc="#FFFFFF", lw=1.2)
    ax.add_patch(s5)
    ax.text(25.5, 52, "5. CITATION-BACKED ANSWER / NO-CONTEXT", color="#1E1B4B", fontsize=8, fontweight='bold', ha='center')
    ax.text(25.5, 40, "Returns grounded response with exact citation chips\nlinking to Document page ranges or Memory dates.\nIf no matches found: honest status: 'no_context'.", color="#334155", fontsize=6.8, ha='center')

    # Guarantee banner
    gb = patches.FancyBboxPatch((5, 6), 90, 17, boxstyle="round,pad=0.4", ec="#CBD5E1", fc="#F8FAFC", lw=1)
    ax.add_patch(gb)
    ax.text(7, 18, "ANTI-HALLUCINATION & SERVICE DEGRADATION RULES:", color="#1E1B4B", fontsize=7.5, fontweight='bold')
    ax.text(7, 10, "* Zero synthetic facts: Model is forbidden from guessing answers when evidence is absent.\n* Pushed-down vector filters: memSpaceId boundary enforced directly inside Milvus Lite query expressions.\n* Graceful 503 fallback: If local Ollama or cloud provider is offline, returns structured HTTP 503.", color="#475569", fontsize=6.8)

    plt.tight_layout()
    output_path = "diagrams/ask_rag_architecture.png"
    plt.savefig(output_path, dpi=300, facecolor=fig.get_facecolor(), edgecolor='none', bbox_inches='tight')
    plt.close()
    print(f"Generated: {output_path}")

def draw_end_to_end_architecture():
    fig, ax = plt.subplots(figsize=(12, 8.5), dpi=300)
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.axis('off')

    fig.patch.set_facecolor('#F8FAFC')
    ax.set_facecolor('#F8FAFC')

    title_box = patches.FancyBboxPatch((5, 93), 90, 5.5, boxstyle="round,pad=0.5", ec="#4338CA", fc="#1E1B4B", lw=1.5)
    ax.add_patch(title_box)
    ax.text(50, 95.8, "MEMORYWEAVER - COMPREHENSIVE END-TO-END MENTAL MODEL", color="#FFFFFF", fontsize=11, fontweight='bold', ha='center', va='center')

    # Nodes
    layers = [
        ("USER INTERACTION LAYER (Web Browser / Mobile Client)\nUploads Media, Enters Documents, Browses Moments, Speaks Voice Notes, Asks Questions", 5, 83, 90, 8, "#EEF2FF", "#4338CA"),
        ("REACT 19 FRONTEND (Vite 8.1 SPA)\nAuthGuard &bull; MemSpaceContext &bull; Moments & Albums &bull; Command Palette &bull; Grounded Ask UI", 5, 71, 90, 8, "#FFFFFF", "#6366F1"),
        ("EXPRESS API GATEWAY & CONTROLLERS (Port 5000)\nJWT Auth &bull; Input Validation &bull; Multi-Tenant MemSpace Boundary &bull; REST Endpoints", 5, 59, 90, 8, "#F8FAFC", "#4338CA"),
        ("PROCESSING & RETRIEVAL DUAL-CORE ENGINE\n[Ingestion Workers]: PyMuPDF + PaddleOCR + Florence-2 + YOLO11n + InsightFace + MiniLM\n[Retrieval Engine]: Unified Orchestrator (Document, Entity, Place, Temporal Providers)", 5, 45, 90, 10, "#FFFBEB", "#D97706"),
        ("HETEROGENEOUS STORAGE & LLM SYNTHESIS\nMongoDB (Models & Schemas) &bull; Milvus Lite (384d Dense Vectors) &bull; Cloudinary CDN (Assets)\nSwappable LLM Provider (Local Ollama / Cloud OpenAI) &rarr; Zero-Hallucination Grounding", 5, 31, 90, 10, "#ECFDF5", "#059669"),
        ("VERIFIABLE GROUNDED RESPONSE & MEMORY JOURNAL\nGrounded answers with exact document page chips & date cards delivered back to the User", 5, 18, 90, 8, "#EEF2FF", "#4338CA")
    ]

    for label, x, y, w, h, fc, ec in layers:
        box = patches.FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.4", ec=ec, fc=fc, lw=1.3)
        ax.add_patch(box)
        ax.text(x + w/2, y + h/2, label, color="#0F172A", fontsize=7.2, fontweight='bold', ha='center', va='center')

    # Connecting arrows
    y_arrows = [83, 71, 59, 45, 31]
    for ya in y_arrows:
        ax.annotate("", xy=(50, ya - 3.8), xytext=(50, ya), arrowprops=dict(arrowstyle="->", lw=2, color="#4338CA"))

    # Bottom summary box
    sum_box = patches.FancyBboxPatch((5, 5), 90, 9, boxstyle="round,pad=0.4", ec="#CBD5E1", fc="#FFFFFF", lw=1)
    ax.add_patch(sum_box)
    ax.text(50, 9.5, "CORE PRINCIPLE: Multimodal Ingestion -> Deep Perception -> Semantic Indexing -> Multi-Provider Retrieval -> Verifiable Grounding", color="#1E1B4B", fontsize=7.5, fontweight='bold', ha='center', va='center')

    plt.tight_layout()
    output_path = "diagrams/end_to_end_architecture.png"
    plt.savefig(output_path, dpi=300, facecolor=fig.get_facecolor(), edgecolor='none', bbox_inches='tight')
    plt.close()
    print(f"Generated: {output_path}")

if __name__ == "__main__":
    draw_system_architecture()
    draw_workflow_architecture()
    draw_ask_rag_architecture()
    draw_end_to_end_architecture()
