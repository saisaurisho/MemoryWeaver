# =====================================================
# MEMORYWEAVER FUTURE ROADMAP
# =====================================================

## Integrations & Storage
- Google Calendar API: Synchronize events into memory timelines `[PLANNED / FUTURE]`
- Google Maps / Leaflet: Visualize memories on an interactive map `[PLANNED / FUTURE]`
- Google Photos integration: Full OAuth picker integration `[PLANNED / FUTURE]`
- Google Takeout ZIP / Snapchat ZIP imports: Parse media and metadata JSON `[PLANNED / FUTURE]`
- OPFS / IndexedDB: Store large browser media using Origin Private File System instead of LocalStorage `[PLANNED / FUTURE]`
- Two-Factor Authentication: Add 2FA using TOTP, Authenticator Apps, Email OTP, or SMS `[PLANNED / FUTURE]`

## AI Retrieval & RAG
- Document Text Embeddings (`all-MiniLM-L6-v2` 384d): `[IMPLEMENTED + CONNECTED]`
- Document Vector Search (Milvus Lite `document_chunks`): `[IMPLEMENTED + CONNECTED]`
- Document-Grounded Natural Language Ask (`POST /api/ask`): `[IMPLEMENTED + CONNECTED]`
- General Memory Vector Search (photo/video embeddings in vector store): `[PLANNED / FUTURE]`
- Graph-RAG (Graph-guided cross-entity retrieval): `[PLANNED / FUTURE]`
- Memory Relationships & Semantic Linking: `[PLANNED / FUTURE]`
- AI Timeline Reconstruction: `[PLANNED / FUTURE]`

## Collaboration
- Invite Contributors: `[PLANNED / FUTURE]`
- Shared Albums: `[PLANNED / FUTURE]`
- Shared Events: `[PLANNED / FUTURE]`
- Shared Memories: `[PLANNED / FUTURE]`

## Smart Features & AI Pipeline
- Automatic Best-Image Selection & Deduplication: `[IMPLEMENTED + CONNECTED]` (OpenCLIP cosine clustering)
- Multimodal Image Extraction (captions, objects, faces, emotions, OCR, aesthetics): `[IMPLEMENTED + CONNECTED]`
- Video Frame Extraction & In-Worker Analysis: `[IMPLEMENTED + CONNECTED]`
- Face Clustering Across Memories: `[IMPLEMENTED BUT STANDALONE]` (`AI/standalone/face_clustering.py`)
- Spatio-Temporal Event Clustering: `[IMPLEMENTED BUT STANDALONE]` (`AI/standalone/memory_event_clustering.py`)
- Knowledge Graph Ingestion: `[IMPLEMENTED BUT STANDALONE]` (`AI/standalone/kg_ingest.py`)
- Automatic Event Detection: `[PLANNED / FUTURE]`
- Anniversary Reminders & Memory Highlights: `[PLANNED / FUTURE]`
- AI Story / Video Generation: `[IN PROGRESS]`

## Cross-MemSpace Features
- Search Across All MemSpaces: `[PLANNED / FUTURE]`
- Move Memories Between MemSpaces: `[PLANNED / FUTURE]`
- Merge MemSpaces: `[PLANNED / FUTURE]`
- Shared MemSpaces: `[PLANNED / FUTURE]`
