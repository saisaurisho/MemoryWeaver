# =====================================================
# MEMORYWEAVER BACKEND ROADMAP
# =====================================================

## Completed Backend Tasks
- [x] Memory API: Full CRUD endpoints (`GET`, `POST`, `PUT`, `DELETE` `/api/memories`) connected to MongoDB.
- [x] MemSpace API: CRUD endpoints (`GET`, `POST`, `PUT`, `DELETE` `/api/memspaces`) to segment workspace.
- [x] Memory Import Backend: Upload, validation, metadata extraction, and storage pipeline backend (`/api/imports/upload`).
- [x] Search API: Unified backend search endpoint (`/api/search`) across memories, people, places, events, and albums.
- [x] Authentication: Secure authentication utilizing JWT, custom middlewares, and protected routes.
- [x] Notification API: Persistent notification storage endpoints (`/api/notifications`) supporting read status and deletions.
- [x] Two-Factor Authentication (2FA) Security: Backend endpoints for 2FA setup (`/api/auth/2fa/setup`), secret storage, and code verification (`/api/auth/2fa/verify`).
- [x] Collaborative Spaces DB Schemas: Added database schemas for space contributors status, role configurations, and access requests notifications.

## Planned / Pending Backend Tasks
- [ ] Google Photos OAuth Service: Implement backend token exchanges, API calls, and photo collection syncing.
- [ ] Google Takeout ZIP Extractor: Add backend zip decompression, JSON metadata parsing, and media auto-ingestion.
- [ ] Google Calendar Sync Worker: Connect and pull events to dynamically auto-detect and populate memory event boundaries.
- [ ] Advanced Vector Search / Graph-RAG: Implement embeddings indexing, similarity searches, and relationship mapping.
- [ ] Automation Hooks: Server-side event detection, face clustering engines, and duplicate image detection.