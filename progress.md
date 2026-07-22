# MemoryWeaver Project Progress Report

Welcome to the progress report for **MemoryWeaver** — a personal digital memory indexer and retrieval platform. This document outlines the features, architectures, and integration points successfully implemented in the workspace.

---

## 📁 1. Core Architecture & System Foundation
We have successfully established a full-stack JavaScript environment separating a fast React frontend from a robust Express API server.

### Frontend
- **Framework**: React 19.x & Vite 8.x for extremely fast hot module reloading and build times.
- **Routing**: Single Page Application (SPA) routing managed via `react-router-dom` v7.
- **Styling**: Consolidated global style engine (`src/styles/global.css`) containing custom color themes, responsive layouts, glassmorphism elements, and variables for dark/light preferences.

### Backend
- **Framework**: Express.js server (`server/server.js`) running on Node.js.
- **Cross-Origin Resource Sharing**: Configured via `cors` middleware to allow requests from local React development instances (`localhost:5173`/`localhost:5174`).
- **Database Engine**: Mongoose/MongoDB connection setup (`mongodb://127.0.0.1:27017/memoryweaver`).
- **Graceful Fallback Mode**: If MongoDB is offline, the backend switches automatically to an in-memory collection (`server/models/fallbackDb.js`), allowing full registration/login simulation without process crashes.

---

## 🔐 2. Authentication & Security Implementation
Secure user sessions and credentials validation have been fully implemented across both client and server layers.

- **Password Hashing**: Implemented automatic pre-save hooks on the `User` schema using `bcryptjs` with 10 salt rounds to hash credentials before they touch the database.
- **JWT Session Tokens**: JWT generation (`jsonwebtoken`) is utilized to sign session tokens upon successful register/login.
- **Protected Routing & Middleware**: Added authentication middleware (`server/middleware/auth.js`) to parse and verify incoming HTTP Bearer tokens.
- **Client Validation & Storage**: Implemented custom client-side form validators (`src/utils/validators.js`) and a localStorage state provider (`src/services/api.js`) to persist session tokens between browser reloads.

---

## 💻 3. Client Dashboard & Feature Tour (Implemented Pages)
The client interface is structured around a multi-page routing layout containing premium, dynamic dashboards:

1. **Landing Page (`/`)**: A public-facing marketing interface with custom typography, clean call-to-actions, and illustration placement.
2. **Authentication Pages (`/login`, `/signup`, `/forgot-password`)**: Form screens with dynamic inputs, password visibility toggles (`PasswordInput`), and validator integrations.
3. **Dashboard (`/dashboard` / `/app`)**: Metric dashboard providing overview counters (Memories, Sources, People, Places), natural language search, suggestion chips, and a list of active cloud sources.
4. **Memories Grid (`/memories`)**: A searchable library of personal memories featuring card layouts, media tags, and companion avatars. Contains a dynamic `AddMemoryModal` component to import new items.
5. **Memory Details (`/memories/:id`)**: Displays deep highlights, itinerary timelines, and photo galleries of selected memories.
6. **EXIF Metadata Lightbox**: Embedded interactive fullscreen media viewer (`Lightbox.jsx`) which reads and formats camera settings (Aperture, focal length, ISO, timestamps).
7. **Interactive Ask (`/ask`)**: A sandbox for testing conversational queries. Includes mock pipeline stages (e.g., *"Analyzing EXIF metadata"*, *"Ingesting Timestamps"*) and synthetic answers.
8. **Chronological Timeline (`/timeline`)**: Vertical milestone line tracing all memories from oldest to newest with geographic coordinates and dates.
9. **People Index & Bio Page (`/people` and `/people/:id`)**: Directories managing relationships, companion bio cards, and shared memories lists.
10. **Places Database (`/places` and `/places/:id`)**: Geospatial tracker displaying precise coordinate mappings (Latitude, Longitude) and list of moments recorded per location.
11. **Linked Sources Feed (`/sources`)**: Integrations control room where users can toggle background indexing and force-trigger updates from Google Photos, Instagram, local storage, etc.
12. **Settings Portal (`/settings` & `/profile`)**: Allows users to update profiles, toggle background tasks, manage cloud storage sizes, and switch vector index engines (ChromaDB, FAISS, Qdrant, Pinecone).

---

## 📦 4. Data Layer & Seed Files
To support local development and provide instant offline demonstration capabilities, we have structured a rich mock database set:
- **`src/data/memoriesData.js`**: Chronological trip itineraries, location attributes, photo details, and mock camera EXIF payloads.
- **`src/data/peopleData.js`**: Key contacts, avatars, and relationship statuses.
- **`src/data/placesData.js`**: Geographic directories including coordinates.
- **`src/data/sourcesData.js`**: Sync statuses and logs for Google Photos, Local Drives, etc.
- **`src/data/askData.js`**: Custom query prompts paired with pre-calculated AI answers.

---

## 🗺️ 5. Next Steps & Development Roadmap
As outlined in `Problems.md`, the platform is ready for future external API integrations:
- **Google Calendar API**: Syncing user memories directly from Calendar events.
- **Google Maps API / Leaflet**: Displaying locations on an interactive spatial map canvas.
- **Google Takeout Zip Extractor**: Adding a server-side backend parser (e.g. `adm-zip`) to unzip Google Takeout files and extract JSON image metadata.
- **Social Media API Integration**: Integrating Meta Developer tokens to ingest Instagram/Facebook media posts.
- **Browser Large Storage (IndexedDB/OPFS)**: Moving past the 5-10MB LocalStorage limit to store gigabytes of binary user photos directly inside the sandbox filesystem.
- **Two-Factor Authentication (2FA)**: Supporting TOTP (authenticator apps) or SMS-based logins.
- **Dynamic Suggestion Chips**: Creating helper algorithms to dynamically generate dashboard suggestion chips based on database metadata contents.
