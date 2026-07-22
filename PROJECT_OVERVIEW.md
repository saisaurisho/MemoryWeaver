# MemoryWeaver Project Overview

Welcome to **MemoryWeaver** — a personal digital memory indexer and retrieval platform. This application allows users to compile their scattered digital moments (photos, documents, conversations, social feeds) into a single workspace, automatically index them by timeline, location, sources, and people, and query them using natural language.

---

## 📁 Project Directory Structure

```text
MemoryWeaver/
├── .env                    # Root environment configuration
├── .env.example            # Environment configuration template
├── .gitignore              # Files ignored by Git
├── index.html              # Frontend HTML entry point
├── vite.config.js          # Vite frontend configuration
├── eslint.config.js        # ESLint code style configurations
├── package.json            # Frontend script commands and dependencies
├── README.md               # React + Vite starter instructions
├── PROJECT_OVERVIEW.md     # Project documentation & capabilities (This file)
│
├── dist/                   # Built production frontend files (generated on build)
│
├── public/                 # Static assets for public access
│
├── src/                    # Frontend source files
│   ├── main.jsx            # React root application initialization
│   ├── App.jsx             # React frontend router and page manager
│   │
│   ├── assets/             # Images and local vector assets
│   │   └── hero.png        # Landing page illustration
│   │
│   ├── components/         # Shared frontend UI components
│   │   ├── Button.jsx      # Generic button component
│   │   ├── FeatureCard.jsx  # Feature showcase card
│   │   ├── Footer.jsx      # Sticky footer component
│   │   ├── Input.jsx       # Generic input field wrapper
│   │   ├── Navbar.jsx      # Public landing navbar
│   │   ├── PasswordInput.jsx # Password field with visibility toggle
│   │   │
│   │   ├── common/         # Modals and common utility components
│   │   │   ├── AddMemoryModal.jsx  # Modal for importing new memories
│   │   │   ├── Lightbox.jsx        # Image/media modal previewer
│   │   │   ├── SearchModal.jsx    # Global search panel
│   │   │   └── Toast.jsx          # Success/error notifications
│   │   │
│   │   ├── layout/         # Application layouts
│   │   │   ├── AppLayout.jsx      # Wrapper including Sidebar and Topbar
│   │   │   ├── Sidebar.jsx        # Dashboard sidebar navigation
│   │   │   └── Topbar.jsx         # App header with search and user actions
│   │   │
│   │   └── memory/         # Feature-specific components
│   │       ├── MemoryCard.jsx     # Card preview for a Memory collection
│   │       ├── PersonCard.jsx     # Card for individual people profiles
│   │       ├── PlaceCard.jsx      # Card for geographic location profiles
│   │       ├── SourceCard.jsx     # Card representing linked data sources
│   │       └── TimelineEvent.jsx  # Chronological line node item
│   │
│   ├── data/               # Local Mock Data & AI search templates
│   │   ├── askData.js      # Mock queries and answers for natural search
│   │   ├── memoriesData.js # Mock data for memories, locations, timelines, and EXIF
│   │   ├── peopleData.js   # Mock data for tagged people/relationships
│   │   ├── placesData.js   # Mock data for unique location spots
│   │   └── sourcesData.js  # Mock data for connected social/cloud sources
│   │
│   ├── pages/              # Main App View Pages
│   │   ├── LandingPage.jsx        # Public home marketing page
│   │   ├── AboutPage.jsx          # Project background information page
│   │   ├── LoginPage.jsx          # User login credentials page
│   │   ├── SignupPage.jsx         # User registration form
│   │   ├── ForgotPasswordPage.jsx # Password recovery portal
│   │   ├── DashboardPage.jsx      # Application home base with metrics & search
│   │   ├── MemoriesPage.jsx       # Memory collection index and grid
│   │   ├── MemoryDetailPage.jsx   # In-depth breakdown, media grid, and day timeline
│   │   ├── AskMemoriesPage.jsx    # Interactive AI query workspace (RAG Interface)
│   │   ├── TimelinePage.jsx       # Chronological timeline view of all events
│   │   ├── PeoplePage.jsx         # People indexing dashboard
│   │   ├── PersonDetailPage.jsx   # Individual person connection profile
│   │   ├── PlacesPage.jsx         # Geospatial locations database page
│   │   ├── PlaceDetailPage.jsx     # Specific place photo & timestamp page
│   │   ├── SourcesPage.jsx        # Linked API/Media integration feed page
│   │   └── SettingsPage.jsx       # Custom workspace configurations & databases
│   │
│   ├── services/           # API interaction layer
│   │   └── api.js          # Authentication fetches and token localStorage controller
│   │
│   ├── styles/             # Application styles
│   │   └── global.css      # Consolidated main stylesheet (UI elements, theme, layout)
│   │
│   └── utils/              # Utility helpers
│       └── validators.js   # Client-side registration validation algorithms
│
└── server/                 # Express backend server
    ├── server.js           # Server runner and MongoDB database connectors
    ├── package.json        # Server-side package configs and runner scripts
    │
    ├── middleware/         # Endpoint protection mechanisms
    │   └── auth.js         # JWT Token verifier and user authentication inject
    │
    ├── models/             # Mongoose schemas
    │   ├── User.js         # Database schema for users (emails, passwords)
    │   └── fallbackDb.js   # In-memory backup collection for database disconnects
    │
    └── routes/             # Backend API endpoint definitions
        └── auth.js         # Login, Register, and Profile fetch routes
```

