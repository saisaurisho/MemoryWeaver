# MemoryWeaver Project Context & Current State

MemoryWeaver is an emotional, nostalgic, and beautiful personal memory operating system designed to help users collect, organize, connect, and rediscover their memories.

---

## 1. Project Overview & Vision
MemoryWeaver serves as a nostalgic digital vault, organized around segmentable **MemSpaces** (e.g. *Personal*, *Family*, *Friends*, *Work*). It focuses on presenting visual timelines, connections between people and places, and dynamic AI-driven natural language memory queries.

---

## 2. Technical Architecture
The project is built as a decoupled Full-Stack JS application:

### Frontend
- **Framework**: React (Vite)
- **State Management**: React Context (`MemSpaceContext`) for managing MemSpaces and active workspace states.
- **Routing**: `react-router-dom` (v6) with `<ProtectedRoute>` mapping, ensuring no unauthenticated user can visit internal paths (e.g. `/dashboard`, `/memories`, etc.).
- **Styling**: Vanilla CSS (`global.css`) powered by CSS Variables (`--bg-primary`, `--accent-primary`, etc.) for theme toggling.
- **Theme System**: Implements 5 Built-in presets (Memory Default, Professional, Sci-Fi, Pure Dark, Elegant Light) and a Custom Theme Builder with color inputs. Persisted to `localStorage` and managed by `src/utils/theme.js`.

### Backend
- **Framework**: Node.js & Express
- **Database**: MongoDB & Mongoose
- **Fallback Engine**: In-memory database array fallback (`server/models/fallbackDb.js`) allowing the server to boot and work even when MongoDB is disconnected or unavailable.
- **Authentication**: JWT-based secure auth (stored/authenticated via Bearer headers) with protected route middleware.

---

## 3. Directory Structure
```
MemoryWeaver/
├── CHANGELOG.md                # Detailed history of versions (currently v0.7.0)
├── RoadMap_UI.md               # UI implementation logs
├── RoadMap_Backend.md          # Backend API implementation logs
├── RoadMap_Future.md           # Upcoming feature ideas and optimizations
├── TODO.md                     # Direct checklist of features
├── PROJECT_RULES.md            # Styling, UI, and design constraints
├── package.json                # Frontend dependencies
├── src/                        # React Frontend Source
│   ├── main.jsx                # Startup and theme bootloader
│   ├── App.jsx                 # Routing configuration
│   ├── context/                # Context Providers (MemSpaceContext)
│   ├── data/                   # Frontend mock data models
│   ├── utils/                  # UI utility scripts (theme.js)
│   ├── pages/                  # React views (Dashboard, Timeline, AskMemories, Settings)
│   └── components/             # Reusable UI elements (layouts, cards, modals)
└── server/                     # Express Backend Source
    ├── server.js               # Express entrypoint
    ├── middleware/             # Request filters (auth validation)
    ├── models/                 # Mongoose models & fallbacks (User, Memory, MemSpace, Notification)
    └── routes/                 # Endpoint routers (auth, memories, memspaces, search, notifications, imports)
```

---

## 4. Current Progress & Completed Features

### UI Features (v0.7.0 Complete)
- **Memory Details view**: Image carousel, metadata, day-by-day visual timeline, and related memories.
- **Timeline navigation**: Grouping by year, month, and event nodes.
- **Search**: Modal interface and Ask AI query bar.
- **AI Suggestions**: Contextual recommendation chips updating dynamically based on current MemSpace data, people, and locations.
- **Theme System**: Support for Memory (Cozy Purple), Professional (Slate Blue), Sci-Fi (Monospace Neon), Pure Dark (OLED Black), Elegant Light, and Custom Theme Builder color pickers.
- **Command Palette**: Universal keyboard navigator (`Ctrl + K`).
- **Notifications**: System-wide notifications and toast actions.
- **Add Memory Input redesign**: Interactive dynamic table to add friends names and contributor emails row-by-row, replacing traditional comma-separated fields for easier form navigation.
- **Clean Sidebar Layout**: Removed redundant profile credentials badge, transformed the MemSpace switcher dropdown into custom buttons that blend naturally with sidebar navigation, and enabled vertical scroll support (`overflow-y: auto`) to prevent overflow issues on small viewport heights.
- **2x2 Metric Grid Layout**: Re-arranged the Dashboard home layout to display the four primary overview cards (Collections, Sources, Friends, Places) in a 2x2 grid on the left and the Connected Sources list on the right, removing the obsolete anniversary and sentiment highlight sections.
- **Ask Memories AI Story Generator**: Relocated the interactive AI Story Generator widget from the Dashboard to the "Ask Memories" page.

### Backend Features (v0.7.0 Complete)
- **Memory API**: CRUD controllers (`GET`, `POST`, `PUT`, `DELETE` `/api/memories`) synced with Mongoose or local fallbacks.
- **MemSpace API**: Space management (`/api/memspaces`) protecting default slots.
- **Search API**: Unified regex-matching endpoint (`/api/search`).
- **Notification API**: Endpoint to mark-as-read and delete notifications.
- **Import API**: `/api/imports/upload` mock pipeline extracting metadata from archives and converting uploads into memories.
- **Authentication**: Core JWT flow with register, login, profile retrieval, and simulated Google authentication.

---

## 5. Next Steps & Future Roadmap
As outlined in `RoadMap_Future.md`:
1. **Google Takeout ZIP parser**: Parse media files and JSON metadata from takeout archives directly on import.
2. **IndexedDB / OPFS Storage**: Shift from `localStorage` to IndexedDB or Origin Private File System for storing large media assets in-browser.
3. **Collaborative Sharing**: Add invite links and shared workspace syncing.

## Frontend Design Authority

The frontend follows the design system defined in `DESIGN_RULES.md`.

The approved UI screenshots inside `reference images/` are the visual source of truth.

All frontend work should reference those images before implementation.