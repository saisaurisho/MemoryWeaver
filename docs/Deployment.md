# MemoryWeaver Deployment & Operations Guide

**Status**: Authoritative Deployment & Operational Runbook
**Version**: 2.0 (Synchronized with Implemented Codebase)
**Primary Diagram**: [12_Deployment_Architecture.svg](./diagrams/12_Deployment_Architecture.svg) · [Mermaid Source](./diagrams/12_Deployment_Architecture.md)

---

## 1. System Requirements & Runtime Topology

MemoryWeaver is designed for deployment on modern workstation and server environments. The reference production and staging environment is Windows 11 / Linux with Node.js 20+, Python 3.11/3.13, and Redis.

### 1.1 Process Boundaries & Port Allocations

| Service Component | Runtime Environment | Default Port | Protocol / Transport | Purpose |
|:---|:---|:---:|:---|:---|
| **React Frontend** | Node.js / Vite | **5173** | HTTP / Browser | Single-Page Application (SPA) |
| **Express Backend** | Node.js / Express | **5000** | HTTP / REST | API, Auth, Media Streaming |
| **Flask Trigger** | Python / Flask | **6001** | HTTP / REST | AI Microservice Gateway |
| **Redis Broker** | Native / Redis Server | **6379** | Redis TCP | Celery Task Message Broker |
| **Celery Workers** | Python 3.11+ / venv | — | Background Workers | Async AI & Video Rendering |
| **MongoDB Atlas** | Cloud Managed | 27017 | Mongoose / TLS | Primary Document Database |
| **Neo4j AuraDB** | Cloud Managed | 7687 | Bolt / TLS | Knowledge Graph / GraphRAG |
| **Milvus Lite** | Python embedded | — | SQLite (`memory.db`) | Local Dense Vector Store |
| **Local Ollama** (Optional)| Native Service | 11434 | HTTP / REST | Offline Local LLM Inference |

> [!CAUTION]
> **No RabbitMQ**: Do **NOT** install or start RabbitMQ. MemoryWeaver's Celery tasks are routed exclusively through Redis (`redis://localhost:6379/0`).

---

## 2. Environment Configuration

The system uses three coordinated environment files across the project tiers:

### 2.1 Root `.env` (Frontend & Shared Config)
```bash
VITE_API_URL=http://localhost:5000/api
VITE_GOOGLE_CLIENT_ID=your_google_oauth_client_id
```

### 2.2 Server `.env` (`server/.env`)
```bash
PORT=5000
NODE_ENV=production
MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.mongodb.net/memoryweaver?retryWrites=true&w=majority
JWT_SECRET=your_super_secret_jwt_key_here
SERVICE_API_KEY=your_shared_internal_service_key

# Cloudinary Configuration
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

# AI Service Bridge
PYTHON_TRIGGER_URL=http://127.0.0.1:6001
GRAPH_RAG_URL=http://127.0.0.1:6001

# LLM Providers
OPENAI_API_KEY=your_openai_api_key
OLLAMA_BASE_URL=http://127.0.0.1:11434
```

### 2.3 AI Service `.env` (`AI/.env`)
```bash
PORT=6001
SERVICE_API_KEY=your_shared_internal_service_key
CELERY_BROKER_URL=redis://localhost:6379/0
CELERY_RESULT_BACKEND=redis://localhost:6379/0

# Database & Graph
MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.mongodb.net/memoryweaver?retryWrites=true&w=majority
NEO4J_URI=neo4j+s://<instance_id>.databases.neo4j.io
NEO4J_USERNAME=neo4j
NEO4J_PASSWORD=your_neo4j_password

# LLM & Embeddings
OPENAI_API_KEY=your_openai_api_key
OLLAMA_BASE_URL=http://127.0.0.1:11434
MILVUS_DB_PATH=c:\Users\saisa\Documents\Coding\Projects\MemoryWeaver\AI\memory.db
```

---

## 3. Production Build & Deployment Procedures

### 3.1 Frontend Build
Compile the client application into static assets:
```bash
npm run build
```
Output assets are placed into `dist/` ready to be served by Nginx, Caddy, or Express static middleware.

### 3.2 Service Startup Sequence
To ensure smooth dependency resolution across distributed services, launch components in this order:
1. **Redis Server**: `redis-server --daemonize yes` (or Windows service).
2. **AI Microservice**: `cd AI && .venv/Scripts/python.exe trigger_service.py`
3. **Celery Multi-Queue Worker**:
   ```bash
   cd AI && .venv/Scripts/celery.exe -A celery_app worker --pool=solo -l info -Q metadata_extraction_queue,video_journal_queue
   ```
4. **Backend API**: `cd server && npm start`
5. **Frontend Web Server**: Serve `dist/` bundle or start Vite preview.

---

## 4. Health Checks & Monitoring

The platform provides dedicated health check endpoints for uptime monitoring and readiness probes:

- **Express Backend API**: `GET http://localhost:5000/api/system/health`
- **Flask AI Service**: `GET http://localhost:6001/`
- **Full Automated Verification**:
  ```bash
  node scripts/verify_all.mjs
  ```
  Returns exit code `0` on full system health and saves `verification-results.json`.
