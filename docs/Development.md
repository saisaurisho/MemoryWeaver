# MemoryWeaver Development & Design Guide

**Status**: Authoritative Engineering Guidelines, Architecture Invariants & Design System
**Version**: 2.0 (Synchronized with Implemented Codebase)
**Target Platform**: React 19, Vite, Express, Python 3.11+, MongoDB Atlas, Redis, Milvus Lite

---

## 1. Core Engineering Principles

These guidelines govern development and refactoring across the MemoryWeaver codebase. The primary objective is to maintain software quality, prevent code divergence, and avoid duplicate implementations.

### 1.1 Inspect Before Changing
Before modifying any feature:
1. Locate the active component in `src/components/` or `src/pages/`.
2. Locate its corresponding stylesheet in `src/styles/`.
3. Check state management in `src/context/` (`AuthContext`, `MemSpaceContext`, `ToastContext`).
4. Check API contracts in `src/services/api.js`.
5. Check backend routes in `server/routes/` and Mongoose models in `server/models/`.
6. Verify what already works and limit changes strictly to the necessary scope.
7. **Never rebuild a working subsystem** when a presentation or contract update is all that is required.

### 1.2 Established Subsystems to Preserve
The following subsystems are thoroughly tested and must remain intact:
- One-step Create Memory modal with cover picker (`AddMemoryModal.jsx`)
- Global `Ctrl + K` search modal (`SearchModal.jsx`)
- Fullscreen media lightbox and video playback (`Lightbox.jsx`)
- MemSpace isolation, switching, and role-based permissions (`MemSpaceContext.jsx`, `memspaces.js`)
- Authenticated Cloudinary delivery and signed byte-range video streaming (`cloudinarySecurity.js`, `videoStream.js`)
- Celery multi-queue task execution over Redis (`celery_app.py`, `celeryClient.js`)
- Target-aware GraphRAG retrieval and relevance scoring (`targetResolver.js`, `relevanceScorer.js`)
- Error sanitization and 401 session expiry handling (`errorHandler.js`, `api.js`)

---

## 2. Design System & Visual Aesthetics

MemoryWeaver employs a **warm editorial memory aesthetic**:
> **Warm ivory background + translucent white surfaces + lavender/purple interaction states + deep indigo typography + soft ambient depth.**

### 2.1 Design Tokens (`src/styles/design-tokens.css`)

| Token | CSS Value | Usage |
|:---|:---|:---|
| `--page-background` | `#F7F2EA` | Warm ivory base background |
| `--surface` | `rgba(255, 255, 255, 0.82)` | Glassmorphic card surfaces |
| `--surface-solid` | `#FFFFFF` | Inputs, dialogs, and elevated modals |
| `--surface-raised` | `rgba(255, 255, 255, 0.92)` | Popovers and dropdown menus |
| `--accent-primary` | `#7C3AED` | Primary brand purple for buttons and key CTAs |
| `--accent-secondary` | `#8B5CF6` | Hover states and interactive highlights |
| `--accent-soft` | `#F3E8FF` | Lavender active pills and selection tags |
| `--accent-border` | `#DDD0FF` | Light purple subtle borders |
| `--ink-primary` | `#27244F` | Deep indigo for headings and titles |
| `--ink-secondary` | `#626487` | Muted slate for body text and metadata |
| `--ink-tertiary` | `#9395B2` | Placeholders, captions, and subtle timestamps |
| `--border-soft` | `#E8E1F2` | Standard card and separator borders |
| `--danger` | `#EF4444` | Destructive actions, delete buttons |
| `--success` | `#10B981` | Positive statuses, upload completions |

### 2.2 Typography Hierarchy
- **Primary Font**: Modern sans-serif stack (`Outfit`, `Inter`, system sans-serif).
- **Page Titles**: Deep indigo (`--ink-primary`), `font-weight: 700`, `letter-spacing: -0.02em`.
- **Card Titles**: `font-weight: 600`, line-height: 1.3.
- **Body & Subtitles**: Slate (`--ink-secondary`), `font-size: 0.9375rem`, `line-height: 1.5`.
- **Metadata Badges**: `font-size: 0.75rem`, `font-weight: 500`, uppercase tracking.

### 2.3 Aesthetics to Avoid
- Cyberpunk neons or harsh saturated primaries.
- Pure black (`#000000`) surfaces.
- Generic unstyled bootstrap/tailwind tables.
- Loud, distracting keyframe loops.
- Broken image icons or generic grey stock placeholders.

---

## 3. UI/UX Interaction Standards

### 3.1 The "No Fake Data" Rule
MemoryWeaver strictly enforces honest data presentation:
- **Empty States**: If a space has 0 memories, photos, or people, render an intentional branded empty state explaining how to get started. Never inject sample mock data into production views.
- **AI Citations**: Citations in Ask MemoryWeaver must reference real indexed documents or memories with genuine page numbers and timestamps.
- **Loading Indicators**: Transitions must show polished spinner/skeleton feedback that clears immediately upon network resolution.

### 3.2 Responsive Behavior & Breakpoints
- **Mobile First**: All layouts adapt cleanly across viewports:
  - Phone: `375px` to `480px`
  - Tablet: `768px` to `1024px`
  - Desktop: `1280px` to `1920px`
- **Zero Horizontal Overflow**: `overflow-x: hidden` enforced on page containers.
- **Modals**: Full width on mobile (`max-width: 100vw; margin: 0`), centered with `max-width: 600px` on desktop.

---

## 4. Local Development Workflow

### 4.1 Prerequisites
- Node.js `20.x` or `22.x`
- Python `3.11` (or `3.13` with pre-compiled wheels)
- Redis server on `localhost:6379`
- MongoDB Atlas cluster URI configured in `server/.env`

### 4.2 Starting Development Servers
Use the root batch script or separate terminals:
```bash
# Terminal 1: Frontend (Vite)
npm run dev

# Terminal 2: Backend (Express API)
cd server && npm run dev

# Terminal 3: Redis Server
redis-server

# Terminal 4: Celery ML Workers
cd AI && .venv/Scripts/celery.exe -A celery_app worker --pool=solo -l info -Q metadata_extraction_queue,video_journal_queue

# Terminal 5: Flask AI Gateway
cd AI && .venv/Scripts/python.exe trigger_service.py
```

Or run all services concurrently using:
```bash
start-memoryweaver.bat
```

To stop all background services cleanly:
```powershell
powershell -ExecutionPolicy Bypass -File stop-memoryweaver.ps1
```

### 4.3 Code Verification
Before submitting changes:
```bash
# Frontend build verification
npm run build

# Backend test suite
npm --prefix server test

# End-to-end full system check
npm run verify:all
```
