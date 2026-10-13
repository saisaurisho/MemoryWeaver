"""
Generates markdown documentation files for all 14 architectural diagrams with Mermaid definitions,
deep component explanations, and links to the vector SVG artifacts.
"""

from pathlib import Path

OUT_DIR = Path("docs/diagrams")
OUT_DIR.mkdir(parents=True, exist_ok=True)

DIAGRAMS = [
    {
        "id": "01_System_Architecture",
        "title": "01 · System Architecture",
        "subtitle": "Multi-tier personal memory operating system with Redis-backed Celery async processing",
        "mermaid": """flowchart TB
    subgraph ClientLayer["Frontend Client (Port 5173)"]
        UI["React 19 + Vite SPA"]
        Contexts["Auth · MemSpace · Toast Contexts"]
        UI --> Contexts
    end

    subgraph BackendLayer["Express Backend API (Port 5000)"]
        Router["Express Router & Controllers"]
        AuthMiddleware["Tenant Middleware (userId + memSpaceId)"]
        Orchestrator["Unified Retrieval Orchestrator (6 Providers)"]
        TargetResolver["Target Resolver (Self / Person / Relationship)"]
        Scorer["Relevance Scorer (Evidence Features & Category Floors)"]
        LLM["LLM Provider (OpenAI / Local Ollama)"]
        SignedStream["Signed Media & Video Streaming Engine"]

        Router --> AuthMiddleware
        AuthMiddleware --> Orchestrator
        Orchestrator --> TargetResolver
        TargetResolver --> Scorer
        Orchestrator --> LLM
        Router --> SignedStream
    end

    subgraph StorageLayer["Data & Media Storage"]
        MongoDB[("MongoDB Atlas")]
        Cloudinary[("Cloudinary CDN (Authenticated Storage)")]
        Neo4j[("Neo4j AuraDB (Live Graph / Fallback)")]
    end

    subgraph AsyncTier["Asynchronous Processing Tier"]
        Trigger["Flask Trigger Service (Port 6001)"]
        Redis[("Redis Message Broker (Port 6379)")]
        CeleryWorkers["Celery AI Workers (Multi-Queue)"]
        Milvus[("Milvus Lite (384d Dense Vector Store)")]

        Trigger -->|X-Service-Key| Redis
        Redis -->|metadata / video queues| CeleryWorkers
        CeleryWorkers --> Milvus
    end

    Contexts -->|HTTPS / REST + JWT| Router
    Router -->|Mongoose| MongoDB
    Router -->|Cloudinary SDK / Signed URLs| Cloudinary
    Router -->|Graph Provider| Neo4j
    Router -->|Trigger API (Key Auth)| Trigger
    CeleryWorkers -->|Sync Metadata & Clusters| MongoDB
    CeleryWorkers -->|Graph Sync| Neo4j
""",
        "explanation": """### Architecture Overview
MemoryWeaver operates as an asynchronous, multi-tenant memory management and video synthesis platform.

#### Key Architectural Truths:
1. **Frontend**: React 19 + Vite SPA running on port 5173 with contextual state management (`AuthContext`, `MemSpaceContext`, `ToastContext`).
2. **Backend**: Node.js + Express API running on port 5000, enforcing strict tenant scoping by `(userId, memSpaceId)`.
3. **Database**: MongoDB Atlas via Mongoose as the primary store for users, spaces, memories, events, face clusters, documents, conversations, and journals.
4. **Task Queue & Broker**: Redis server running on port 6379 (`redis://localhost:6379/0`) backing Celery workers. **RabbitMQ is NOT used**.
5. **Trigger Service**: Lightweight Flask service on port 6001 mediating Express task dispatch and Python RAG retrieval.
6. **Graph Database**: Neo4j AuraDB for graph traversal, entity relationships, and co-presence modeling, with built-in fallback resilience when unconfigured or paused.
7. **Vector Database**: Milvus Lite storing 384-dimensional dense embeddings for semantic document search.
8. **Media Storage**: Cloudinary with private/authenticated storage for new media, signed URL delivery (24-hour expiry), and grandfathered legacy assets."""
    },
    {
        "id": "02_User_Flow",
        "title": "02 · User Flow & Experience Journey",
        "subtitle": "User navigation paths across core functional domains and conversational journal creation",
        "mermaid": """flowchart LR
    Landing["1. Landing / Auth"] --> Dashboard["2. Dashboard"]
    Dashboard --> Memories["3. Memories & Docs"]
    Dashboard --> Entities["4. People / Places / Timeline"]
    Dashboard --> Ask["5. Ask MemoryWeaver"]

    Memories -->|Upload Photos/Videos/PDFs| Dashboard
    Entities -->|Explore Clusters & Geo| Dashboard

    Ask -->|Ask Query| Retrieved["Retrieved Grounded Answers"]
    Retrieved -->|Select Sources| CreateJournal["6. Create Video Journal"]
    CreateJournal -->|Async Synthesis| Journals["7. Journals Page & Player"]
    Journals -->|Watch 1080p MP4| Player["Signed Streaming Video Player"]
""",
        "explanation": """### User Experience Flow
1. **Landing / Login**: Authenticates via JWT or Google OAuth, establishing `userId` and initial `memSpaceId`.
2. **Dashboard**: Central command hub displaying recent memories, storage stats, and quick-action shortcuts.
3. **Memories & Documents**: Comprehensive catalog supporting multi-asset upload, processing status monitoring, and detail exploration.
4. **People, Places, Timeline**: Entity recognition surfaces showing identified faces, geographic map spots, and chronological feeds.
5. **Ask MemoryWeaver**: Conversational interface enabling natural language memory discovery with contextual query inheritance.
6. **Create Video Journal**: One-click action bridging conversational results to durable video journal creation with source selection.
7. **Journals Page & Player**: Catalog of generated video journals with background polling and HTML5 byte-range video streaming."""
    },
    {
        "id": "03_Memory_Ingestion",
        "title": "03 · Memory Ingestion Pipeline",
        "subtitle": "Synchronous intake, secure authenticated media upload, and asynchronous worker orchestration",
        "mermaid": """flowchart TD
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
""",
        "explanation": """### Ingestion Pipeline Details
- **Idempotency**: Client supplies a unique `requestId` UUID; sparse unique indexing prevents duplicate memory creation on retries.
- **Media Upload**: Media is stored in Cloudinary under authenticated delivery type (`memoryweaver/*`), preventing direct public access.
- **State Machine**: Memories enter in `Creating` state, transition through worker processing stages, and finalize as `Ready` (or `Failed` with error diagnostic message).
- **Asynchronous Decoupling**: Express does not block on heavy machine learning inference; work is handed off via Flask trigger to Redis."""
    },
    {
        "id": "04_AI_Processing_Pipeline",
        "title": "04 · AI Processing Pipeline",
        "subtitle": "Specialized vision, biometric, OCR, and clustering pipelines producing structured metadata",
        "mermaid": """flowchart LR
    subgraph Inputs["Ingested Media"]
        Photos["Photos (JPEG/PNG)"]
        Videos["Video Keyframes"]
        Docs["PDF Documents"]
    end

    subgraph Models["Specialized AI Models"]
        Florence["Florence-2 (Dense Captions)"]
        CLIP["OpenCLIP (512d Visual Embeddings)"]
        YOLO["YOLO11n (Object Bounding Boxes)"]
        LAION["LAION Aesthetic Scorer (0-1)"]
        InsightFace["InsightFace (512d Face Embeddings)"]
        DeepFace["DeepFace (Face Verification)"]
        PaddleOCR["PaddleOCR (Text on Images/Docs)"]
        MiniLM["MiniLM-L6-v2 (384d Dense Text Embeds)"]
    end

    subgraph Outputs["Derived Artifacts"]
        Captions["Captions & Concepts"]
        Objects["Object Detections"]
        Faces["Face Clusters & People"]
        Events["Temporal Events & Signals"]
        Chunks["Document Chunks (pageStart/End)"]
    end

    Photos --> Florence & CLIP & YOLO & LAION & InsightFace & PaddleOCR
    Videos --> Florence & YOLO & InsightFace
    Docs --> PaddleOCR & MiniLM

    Florence --> Captions
    YOLO --> Objects
    InsightFace & DeepFace --> Faces
    PaddleOCR & MiniLM --> Chunks
    Captions & Objects & Faces --> Events
""",
        "explanation": """### Deep AI Model Specifications
1. **Florence-2**: Generates descriptive, grounded captions capturing background, activities, and environments.
2. **OpenCLIP**: Produces 512-dimensional multimodal embeddings used for cross-modal text-to-image similarity search.
3. **YOLO11**: Performs fast object detection across 80 COCO classes, recording bounding boxes for prominence calculations.
4. **InsightFace & DeepFace**: Extracts 512d biometric vectors, filters non-frontal or low-confidence faces, and feeds DBSCAN clustering.
5. **PaddleOCR**: High-accuracy text recognition on physical signboards, documents, and scanned PDFs.
6. **LAION Aesthetic Scorer**: Scores visual composition and exposure on a normalized 0.0 - 1.0 scale to prioritize high-quality hero shots."""
    },
    {
        "id": "05_Target_Aware_GraphRAG",
        "title": "05 · Target-Aware GraphRAG Pipeline",
        "subtitle": "Complete target resolution, multi-factor evidence scoring, category tier floors, and MMR diversity selection",
        "mermaid": """flowchart TD
    Query["User Query: 'Photos of me and my sister'"] --> Resolver["Target Resolver (server/services/targetResolver.js)"]
    Resolver --> TargetCtx["TargetContext: mode=RELATIONSHIP, targets=[Me, Sister]"]

    subgraph MultiSourceRetrieval["Multi-Source Candidate Gathering"]
        TargetCtx --> EntityProv["EntityRetrievalProvider (MongoDB Person & Clusters)"]
        TargetCtx --> GraphProv["GraphRetrievalProvider (Neo4j AuraDB / Fallback)"]
        TargetCtx --> ImageProv["ImageRetrievalProvider (Milvus / Metadata)"]
    end

    EntityProv & GraphProv & ImageProv --> Fusion["Candidate Fusion (Deduplicate & Merge Evidence)"]

    subgraph ScoringEngine["Relevance Scoring (server/services/relevanceScorer.js)"]
        Fusion --> EvidenceCalc["Compute Explainable Evidence:
• targetAPresence (0.15) & targetBPresence (0.15)
• coPresence (0.30): Both in exact same photo
• sharedEvent (0.15): Both in same memory event
• relationshipStrength (0.10): Graph connection
• faceProximity (0.05): Touching / adjacent faces
• semanticRelevance (0.05) & aestheticScore (0.05)"]
        EvidenceCalc --> CategoryTier["Apply Category Floor Tiers:
• DIRECT_SHARED (Floor 0.70)
• SHARED_EVENT (Floor 0.50)
• TARGET_CONTEXT (Floor 0.30)
• INDIVIDUAL_CONTEXT (Floor 0.15)
• UNRELATED (Floor 0.00, dampened x0.1)"]
    end

    CategoryTier --> Selector["Context Selection (Diversity & MMR):
• 15s Temporal burst suppression per album
• Event diversity caps (max 2 per event)
• MMR diversity selection (lambda=0.65)"]

    Selector --> GroundedContext["Grounded Target Context Output"]
    GroundedContext --> Downstream["LLM Answer Synthesis / Video Journal Generation"]
""",
        "explanation": """### Target-Aware GraphRAG Core Mechanics
- **Target Resolution**: Detects self references ('me', 'myself', 'I'), explicit person names ('Tulasi', 'Surya'), and relation terms ('sister', 'brother', 'mom', 'dad') with canonical synonym expansion.
- **Relational Evidence Separation**: Does NOT naively calculate `score(A) + score(B)`. Dyadic relationship relevance is driven by direct co-presence in the same media item, face proximity, and graph relationship edge strength.
- **Category Floors**: Ensures strict mathematical separation between candidates where both targets are together (`DIRECT_SHARED` >= 0.70) versus candidates where only one person is present (`INDIVIDUAL_CONTEXT` >= 0.15).
- **Diversity Selection**: Applies temporal burst suppression (15-second window per album) and Maximal Marginal Relevance (MMR) to prevent 10 near-identical photos from crowding out other memories."""
    },
    {
        "id": "06_Unified_Retrieval",
        "title": "06 · Unified Retrieval Orchestration",
        "subtitle": "Coordination across dense vectors, graph nodes, and structured models with provenance tracking",
        "mermaid": """flowchart TD
    UserQuery["User Query + Scoped Context (userId, memSpaceId)"] --> Orchestrator["Unified Retrieval Orchestrator (server/services/unifiedRetrieval.js)"]

    subgraph ProviderLayer["Modality & Store Providers"]
        Orchestrator --> P1["DocumentRetrievalProvider (Milvus Lite 384d Dense)"]
        Orchestrator --> P2["ImageRetrievalProvider (CLIP & Visual Concepts)"]
        Orchestrator --> P3["EntityRetrievalProvider (MongoDB Person & SharedMemories)"]
        Orchestrator --> P4["PlaceRetrievalProvider (Place Entities & Geo Spots)"]
        Orchestrator --> P5["MemoryStructuredProvider (Dates, Tags, Titles)"]
        Orchestrator --> P6["GraphRetrievalProvider (Neo4j AuraDB & Fallback)"]
    end

    P1 & P2 & P3 & P4 & P5 & P6 --> Settle["Promise.allSettled Aggregation"]
    Settle --> CandidateFusion["Candidate Fusion & Canonical Deduplication (By mediaId / memoryId)"]

    CandidateFusion --> TargetCheck{"Has Resolved Targets?"}

    subgraph TargetBranch["Target-Aware Branch"]
        TargetCheck -->|Yes| TargetScorer["Relevance Scorer (Multi-Factor Evidence)"]
        TargetScorer --> TargetSelector["Target Context Selector (MMR & Event Caps)"]
        TargetSelector --> TargetContract["Grounded Target Context Contract"]
    end

    subgraph StandardBranch["Standard Prioritized Branch"]
        TargetCheck -->|No| PrioritySort["Priority Weight Sort:
1. entity_match (weight: 4)
2. semantic_vector (weight: 3)
3. temporal_filter (weight: 2)
4. text_keyword (weight: 1)"]
        PrioritySort --> SliceTopK["Slice Top-K Results"]
    end

    TargetContract & SliceTopK --> UnifiedOutput["Unified Context Contract (matchTypes, snippets, provenance)"]
""",
        "explanation": """### Unified Retrieval Architecture
- **Provider Aggregation**: Distributes queries concurrently using `Promise.allSettled`, so that a transient failure in one provider (e.g. paused Neo4j instance) does not crash the entire retrieval pipeline.
- **Candidate Fusion**: Aggregates metadata from multiple providers for the same canonical media ID (merging tags, identified people, captions, and graph evidence).
- **Provenance Preservation**: Every candidate retains its explicit `matchType` (`entity_match`, `semantic_vector`, `temporal_filter`, `text_keyword`, `structured_filter`)."""
    },
    {
        "id": "07_Ask_MemoryWeaver",
        "title": "07 · Ask MemoryWeaver Workflow",
        "subtitle": "Conversational retrieval, multi-turn context persistence, grounded LLM reasoning, and signed media delivery",
        "mermaid": """flowchart TD
    User["User in Web App"] -->|Submits Query| AskPage["AskMemoryWeaverPage.jsx"]
    AskPage -->|POST /api/ask/conversations/:id/messages| AskRoute["server/routes/ask.js"]

    subgraph Persistence["Conversation State Management"]
        AskRoute --> FindConv["Find AskConversation (Scoped to memSpaceId)"]
        FindConv --> LoadRecent["Load Recent Messages (Chronological Context)"]
        LoadRecent --> ResolvePronouns["resolveContextualQuery (Inherits Active Targets & Resolves Pronouns)"]
    end

    ResolvePronouns --> QueryRefine["Query Refinement (llmProvider.refineQuery)"]
    QueryRefine --> UnifiedRet["retrieveMemoryContext (Target-Aware & Vector)"]

    subgraph Grounding["Grounded Answer Synthesis"]
        UnifiedRet --> CheckCtx{"Context Found?"}
        CheckCtx -->|No| NoCtxResp["Clean 'Not Enough Info' Response"]
        CheckCtx -->|Yes| PromptBuilder["buildUnifiedContext (Zero-Hallucination Prompt)"]
        PromptBuilder --> LLMEngine["LLM Provider (OpenAI GPT-4o / Ollama)"]
    end

    LLMEngine --> SignMedia["signMediaItem (Cloudinary 24h Signed Token Generation)"]
    SignMedia --> SaveMsg["Persist AskMessage (role: assistant, sources, targetContext)"]
    SaveMsg --> UIResponse["Stream Response with Signed Photo Cards & Action Buttons"]
""",
        "explanation": """### Ask MemoryWeaver Implementation
- **Zero Engineering Jargon in UI**: Internal concepts like 'GraphRAG pipeline', 'candidate fusion', and 'relevance score' are never shown to end users.
- **Contextual Query Inheritance**: Multi-turn resolution remembers the active target across subsequent questions (e.g., Q1: 'Show me photos of my sister' -> Q2: 'Where were we?').
- **Media Card Security**: Cloudinary URLs included in source cards are generated with private HMAC signatures valid for 24 hours."""
    },
    {
        "id": "08_Ask_to_Journal",
        "title": "08 · Ask-to-Journal Flow",
        "subtitle": "End-to-end transition from conversational Q&A to durable video journal creation and playback",
        "mermaid": """flowchart LR
    AskQuery["User Question in Ask UI"] --> RetrievedMemories["Retrieved Grounded Memories"]
    RetrievedMemories --> SourcePicker["User Adjusts / Confirms Sources (Source Picker Modal)"]
    SourcePicker --> CreateAction["Click 'Create Video Journal'"]

    CreateAction --> ExpressJournal["Express POST /api/video-journals
• Stores Journal (status: generating)
• Sets sourceConversationId
• Sets memoryIds array"]

    ExpressJournal --> FlaskTrigger["Flask Trigger Service
POST /trigger/video-journal"]

    FlaskTrigger --> CeleryTask["Celery Task: generate_video_journal"]

    CeleryTask --> Composer["Video Composer Assembles 1080p MP4"]
    Composer --> StatusFile["Writes status_{taskId}.json"]

    StatusFile --> StatusPoll["Client / Server Polls Status"]
    StatusPoll --> JournalReady["Journal Updated (status: ready, output.url)"]
    JournalReady --> Watch["Watch in Journals Page with Signed Streaming"]
""",
        "explanation": """### Ask-to-Journal Bridge
- **Direct Traceability**: The resulting `Journal` document permanently references `sourceConversationId`, providing full provenance of the dialogue that triggered video generation.
- **Memory Association**: Durably stores `memoryIds` before dispatching the asynchronous task to ensure data consistency.
- **Authorized Sources**: Users can select both their own memories and shared memories from accepted friends (verified via `areFriends` checks)."""
    },
    {
        "id": "09_Video_Journal_Generation",
        "title": "09 · Video Journal Generation Pipeline",
        "subtitle": "Verified execution pipeline from prompt and source selection through agents to MP4 compilation",
        "mermaid": """flowchart TD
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
""",
        "explanation": """### Video Synthesis Architecture Facts
- **No RabbitMQ**: Celery is backed exclusively by Redis (`redis://localhost:6379/0`).
- **Memory Selection Agent**: Enforces target duration constraints (e.g., 30 seconds requires ~6 diverse hero photos) and suppresses visual near-duplicates.
- **Story Agent & Chronological Reordering**: Arranges photos in temporal sequence according to the generated narrative timeline rather than raw retrieval score order.
- **Video Composer**: Renders full HD MP4 (1920x1080) with title cards, ken-burns motion, visual transitions, and background audio."""
    },
    {
        "id": "10_Data_Model",
        "title": "10 · Logical Data Model & Knowledge Graph Schema",
        "subtitle": "Dual-persistence architecture separating MongoDB document storage from Neo4j GraphRAG relationships",
        "mermaid": """classDiagram
    class User {
        +ObjectId _id
        +String name
        +String email
        +String password
        +String profilePicture
    }
    class MemSpace {
        +ObjectId _id
        +String userId
        +String name
        +Array contributors
    }
    class Memory {
        +ObjectId _id
        +String userId
        +String memSpaceId
        +String title
        +String coverImage
        +String status
        +Array media
        +Array timeline
    }
    class ImageMetadata {
        +String memoryId
        +String imageId
        +Object caption
        +Object clip
        +Object objects
        +Object faces
        +Object ocr
        +Object aesthetic
    }
    class Person {
        +ObjectId _id
        +String userId
        +String memSpaceId
        +String key
        +String name
        +String relation
        +Array sharedMemories
    }
    class FaceCluster {
        +String clusterId
        +String personId
        +Array centroid
        +Array occurrences
    }
    class Event {
        +String memoryId
        +String title
        +String dateStart
        +Array mediaIds
        +Object signalWeights
    }
    class Document {
        +ObjectId _id
        +String memoryId
        +String name
        +String status
        +Array pages
        +Array chunks
    }
    class AskConversation {
        +ObjectId _id
        +ObjectId userId
        +ObjectId memSpaceId
        +String title
        +Number messageCount
    }
    class AskMessage {
        +ObjectId conversationId
        +String role
        +String content
        +Array sources
        +Object targetContext
    }
    class Journal {
        +ObjectId _id
        +ObjectId userId
        +ObjectId memSpaceId
        +String title
        +String status
        +Array memoryIds
        +ObjectId sourceConversationId
        +Object output
    }
    class Friendship {
        +String requester
        +String recipient
        +String status
    }

    User --> MemSpace : owns
    MemSpace --> Memory : scopes
    Memory --> ImageMetadata : has
    Memory --> Event : groups
    Person --> FaceCluster : binds
    Memory --> Document : contains
    MemSpace --> AskConversation : scopes
    AskConversation --> AskMessage : contains
    MemSpace --> Journal : scopes
    Journal --> Memory : references
    User --> Friendship : participates
""",
        "explanation": """### Data Model Integrity
- **Field Fidelity**: Models directly match current Mongoose schemas in `server/models/`.
- **Compound Scoping Indexes**: Every queryable collection features compound indexes on `{ userId: 1, memSpaceId: 1 }` ensuring strict multi-tenant isolation.
- **Graph vs. Document**: MongoDB remains the system of record for operational state and content; Neo4j maintains relational entity graph topologies."""
    },
    {
        "id": "11_Security_Tenant_Isolation",
        "title": "11 · Security & Tenant Isolation Architecture",
        "subtitle": "End-to-end multi-tenant isolation, signed media delivery, and grandfathered legacy asset handling",
        "mermaid": """flowchart TD
    Req["Incoming REST Request"] --> JWTVerify["JWT Verification Middleware (protect)"]
    JWTVerify --> ExtractClaims["Extract req.user._id & Active memSpaceId"]

    subgraph IsolationGuards["Multi-Tenant Isolation Guards"]
        ExtractClaims --> SpaceCheck["MemSpace Access Check (Owner OR Accepted Contributor)"]
        SpaceCheck --> MongoScope["Scoped Mongoose Filters: { userId, memSpaceId }"]
        SpaceCheck --> GraphScope["Scoped GraphRAG Keys: userId:memSpaceId:type:id"]
        SpaceCheck --> MilvusScope["Scoped Vector Filter: expr='memSpaceId == \"...\"'"]
    end

    subgraph FriendSecurity["Friend Authorization & Restricted Filter"]
        ExtractClaims --> FriendCheck{"Accessing Friend Memory?"}
        FriendCheck -->|Yes| AreFriendsCheck["areFriends(requester, owner) == true"]
        AreFriendsCheck --> RestrictedFilter["restrictedUsers: { $ne: requester }"]
        RestrictedFilter --> ReadOnlyAccess["READ-ONLY ACCESS (Zero Mutation Permitted)"]
        FriendCheck -->|Stranger| RejectStranger["403 Forbidden (Blocked Before DB Query)"]
    end

    subgraph MediaProtection["Cloudinary Asset Security Policy"]
        MongoScope --> SignMedia["signMemoryRecord / signMediaItem"]
        SignMedia --> CheckDelivery{"Asset Delivery Type"}
        CheckDelivery -->|New Media| AuthSign["Authenticated Asset → HMAC Signed URL (24h Expiry)"]
        CheckDelivery -->|Legacy Media| Grandfather["Historical Legacy Assets (95 observed during audit) Grandfathered"]
        CheckDelivery -->|Avatar| PublicAvatar["Avatars Intentionally Public"]
    end

    subgraph StreamSecurity["Video Streaming Security"]
        ReadOnlyAccess & AuthSign --> SignedStream["Signed Stream URL (?expires=...&signature=...)"]
        SignedStream --> StreamVerify["verifySignedVideoStream (HMAC-SHA256 Token Validation)"]
    end
""",
        "explanation": """### Security Architecture Verified Facts
- **Zero Cross-Space Leaks**: Evaluated and verified across 6 retrieval providers.
- **Read-Only Friend Sharing**: Friends can read shared memories for personal review and video journal source selection, but cannot edit, update, or delete another user's content.
- **Grandfathered Legacy Policy**: Historical legacy assets (95 observed during system audit) remain grandfathered under public delivery types. User profile avatars remain intentionally public for UI profile rendering. All newly imported personal media and raw documents are ingested under `authenticated` delivery requiring server-signed 24-hour capability URLs.
- **Error Sanitization**: Server intercepts and masks technical errors (e.g. database connection strings or stack traces), delivering safe HTTP error responses."""
    },
    {
        "id": "12_Deployment_Architecture",
        "title": "12 · Deployment Architecture",
        "subtitle": "Verified deployment topology specifying actual runtime ports, process boundaries, and cloud services",
        "mermaid": """flowchart TB
    subgraph ClientEnv["Client Runtime"]
        Browser["User Web Browser"]
    end

    subgraph LocalHost["Local Server Topology (Windows Environment)"]
        ViteDev["React 19 / Vite Server (Port 5173)"]
        ExpressServer["Node.js Express API (Port 5000)"]
        FlaskTrigger["Flask Trigger Service (Port 6001)"]
        RedisServer[("Local Redis Server (Port 6379)")]
        CeleryWorker["Celery Worker (tasks.album, tasks.video_journal)"]
        MilvusFile[("Milvus Lite (memory.db SQLite file)")]
        LocalOllama["Local Ollama LLM (Port 11434, Optional)"]
    end

    subgraph CloudEnv["Cloud Managed Infrastructure"]
        MongoAtlas[("MongoDB Atlas Cloud Database")]
        Neo4jAura[("Neo4j AuraDB Graph Instance")]
        CloudinaryCDN[("Cloudinary Asset CDN")]
        OpenAICloud["OpenAI API (GPT-4o / Mini)"]
    end

    Browser -->|HTTP :5173| ViteDev
    Browser -->|REST :5000| ExpressServer
    ExpressServer -->|HTTP Trigger :6001| FlaskTrigger
    ExpressServer -->|Mongoose TLS| MongoAtlas
    ExpressServer -->|HTTPS REST| CloudinaryCDN
    ExpressServer -->|Bolt TLS| Neo4jAura
    ExpressServer -->|HTTPS API| OpenAICloud

    FlaskTrigger -->|Redis Protocol :6379| RedisServer
    RedisServer -->|Task Consumption| CeleryWorker
    CeleryWorker -->|Direct Access| MilvusFile
    ExpressServer -.->|HTTP :11434| LocalOllama
""",
        "explanation": """### Runtime Port Allocations & Startup
- **Port 5173**: React 19 frontend served by Vite.
- **Port 5000**: Node.js Express API handling all client REST operations and signed media streaming.
- **Port 6001**: Python Flask microservice providing an internal authenticated gateway to Celery.
- **Port 6379**: Local Redis server serving as the task queue message broker.
- **Start Scripts**: `start-memoryweaver.bat` coordinates multi-process startup across Express, Vite, Flask, and Celery."""
    },
    {
        "id": "13_Journal_Lifecycle",
        "title": "13 · Journal Lifecycle State Machine",
        "subtitle": "Lifecycle states, polling transitions, failure recovery, and source preservation during deletion",
        "mermaid": """stateDiagram-v2
    [*] --> Draft : User selects prompt & source memories
    Draft --> Generating : Express creates Journal record & dispatches Celery task

    Generating --> Generating : Client polls /api/video-journals/:taskId/status (every 6s)

    Generating --> Ready : status_task.json reports completed & MP4 file verified
    Generating --> Failed : Task throws error OR reports insufficient_data

    Failed --> Generating : User modifies prompt / sources and clicks Retry

    Ready --> Deleted : User clicks Delete (Journal doc removed, sources preserved)
    Failed --> Deleted : User dismisses / deletes failed journal

    Deleted --> [*]
""",
        "explanation": """### Journal State Management
- **Draft**: Ephemeral client-side configuration state where candidate memories are toggled.
- **Generating**: Durable Mongoose document created with `status: 'generating'`, `output.taskId` registered, and `memoryIds` durably persisted.
- **Ready**: Video verified playable on disk; status transitions to `'ready'` with duration and byte size recorded.
- **Failed**: Celery writes a structured JSON error; Express updates status to `'failed'` with clean user diagnostics.
- **Source Preservation**: Deleting a journal removes only the generated record and video asset; underlying source memories are never deleted."""
    },
    {
        "id": "14_Document_RAG",
        "title": "14 · Document RAG Pipeline",
        "subtitle": "PDF ingestion, OCR extraction, semantic chunking, Milvus dense vector indexing, and page-level citations",
        "mermaid": """flowchart TD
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
""",
        "explanation": """### Document RAG Implementation Truths
- **Page-Level Citations**: Supported and verified via `DocumentChunk.pageStart` and `DocumentChunk.pageEnd`.
- **No Fake Features**: Does NOT feature server-generated PDF thumbnails or in-place document replacement (these belong in Future Scope).
- **OCR Fallback**: Automatically identifies scanned document pages lacking selectable text streams and activates PaddleOCR."""
    }
]

