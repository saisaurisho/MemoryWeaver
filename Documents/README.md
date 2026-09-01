# MemoryWeaver

MemoryWeaver is a personal memory platform for collecting, organizing, connecting, and rediscovering moments across photos, videos, people, places, sources, and stories.

The product is designed around a simple idea:

**Memories should feel connected, not scattered.**

## Local Development Setup

Use Node.js `20.19+` (or `22.12+`) for the Vite frontend. Use Python `3.11.x` for the AI services.

1. Install frontend dependencies and start the frontend from the repository root:
   `npm install` then `npm run dev`
2. Install backend dependencies and start Express:
   `cd server`, `npm install`, then `npm run dev`
3. Create the AI environment and install dependencies:
   `cd AI`, `py -3.11 -m venv .venv`, `.venv\\Scripts\\Activate.ps1`, then `pip install -r requirements.txt`
4. Configure server `.env` with `MONGODB_URI`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `JWT_SECRET`, `SERVICE_API_KEY`, and `PYTHON_TRIGGER_URL`.
5. Configure AI `.env` with `API_BASE_URL`, `SERVICE_API_KEY`, and `CELERY_BROKER_URL`.
6. Start the AI trigger service with `python trigger_service.py` and a separate Celery worker with `celery -A celery_app worker --loglevel=info --pool=solo`.

The broker (RabbitMQ by default) and MongoDB must be running or remotely reachable. Never commit either `.env` file or real credentials.

---

## Current Product Experience

The authenticated experience centers around:

- Dashboard
- Memories
- Timeline
- People
- Places
- Sources
- MemSpaces
- Search / Command Palette
- AI-assisted memory exploration
- Profile and settings

The interface currently uses a warm ivory + purple/lavender visual language with soft glass surfaces and editorial typography.

---

## Core UX Principles

1. **Memory first**  
   User memories are always more important than decorative UI.

2. **One clear primary action**  
   Each major section should have one obvious CTA.

3. **No fake data**  
   Empty database states must be represented honestly.

4. **Fast feedback**  
   Important completed/failed actions should produce a small toast notification.

5. **Destructive actions are protected**  
   Delete operations require confirmation before execution.

6. **Keep simple flows simple**  
   Creating a memory/uploading media should not become an unnecessary multi-step wizard.

7. **Visual consistency**  
   Buttons, cards, inputs, modals, icons, empty states, and toasts share one design system.

8. **MemSpace isolation**  
   Data must belong to the active MemSpace and must not leak across spaces.

---

## Important Current UI Behaviors

### Create Memory

The creation/upload experience is intentionally kept to one clear flow.

It supports:
- memory details
- media upload/import
- real media previews
- cover selection/working cover
- creation

Do not reintroduce an unnecessary multi-step wizard.

### Dashboard

The dashboard prioritizes creation and discovery.

When the Stories/In Progress and Overview sections are side by side:

- Stories/In Progress is on the left.
- Overview/statistics is on the right.
- The story area gets more visual space.
- The main creation CTA remains prominent.

### Recent Memories

The Recent Memories section supports:
- populated state
- empty state

When there are no memories, show a proper memory-oriented empty state with a clear Add Memory CTA.

### Memory Covers

Memory cover tiles use real media whenever possible.

A cover should:
- clearly represent the memory
- preserve custom cover selection
- show media count/source information when useful
- avoid broken image placeholders
- maintain consistent proportions

### Search

Global search opens through:
- search-bar click
- `Ctrl + K`

The command/search surface supports searching across relevant memory entities and should remain visually consistent with MemoryWeaver.

### Toast Notifications

A global toast system provides feedback for important actions.

Examples:
- Memory created
- Memory updated
- Memory deleted
- Cover updated
- Upload failed
- Profile updated
- Friend request sent

Toasts appear near the bottom-right on desktop and do not block the page.

---

## Design System

The canonical visual rules are documented in:

**`DESIGN_RULES.md`**

That document should be treated as the source of truth for:
- colors
- typography
- cards
- buttons
- modals
- search
- memory covers
- empty states
- toasts
- animations
- responsive behavior
- accessibility

---

## Design Direction

### Visual keywords

- Warm
- Personal
- Calm
- Premium
- Editorial
- Soft
- Connected
- Memory-centric

### Avoid

- Cyberpunk
- Hacker UI
- Pure black
- Aggressive neon
- Excessive glow
- Generic AI dashboard aesthetics
- Fake user data
- Over-engineered flows

---

## Main UI Palette

| Role | Color |
|---|---|
| Primary Purple | `#7C3AED` |
| Secondary Purple | `#8B5CF6` |
| Soft Lavender | `#F3E8FF` |
| Deep Indigo | `#27244F` |
| Secondary Text | `#626487` |
| Warm Background | `#F7F2EA` |
| Surface | `rgba(255,255,255,0.82)` |
| Soft Border | `#E8E1F2` |
| Success | `#4D9B76` |
| Warning | `#C98A35` |
| Danger | `#D65C69` |

---

## UX State Requirements

Data-driven interfaces should account for:

- Loading
- Populated
- Empty
- Error
- Retry

Empty states should never be implemented as blank containers.

---

## Interaction Feedback

Use the reusable global toast system rather than page-specific alert implementations.

Toast types:
- Success
- Error
- Warning
- Info

Browser `alert()` should not be used for normal application feedback.

---

## Accessibility

The application should support:

- keyboard navigation
- visible focus states
- `Ctrl + K`
- `Escape` to close overlays
- accessible labels
- readable contrast
- responsive layouts
- reduced-motion preferences

---

## Development Rules

Before adding a new UI component:

1. Check whether an existing reusable component already solves the problem.
2. Follow `DESIGN_RULES.md`.
3. Keep data-driven content real.
4. Add loading/empty/error states where applicable.
5. Add success/error feedback for important mutations.
6. Verify desktop and mobile behavior.
7. Avoid unrelated redesigns.

---

## Product Principle

MemoryWeaver should always feel like a **personal memory space**, not a collection of disconnected CRUD screens.

The interface should help the user:

**collect → connect → rediscover → remember**