---

## 🗄️ Database & Login Data Storage

User accounts are stored in MongoDB under the `users` collection. In the event that MongoDB is unavailable, the application gracefully switches to an in-memory fallback store on the backend server.

### 1. MongoDB Mongoose Schema (`server/models/User.js`)
```javascript
const UserSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Please use a valid email address"],
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [8, "Password must be at least 8 characters"],
    },
  },
  {
    timestamps: true, // Automatically creates `createdAt` and `updatedAt` fields
  }
);
```
*   **Password Security**: Hashed prior to saving using `bcryptjs` with a work factor (salt rounds) of 10 (`UserSchema.pre("save")`).
*   **Verification**: Passwords are compared using a helper method `comparePassword()`.

### 2. In-Memory Fallback Storage (`server/models/fallbackDb.js`)
If MongoDB is not running, user accounts created during the signup flow are saved to a temporary in-memory array:
```javascript
export const fallbackUsers = [];
```
*   Upon server restart, this in-memory list resets. It performs the same `bcrypt` hashing and lookup verification routines as the standard MongoDB driver.

---

## 🔑 Environment Settings & API Keys

Currently, MemoryWeaver is configured to run fully locally without external dependency locks. 

### Active Environment Variables (`server/.env` and `.env`):
*   `PORT=5000`: Backend API port.
*   `MONGODB_URI`: Local MongoDB host URL (`mongodb://127.0.0.1:27017/memoryweaver`).
*   `JWT_SECRET`: Signing token key for securing client session headers.
*   `VITE_API_URL`: Root client endpoint parameter pointing to the Express server.

### Third-Party API Keys:
*   The application does **not** make use of external active API keys (e.g. OpenAI, Pinecone, or AWS).
*   Multimodal RAG retrieval pipelines, timeline indexes, and search structures are mock-processed client-side or served from preconfigured mock databases (`src/data/*`), eliminating external API billing requirements.

---

## ⚡ What MemoryWeaver Can Do (Page-by-Page Feature Tour)

Once a user successfully logs in, they are redirected into the core dashboard application. Here is a breakdown of every page after login and the features it supports:

### 1. Dashboard Page (`/dashboard`)
*   **Natural Language Quick Query**: A search field in the hero banner allowing the user to search memories using natural prompts.
*   **Suggestion Chips**: Clickable sample questions (e.g. *"Second day in Goa"*, *"Happiest moment"*) that auto-fill the search box and trigger results.
*   **Overview KPI Cards**: Summary stats showing the total count of Memories, Connected Sources, Tagged People, and Places. Clicking any card navigates to its index page.
*   **Recent Activity Grid**: Displays the two most recent memories with dynamic cover images, tag filters, dates, and click-through details.
*   **Connected Cloud Sources**: Lists synced integrations (Google Photos, Instagram) with live green status indicators.