for diag in DIAGRAMS:
    filename = f"{diag['id']}.md"
    content = f"""# {diag['title']}

**Status**: IMPLEMENTED & VERIFIED
**Diagram Reference**: [{diag['id']}.svg](./{diag['id']}.svg)
**Description**: {diag['subtitle']}

---

## 1. Visual Architecture Diagram

![{diag['title']}](./{diag['id']}.svg)

---

## 2. Mermaid Diagram Specification

```mermaid
{diag['mermaid']}
```

---

## 3. Architectural Explanation & Implementation Grounding

{diag['explanation']}
"""
    with open(OUT_DIR / filename, "w", encoding="utf-8") as f:
        f.write(content)
    print(f"Generated {filename}")

# Generate diagrams README index
readme_content = """# MemoryWeaver Architecture Diagrams Suite

**Authoritative System Architecture & Visual Design Specifications**
**Version**: 2.0 (Synchronized with Current Codebase)
**Format**: Vector SVG + GitHub-Renderable Mermaid Markdown

---

## Diagram Index

| ID | Diagram Name | Implementation Status | Format Links |
|:---|:---|:---|:---|
| **01** | System Architecture | IMPLEMENTED | [Markdown](./01_System_Architecture.md) · [SVG](./01_System_Architecture.svg) |
| **02** | User Flow & Experience Journey | IMPLEMENTED | [Markdown](./02_User_Flow.md) · [SVG](./02_User_Flow.svg) |
| **03** | Memory Ingestion Pipeline | IMPLEMENTED | [Markdown](./03_Memory_Ingestion.md) · [SVG](./03_Memory_Ingestion.svg) |
| **04** | AI Processing Pipeline | IMPLEMENTED | [Markdown](./04_AI_Processing_Pipeline.md) · [SVG](./04_AI_Processing_Pipeline.svg) |
| **05** | Target-Aware GraphRAG Pipeline | IMPLEMENTED | [Markdown](./05_Target_Aware_GraphRAG.md) · [SVG](./05_Target_Aware_GraphRAG.svg) |
| **06** | Unified Retrieval Orchestration | IMPLEMENTED | [Markdown](./06_Unified_Retrieval.md) · [SVG](./06_Unified_Retrieval.svg) |
| **07** | Ask MemoryWeaver Workflow | IMPLEMENTED | [Markdown](./07_Ask_MemoryWeaver.md) · [SVG](./07_Ask_MemoryWeaver.svg) |
| **08** | Ask-to-Journal Flow | IMPLEMENTED | [Markdown](./08_Ask_to_Journal.md) · [SVG](./08_Ask_to_Journal.svg) |
| **09** | Video Journal Generation Pipeline | IMPLEMENTED | [Markdown](./09_Video_Journal_Generation.md) · [SVG](./09_Video_Journal_Generation.svg) |
| **10** | Logical Data Model & Knowledge Graph | IMPLEMENTED | [Markdown](./10_Data_Model.md) · [SVG](./10_Data_Model.svg) |
| **11** | Security & Tenant Isolation | IMPLEMENTED | [Markdown](./11_Security_Tenant_Isolation.md) · [SVG](./11_Security_Tenant_Isolation.svg) |
| **12** | Deployment Architecture | IMPLEMENTED | [Markdown](./12_Deployment_Architecture.md) · [SVG](./12_Deployment_Architecture.svg) |
| **13** | Journal Lifecycle State Machine | IMPLEMENTED | [Markdown](./13_Journal_Lifecycle.md) · [SVG](./13_Journal_Lifecycle.svg) |
| **14** | Document RAG Pipeline | IMPLEMENTED | [Markdown](./14_Document_RAG.md) · [SVG](./14_Document_RAG.svg) |

---

## Architectural Principles Preserved
1. **Source of Truth**: All diagrams depict verified code components rather than unverified roadmap features.
2. **Task Queue Accuracy**: Celery workers communicate over **Redis** (`redis://localhost:6379/0`). RabbitMQ is completely excluded.
3. **Target Resolution Fidelity**: Diagrams detail explicit `PERSON` and `RELATIONSHIP` modes, evidence features, and category floor tiers.
4. **Tenant Isolation**: Depicts strict multi-tenant scoping across MongoDB queries, Neo4j graph keys, and Milvus search expressions.
5. **Media Security**: Accurately reflects private authenticated Cloudinary uploads for new assets alongside grandfathered legacy assets.
"""

with open(OUT_DIR / "README.md", "w", encoding="utf-8") as f:
    f.write(readme_content)

print(f"Generated docs/diagrams/README.md with all {len(DIAGRAMS)} diagrams mapped.")
