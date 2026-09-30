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
├── Documents/                   # Authoritative Specifications & Architecture Docs
│   ├── API_REFERENCE.md         # Comprehensive REST endpoints contract
│   ├── ARCHITECTURE.md          # Deep dive system architecture & data flows
│   ├── DATA_MODEL.md            # Complete Mongoose schemas & Milvus Lite vector specs
│   ├── DESIGN_RULES.md          # Canonical visual & styling guidelines
│   ├── DEVELOPMENT_RULES.md     # Code guidelines, idempotency & lifecycle rules
│   ├── FEATURES.md              # Feature status matrix and functional capabilities
│   ├── README_UI_UX.md          # UI component hierarchy & UX patterns
│   └── RoadMap_Future.md        # Feature tracking and upcoming milestones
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
- **RabbitMQ / Redis**: Message broker running locally (e.g., RabbitMQ on port `5672`)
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
CELERY_BROKER_URL=amqp://guest:guest@localhost:5672//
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

## 📚 Documentation Directory

Explore the exhaustive engineering documentation in the [`Documents/`](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents) directory:

| Document | Description |
|---|---|
| [**API_REFERENCE.md**](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/API_REFERENCE.md) | Complete REST API reference, request/response bodies, status codes, and auth headers. |
| [**DATA_MODEL.md**](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/DATA_MODEL.md) | Authoritative Mongoose schemas, compound indexes, and Milvus Lite vector structures. |
| [**ARCHITECTURE.md**](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/ARCHITECTURE.md) | Deep dive into system boundaries, multi-modal pipelines, and lifecycle cascades. |
| [**FEATURES.md**](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/FEATURES.md) | Feature matrix, status registry, and user interaction capabilities. |
| [**DESIGN_RULES.md**](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/DESIGN_RULES.md) | The warm ivory + purple design system, tokens, surface rules, and typography. |
| [**DEVELOPMENT_RULES.md**](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/DEVELOPMENT_RULES.md) | Engineering standards, code reuse rules, idempotency, and safe modification practices. |
| [**README_UI_UX.md**](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/README_UI_UX.md) | UI/UX implementation guide for chat, cards, modals, and social components. |
| [**RoadMap_Future.md**](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/RoadMap_Future.md) | Progress tracking, active items, and upcoming milestones. |

---

## 🤝 Contributing

Contributions are welcome! Please follow these steps:
1. Fork the repository.
2. Create a feature branch (`git checkout -b feature/amazing-feature`).
3. Ensure your changes follow the [DEVELOPMENT_RULES.md](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/DEVELOPMENT_RULES.md) and [DESIGN_RULES.md](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/DESIGN_RULES.md).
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

For detailed development guidelines, see [DEVELOPMENT_RULES.md](file:///c:/Users/saisa/Documents/Coding/Projects/MemoryWeaver/Documents/DEVELOPMENT_RULES.md).

---

## �📄 License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