### 2. Memories Index Page (`/memories`)
*   **Filterable Search**: Filter events instantly by typing keywords.
*   **Add Memory Import Modal**: A button to launch the `AddMemoryModal`, which supports adding a custom title, subtitle, duration dates, locations, descriptive notes, cover image URL, and active source feeds.
*   **Event Card Library**: Displays cards for all created memories showing media counters, video counts, and list of tagged people avatars.

### 3. Memory Detail Page (`/memories/:id`)
*   **Hero Profile Banner**: Displays dynamic cover imagery, full dates, locations, and a comprehensive, paragraph-long AI summary of the trip highlights.
*   **Itinerary Feed**: A step-by-step breakdown of each day's schedules, notes, and activity highlights.
*   **Photos Gallery Grid**: High-resolution thumbnails of photos captured during the event.
*   **Interactive Lightbox**: Click on any image to trigger a full-screen image viewer (`Lightbox.jsx`) which pulls and displays the photo's **EXIF Metadata** (camera type, aperture, focal length, ISO, and captured timestamp).

### 4. Interactive Ask Page (`/ask`)
*   **AI RAG Sandbox**: An dedicated input area to submit queries.
*   **Processing Pipeline Indicators**: Visual spinner displaying mock RAG retrieval steps (e.g., *"Analyzing Google Photos EXIF"*, *"Correlating Instagram Timestamps"*).
*   **Structured Synthesized Answer**: Displays a response highlighting a summary, sentiment scores, and direct image links pulled as evidence matching the query.

### 5. Timeline Page (`/timeline`)
*   **Chronological Milestones**: Renders a vertical line timeline connecting all logged events from past to present, formatted by date, location tags, and item descriptions.

### 6. People Hub Page (`/people`)
*   **Tagged Connections Directory**: Lists all tagged companions.
*   **Metrics summary**: Displays their role, email, and the exact count of memories they share with the logged-in user.

### 7. Person Detail Page (`/people/:id`)
*   **Bio Profile Card**: Displays contact information, relationship notes, and summary statistics.
*   **Shared Moments**: Displays a filtered grid of memories that feature this specific person.

### 8. Places Hub Page (`/places`)
*   **Geographical Directory**: Grid of unique locations visited.
*   **Event Tracker**: Shows total events logged at that specific city/region.

### 9. Place Detail Page (`/places/:id`)
*   **Geospatial Card**: Displays precise latitude/longitude details, full address details, and coordinates.
*   **Linked Event List**: Lists all trips and moments logged at this location.

### 10. Sources Page (`/sources`)
*   **Integration Feeds**: Lists status logs for connected pipelines (Google Photos, Instagram API, Local Hard Drive upload, Audio Recorders).
*   **Force Sync Action**: Allows triggering simulated data imports.

### 11. Settings & Preferences Page (`/settings`)
*   **Workspace Customizer**: Edit display names and view account profiles.
*   **Vector Engine Abstraction Layer**: Change between local ChromaDB (embedded), FAISS vector indices, Qdrant Cloud, or Pinecone using a drop-down selector.
*   **Asynchronous Background Ingestion Toggle**: Toggle automatic processing queues.
*   **Privacy & Collaborative Filters**: Enforce authentication confirmation before joining shared friends' folders.
*   **Local Storage Gauges**: Tracks the hard drive space consumed by local vault media.

---

## 🚀 How to Run the Project

### Prerequisites
Make sure you have [Node.js](https://nodejs.org/) installed.

### Setup Instructions

1.  **Install dependencies**:
    *   For the root folder (frontend):
        ```bash
        npm install
        ```
    *   For the server folder (backend):
        ```bash
        cd server
        npm install
        cd ..
        ```

2.  **Run the Backend Server**:
    *   Navigate to the `server` directory and run:
        ```bash
        cd server
        npm run dev
        ```
        *(Runs the server on `http://localhost:5000`)*

3.  **Run the Vite Frontend**:
    *   From the project root directory, run:
        ```bash
        npm run dev
        ```
        *(Runs the app on `http://localhost:5173` or `http://localhost:5174`)*
