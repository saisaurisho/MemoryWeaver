import "./env.js";
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import authRoutes from "./routes/auth.js";
import memoriesRoutes from "./routes/memories.js";
import memspacesRoutes from "./routes/memspaces.js";
import notificationsRoutes from "./routes/notifications.js";
import searchRoutes from "./routes/search.js";
import importsRoutes from "./routes/imports.js";
import peopleRoutes from "./routes/people.js";
import placesRoutes from "./routes/places.js";
import usersRoutes from "./routes/users.js";
import friendsRoutes from "./routes/friends.js";
import voiceRoutes from "./routes/voice.js";
import internalRoutes from "./routes/internal.js";
import eventsRoutes from "./routes/events.js";
import documentsRoutes from "./routes/documents.js";
import askRoutes from "./routes/ask.js";
import systemRoutes from "./routes/system.js";
import videoJournalsRoutes from "./routes/videoJournals.js";
import videoFramesRoutes from "./routes/videoFrames.js";
import journalsRoutes from "./routes/journals.js";


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const CORS_ORIGINS = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(",").map((origin) => origin.trim())
  : ["http://localhost:5173", "http://localhost:5174"];

// Middleware
app.use(cors({
  origin: CORS_ORIGINS,
  credentials: true,
}));
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Serve uploaded photos/videos statically, e.g. GET /uploads/memories/<userId>/<filename>
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use("/video_journals", express.static(path.join(__dirname, "../AI/assets/video_journals")));

// Routes
app.use("/api/internal", internalRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/memories", memoriesRoutes);
app.use("/api/memspaces", memspacesRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/imports", importsRoutes);
app.use("/api/people", peopleRoutes);
app.use("/api/places", placesRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/friends", friendsRoutes);
app.use("/api/voice", voiceRoutes);
app.use("/api/events", eventsRoutes);
app.use("/api/documents", documentsRoutes);
app.use("/api/ask", askRoutes);
app.use("/api/system", systemRoutes);
app.use("/api/video-journals", videoJournalsRoutes);
app.use("/api/video-frames", videoFramesRoutes);
app.use("/api/journals", journalsRoutes);


// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", message: "Server is running smoothly" });
});

// Database connection
const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/memoryweaver";

mongoose
  .connect(MONGODB_URI)
  .then(() => {
    console.log("MongoDB connected successfully");
  })
  .catch((err) => {
    console.error("MongoDB connection failed:", err.message);
    process.exit(1);
  });

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
