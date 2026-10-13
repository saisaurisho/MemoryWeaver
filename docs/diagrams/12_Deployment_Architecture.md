# 12 · Deployment Architecture

**Status**: IMPLEMENTED & VERIFIED
**Diagram Reference**: [12_Deployment_Architecture.svg](./12_Deployment_Architecture.svg)
**Description**: Verified deployment topology specifying actual runtime ports, process boundaries, and cloud services

---

## 1. Visual Architecture Diagram

![12 · Deployment Architecture](./12_Deployment_Architecture.svg)

---

## 2. Mermaid Diagram Specification

```mermaid
flowchart TB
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

```

---

## 3. Architectural Explanation & Implementation Grounding

### Runtime Port Allocations & Startup
- **Port 5173**: React 19 frontend served by Vite.
- **Port 5000**: Node.js Express API handling all client REST operations and signed media streaming.
- **Port 6001**: Python Flask microservice providing an internal authenticated gateway to Celery.
- **Port 6379**: Local Redis server serving as the task queue message broker.
- **Start Scripts**: `start-memoryweaver.bat` coordinates multi-process startup across Express, Vite, Flask, and Celery.
