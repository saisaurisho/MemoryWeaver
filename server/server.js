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
import { protect } from "./middleware/auth.js";
import { errorHandler } from "./middleware/errorHandler.js";
import Memory from "./models/Memory.js";
import Document from "./models/Document.js";
import { areFriends } from "./utils/friendship.js";
import {
  connectRateLimiterRedis,
  createRateLimiters,
} from "./middleware/rateLimiter.js";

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

// Local uploaded media is private. Authorize the owner's directory or a
// specific media URL attached to an unrestricted memory shared by a friend.
const uploadsRoot = path.resolve(__dirname, "uploads");
app.use("/uploads", protect, async (req, res, next) => {
  try {
    const relativePath = decodeURIComponent(req.path).replace(/^[/\\]+/, "");
    const filePath = path.resolve(uploadsRoot, relativePath);
    const relative = path.relative(uploadsRoot, filePath);
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
      return res.status(404).end();
    }

    const segments = relative.replace(/\\/g, "/").split("/");
    if (segments[0] !== "memories" || !segments[1]) return res.status(404).end();
    const ownerId = segments[1];
    const requesterId = req.user._id.toString();
    const publicPath = `/uploads/${segments.join("/")}`;
    const urlVariants = [publicPath, publicPath.slice(1), `http://localhost:5000${publicPath}`];
    let authorized = ownerId === requesterId;

    if (!authorized && await areFriends(requesterId, ownerId)) {
      const sharedMemory = await Memory.exists({
        userId: ownerId,
        restrictedUsers: { $ne: requesterId },
        $or: [
          { "media.url": { $in: urlVariants } },
          { "timeline.media.url": { $in: urlVariants } },
          { coverImage: { $in: urlVariants } },
        ],
      });
      authorized = Boolean(sharedMemory);
    }

    if (!authorized) {
      const ownedDocument = await Document.exists({
        userId: requesterId,
        url: { $in: urlVariants },
      });
      if (!ownedDocument) return res.status(404).end();
    }

    return express.static(uploadsRoot, { dotfiles: "deny", index: false })(req, res, next);
  } catch (error) {
    return next(error);
  }
});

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

// Fallback 404 for unhandled API routes
app.use("/api/*", (req, res) => {
  res.status(404).json({ message: "API endpoint not found", code: "NOT_FOUND" });
});

// Global error handler
app.use(errorHandler);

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


async function startServer() {
  try {
    // 1. Connect to Redis first
    await connectRateLimiterRedis();

    // 2. Create rate limiters after Redis connects
    const { memoryAdditionLimiter } = createRateLimiters();

    // 3. Apply the general limiter before API routes
    // app.use("/api", generalLimiter);

    // 4. Start the server
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
}

startServer();


