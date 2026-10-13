# 🌟 MemoryWeaver

<div align="center">

### *The Privacy-First Personal Memory Operating System*

[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-4.x-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![Node.js](https://img.shields.io/badge/Node.js-20.x%20%7C%2022.x-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)](https://python.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-6.x%2B-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Milvus Lite](https://img.shields.io/badge/Milvus%20Lite-Vector%20Store-00A4E4?logo=milvus&logoColor=white)](https://milvus.io/)
[![PyTorch](https://img.shields.io/badge/PyTorch-2.x-EE4C2C?logo=pytorch&logoColor=white)](https://pytorch.org/)
[![Ollama](https://img.shields.io/badge/Ollama-Offline%20LLM-black?logo=ollama&logoColor=white)](https://ollama.com/)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

> **"Memories should feel connected, not scattered."**  
> MemoryWeaver unites personal photos, home videos, relationships, physical journeys, documents, and life narratives into private, isolated memory workspaces termed **MemSpaces**. Powered by local and cloud AI pipelines, dense semantic vector search, automated face recognition clustering, and verifiable conversational RAG.

[Getting Started](#-getting-started) •
[Features](#-key-features) •
[Architecture](#-system-architecture) •
[AI Engine](#-ai--computer-vision-engine) •
[Ask & RAG](#-ask-memoryweaver--unified-rag) •
[Documentation](#-documentation)

---

</div>

## 📸 Overview

Every interface adheres strictly to the **No Fake Data Rule**: empty database states are presented honestly, and user data, statistics, search results, stories, or AI citations are never fabricated.

MemoryWeaver is designed as a personal operating system rather than a generic SaaS dashboard:
- **Warm Editorial Aesthetic**: Crafted with warm ivory tones, translucent glass surfaces, lavender/purple interactive states, and deep indigo typography.
- **Strict Tenancy (MemSpaces)**: Seamlessly separate your Personal life, Family history, and Work projects with hard data boundaries.
- **Grounded AI**: Ask complex questions about your life and receive answers backed by exact citations (document page numbers, dates, locations, and tagged people).
- **100% Offline Capable**: Supports local vector embeddings with `all-MiniLM-L6-v2` and offline local LLMs with **Ollama**.

---

## ✨ Key Features

### 🖼️ Moments, Albums & Media
- **Rich Media Support**: Upload photos, videos, and multi-format documents in a unified single-step flow.
- **Automated Cover Selection**: Uses OpenCLIP ViT-B/32 and LAION aesthetic scoring to select the best visual cover for each memory.
- **Real Previews**: Immediate client previews, video posters, and EXIF/GPS extraction; no placeholder icons.
- **Privacy Controls**: Exclude specific friends from seeing sensitive memories via per-memory restriction lists.

### 🤖 Multi-Modal AI Perception
- **Image Captioning**: Microsoft Florence-2 base generates descriptive captions and dense regional tags.
- **Object Detection**: Ultralytics YOLO11 nano (`yolo11n.pt`) detects 80 COCO classes with bounding boxes.
- **Face Detection & Embeddings**: InsightFace (`buffalo_l`) extracts 512-dimensional facial recognition vectors.
- **Emotion Analysis**: DeepFace classifies facial expressions (happy, neutral, sad, etc.).
- **OCR Engine**: PaddleOCR 3.7.0 extracts text from images, signs, and labels.
- **Video Keyframe Ingestion**: Celery background tasks sample video frames (~1.5s intervals) and execute full vision pipelines.

### 👥 Social & AI Face Clustering
- **DBSCAN Face Clustering**: Automatically groups recurring faces across albums into visual clusters.
- **Interactive Labeling**: Identify and label face clusters to associate them with a `Person` profile.
- **Bilateral Friendships**: Send requests, accept/reject, view friend stats (photo counts, albums, shared moments), and synchronize status in real time.

### 📄 Deep Document Processing
- **Supported Formats**: Ingests PDF, Word (`.docx`), PowerPoint (`.pptx`), Excel (`.xlsx`), Plain Text (`.txt`), and CSV (`.csv`).
- **Scanned PDF Support**: Detects scanned pages, rasterizes via PyMuPDF at 2x resolution, and applies PaddleOCR.
- **Page-Aware Chunking**: Bounded chunks (~1800 characters, 200 overlap) snapping to word boundaries and tracking start/end pages.
- **Dense Vector Search**: `all-MiniLM-L6-v2` encodes text chunks into 384-dimensional dense vectors stored in Milvus Lite `document_chunks`.

### 💬 Ask MemoryWeaver & Unified RAG
- **Unified Retrieval Orchestrator**: Merges dense semantic vectors (from Milvus Lite) with structured MongoDB memories, person tags, and place coordinates.
- **Deterministic Priority Ranking**: `entity_match` > `semantic_vector` > `temporal_filter` > `text_keyword`.
- **Verifiable Citations**: Returns exact source cards with page numbers or memory dates; zero citation fabrication.
- **Swappable LLM Provider**: Run entirely offline with **Local Ollama** (`llama3`, `mistral`) or connect **OpenAI** (`gpt-4o`).
- **Voice Dictation**: Microphone recording with speech-to-text transcription via `/api/voice/transcribe`.

### ⚡ Quick Navigation
- **Command Palette (`Ctrl + K`)**: Instant modal search across Memories, Places, People, and Tags.
- **MemSpace Merging**: Built-in utility to merge two MemSpaces and reassign memories seamlessly.

---

## 🏗️ System Architecture

```text
                                  ┌────────────────────────────────┐
                                  │      React 19 Frontend         │
                                  │   (Vite, Pages, Contexts)      │
                                  └──────────────┬─────────────────┘
                                                 │ HTTPS / REST (JWT)
                                                 ▼
┌──────────────────────────────────────────────────────────────────────────────────┐
│                             Express Backend (Port 5000)                          │
│                                                                                  │
│  [ Auth / Users ]   [ Memories / Media ]   [ People / Faces ]   [ MemSpaces ]   │
│  [ Documents ]      [ Friends / Social ]   [ System / Voice ]   [ Search ]       │
│                                                                                  │
│  ┌────────────────────────────────────────────────────────────────────────────┐  │
│  │                   Unified Retrieval Orchestration Layer                    │  │
│  │  - DocumentRetrievalProvider  (Milvus Lite vectors via AI service)        │  │
│  │  - MemoryStructuredProvider   (MongoDB temporal & tag filters)             │  │
│  │  - EntityRetrievalProvider    (Person entities & memory graph)             │  │
│  │  - PlaceRetrievalProvider     (Place entities & geo matches)               │  │
│  └─────────────────────────────────────┬──────────────────────────────────────┘  │
│                                        │                                         │
│  ┌─────────────────────────────────────┴──────────────────────────────────────┐  │
│  │          Swappable LLM Provider (OpenAI Chat API & Local Ollama)           │  │
│  └────────────────────────────────────────────────────────────────────────────┘  │
└───────────────┬───────────────────────────────┬────────────────────────┬─────────┘
                │                               │                        │
       Mongoose │ Models                        │ Service Auth           │ Cloudinary SDK
                ▼                               ▼                        ▼
     ┌──────────────────────┐        ┌──────────────────────┐  ┌───────────────────┐
     │   MongoDB Database   │        │   Flask AI Service   │  │   Cloudinary      │
     │                      │        │     (Port 6001)      │  │   Asset Storage   │
     │  - Users             │        └──────────┬───────────┘  │  - Photos         │
     │  - Memories          │                   │ Milvus SDK   │  - Videos         │
     │  - Documents         │                   ▼              │  - Raw Documents  │
     │  - People & Places   │        ┌──────────────────────┐  └───────────────────┘
     │  - FaceClusters      │        │  Milvus Lite Vector  │
     │  - Friendships       │        │  Store (384d Dense)  │
     │  - Notifications     │        └──────────────────────┘
     │  - ImageMetadata     │                   ▲
     └──────────────────────┘                   │ Embeddings / Status
                ▲                               │
                │ Celery Ingestion Results      │
     ┌──────────┴───────────────────────────────┴───────────┐
     │            Celery AI Workers + Redis Queue           │
     │                                                      │
     │  - Document Pipeline: PyMuPDF + PaddleOCR + MiniLM   │
     │  - Video Pipeline: Frame extraction + Vision models  │
     │  - Image Pipeline: Florence-2 + YOLO11n + InsightFace│
     │  - Clustering: DBSCAN face & event clustering        │
     └──────────────────────────────────────────────────────┘
```

---

## 📂 Project Structure

```text
MemoryWeaver/
├── AI/                          # Python AI Engine & Task Services
│   ├── extractors/              # Vision & audio feature extractors
│   ├── models/                  # Checkpoints (yolo11n, aesthetic linear, etc.)
│   ├── pipelines/               # Video & multimodal processing pipelines
│   ├── retrieval/               # Milvus Lite vector search providers
│   ├── standalone/              # DBSCAN face clustering, event clustering, KG ingest
│   ├── tasks/                   # Celery background workers (documents, albums, video)
│   ├── celery_app.py            # Celery application configuration
│   ├── requirements.txt         # Python AI dependencies
│   └── trigger_service.py       # Flask microservice (Port 6001)
├── docs/                        # 📚 Canonical v2.0 Architecture, Specifications, and Runbooks
│   ├── README.md                # Master Truth Hierarchy & Documentation Index
│   ├── Architecture.md          # Multi-Process Boundaries & Asynchronous Pipelines
│   ├── System_Design.md         # Target-Aware GraphRAG & AI Synthesis Design
│   ├── Data_Model.md            # Mongoose Schemas & Milvus Vector Data Model
│   ├── API_Reference.md         # REST Endpoints & Internal Microservice Contracts
│   ├── Development.md           # Engineering Invariants & Design Token System
│   ├── Deployment.md            # Multi-Process Startup Runbook & Healthchecks
│   ├── Testing.md               # Operational Test Matrix & Commands
│   ├── Testing_Report.md        # 11/11 Verification Test Audit & Ground-Truth Benchmarks
│   ├── Troubleshooting.md       # Known Issues, Recovery Workflows & Fallbacks
│   ├── MemoryWeaver_SRS_Final_v2.0.docx # Canonical Software Requirements Specification (v2.0)
│   ├── MemoryWeaver_SRS_Final_v2.0.pdf  # Compiled v2.0 SRS Document
│   ├── MemoryWeaver_Final_Presentation_v2.0.pptx # 19-Slide Defense Presentation
│   └── diagrams/                # 14 Clean System SVG Diagrams & Mermaid Sources
├── server/                      # Node.js / Express Backend (Port 5000)
│   ├── middleware/              # JWT auth, service protection, file uploads
│   ├── models/                  # Mongoose data models
│   ├── routes/                  # Express routes (auth, memories, ask, friends, etc.)
│   ├── services/                # Unified retrieval orchestrator & LLM providers
│   ├── utils/                   # EXIF, face cluster helpers, Cloudinary utilities
│   └── server.js                # Express entry point
├── src/                         # React 19 Frontend (Vite)
│   ├── components/              # Shared UI, layout, modals, memory, AI components
│   ├── context/                 # AuthContext, MemSpaceContext, ToastContext
│   ├── pages/                   # Application pages (Dashboard, Memories, Ask, People...)
│   ├── services/                # Frontend API client layer (api.js)
│   ├── styles/                  # CSS modules with design tokens and themes
│   ├── utils/                   # Shared utility functions (media, documents, avatar, etc.)
│   └── main.jsx                 # React root entry point
├── public/                      # Static assets and public files
├── package.json                 # Frontend dependencies & scripts
├── vite.config.js               # Vite configuration
└── eslint.config.js             # ESLint configuration
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js**: `20.19+` or `22.12+`
- **Python**: `3.11.x`
- **MongoDB**: Community Server running locally on port `27017` or via MongoDB Atlas
- **Redis**: In-memory data store and task queue broker running locally on port `6379` (RabbitMQ is not used)
- **Ollama** *(Optional for local AI)*: Downloaded and running locally on port `11434`

---

### Step 1: Clone the Repository
```bash
git clone https://github.com/saisaurisho/MemoryWeaver.git
cd MemoryWeaver
```

---

### Step 2: Configure Environment Variables

Create `.env` in the `server/` directory (or use `.env.example` as a template):

```bash
# Server & Port
PORT=5000
NODE_ENV=development

# MongoDB
MONGODB_URI=mongodb://localhost:27017/memoryweaver

# Authentication
JWT_SECRET=your_super_secret_jwt_key_here

# Service Secret (Shared between Express and Flask AI service)
SERVICE_API_KEY=your_shared_internal_service_key

# Cloudinary (Media Storage)
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

# AI Flask Trigger URL
PYTHON_TRIGGER_URL=http://127.0.0.1:6001

# LLM Provider: 'local' (Ollama) or 'openai'
LLM_PROVIDER=local
LOCAL_LLM_BASE_URL=http://localhost:11434
LOCAL_LLM_MODEL=llama3:latest

# If using OpenAI:
# LLM_PROVIDER=openai
# OPENAI_API_KEY=sk-...
# OPENAI_CHAT_MODEL=gpt-4o
```

Create `.env` in the `AI/` directory:

```bash
API_BASE_URL=http://localhost:5000/api
SERVICE_API_KEY=your_shared_internal_service_key
CELERY_BROKER_URL=redis://localhost:6379/0
MONGODB_URI=mongodb://localhost:27017/memoryweaver
MILVUS_DB_PATH=vector_store/milvus_demo.db
```

---

### Step 3: Setup & Run Services

Open four terminal windows to run the full stack:

#### Terminal 1: React Frontend
```bash
npm install
npm run dev
# Running on http://localhost:5173
```

#### Terminal 2: Express Backend
```bash
cd server
npm install
npm run dev
# Running on http://localhost:5000
```

#### Terminal 3: Flask AI Service (Port 6001)
```bash
# Setup Python virtual environment if not already configured
python -m venv AI/.venv
AI/.venv/Scripts/pip install -r AI/requirements.txt

# Start Flask AI service
AI\.venv\Scripts\python.exe -m AI.services.trigger_service
# Running on http://127.0.0.1:6001
```

#### Terminal 4: Celery Background Worker
```bash
cd AI
.venv\Scripts\celery.exe -A celery_app worker --loglevel=info --pool=solo
```

---

## 🦙 Running with Local Ollama

MemoryWeaver supports 100% private, offline LLM inference:

1. Download and install [Ollama](https://ollama.com).
2. Pull your preferred model:
   ```bash
   ollama pull llama3:latest
   # or
   ollama pull gpt-oss:20b
   ```
3. Set `LLM_PROVIDER=local` and `LOCAL_LLM_MODEL=llama3:latest` in `server/.env`.
4. Verify runtime status in your browser or via API:
   ```bash
   GET http://localhost:5000/api/system/llm
   # Response: {"provider": "local", "model": "llama3:latest"}
   ```

---

## 🧪 Model Verification Script

MemoryWeaver includes a zero-download model inspection script to audit your local checkpoints and caches without incurring network downloads:

```bash
AI\.venv\Scripts\python.exe AI\scripts\download.py --check
```

This verifies:
- OpenCLIP ViT-B/32 checkpoints
- LAION aesthetic linear predictor
- Microsoft Florence-2 base model in `AI/florence2-base/`
- Ultralytics YOLO11 nano in `AI/models/yolo11n.pt`
- InsightFace Buffalo_L recognition vectors
- DeepFace facial emotion weights
- PaddleOCR English recognition and detection weights
- sentence-transformers `all-MiniLM-L6-v2` (384d)
- Local Ollama daemon and installed models

---

## 📚 Documentation & Specifications

The definitive v2.0 system documentation, architecture diagrams, and requirements specifications are maintained in the [`docs/`](docs/) directory:

| Document | Description |
|---|---|
| [**docs/README.md**](docs/README.md) | **Master Documentation Hub**: Source-of-truth hierarchy, capability matrices, and verification status. |
| [**docs/Architecture.md**](docs/Architecture.md) | **System Architecture**: Detailed component boundaries, multi-tenant MemSpace isolation, and async queue flows. |
| [**docs/System_Design.md**](docs/System_Design.md) | **System Design**: Target-Aware GraphRAG scoring formulas, candidate fusion, agentic video synthesis, and friend security. |
| [**docs/Data_Model.md**](docs/Data_Model.md) | **Data Model**: Mongoose models, logical entity hierarchy, and Milvus Lite vector collection schemas. |
| [**docs/API_Reference.md**](docs/API_Reference.md) | **API Reference**: REST API endpoints, JWT authentication standards, and internal microservice contracts. |
| [**docs/Development.md**](docs/Development.md) | **Development & Design**: Engineering invariants, design tokens, warm editorial aesthetics, and UI/UX contracts. |
| [**docs/Deployment.md**](docs/Deployment.md) | **Deployment Runbook**: Port assignments, background processes, `.env` configurations, and operational setup. |
| [**docs/Testing.md**](docs/Testing.md) | **Testing Guide**: Test suite matrix, unit and integration commands, and ablation benchmark instructions. |
| [**docs/Testing_Report.md**](docs/Testing_Report.md) | **Verification Audit & Benchmarks**: 11/11 automated test suite logs, scoring ablation metrics, and live service health. |
| [**docs/Troubleshooting.md**](docs/Troubleshooting.md) | **Troubleshooting Runbook**: Recovery steps for Neo4j AuraDB pause, Milvus Lite locks, Redis, and Cloudinary. |
| [**docs/diagrams/**](docs/diagrams/) | **14 Architecture Diagrams**: High-resolution SVG diagrams and Mermaid specs covering ingestion, GraphRAG, security, and flows. |
| [**docs/MemoryWeaver_SRS_Final_v2.0.docx**](docs/MemoryWeaver_SRS_Final_v2.0.docx) | **Canonical v2.0 SRS (DOCX)**: Updated requirements specification synchronized with the current verified codebase. |
| [**docs/MemoryWeaver_SRS_Final_v2.0.pdf**](docs/MemoryWeaver_SRS_Final_v2.0.pdf) | **Canonical v2.0 SRS (PDF)**: Compiled PDF edition formatted with exact section numbering. |
| [**docs/MemoryWeaver_Final_Presentation_v2.0.pptx**](docs/MemoryWeaver_Final_Presentation_v2.0.pptx) | **Defense Presentation Deck**: 19-slide comprehensive presentation covering problem, architecture, AI pipelines, and results. |

---

## 🤝 Contributing

Contributions are welcome! Please follow these steps:
1. Fork the repository.
2. Create a feature branch (`git checkout -b feature/amazing-feature`).
3. Ensure your changes follow the [Development Guide](docs/Development.md).
4. Verify builds and lints pass:
   ```bash
   npm run lint
   npm run build
   ```
5. Commit your changes (`git commit -m 'feat: add amazing feature'`).
6. Push to your branch (`git push origin feature/amazing-feature`).
7. Open a Pull Request.

---

## � Code Quality & Maintenance

### Anti-Pattern Prevention
MemoryWeaver maintains strict code quality standards to prevent technical debt:

- **No Duplicate Utilities**: Shared functions (date formatting, media detection, etc.) are centralized in `src/utils/`
- **Single Source of Truth**: Constants like file extension lists are defined once and imported where needed
- **Client/Server Parity**: Similar functionality across frontend and backend is explicitly managed
- **Design System Adherence**: All UI components follow the established design tokens in `src/styles/design-tokens.css`

### Regular Maintenance
The codebase undergoes periodic redundancy analysis to identify:
- Duplicate constant definitions
- Repeated utility functions
- Similar component patterns that could be abstracted
- Unused imports and dead code
- Redundant configuration files

### Recent Improvements
- Consolidated document extension constants across utility files
- Standardized date formatting functions to use shared utilities
- Identified client/server media utility duplication for future consolidation
- Optimized CSS import structure in global styles

For detailed development guidelines, see [docs/Development.md](docs/Development.md).

---

## �📄 License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
