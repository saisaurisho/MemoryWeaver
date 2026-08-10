import express from "express";
import Memory from "../models/Memory.js";
import { protect } from "../middleware/auth.js";
import { upload, getAlbumUrlPath } from "../middleware/upload.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const router = express.Router();

// @desc    Get all memories for a user
// @route   GET /api/memories
// @access  Private
router.get("/", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { memSpaceId } = req.query;

  try {
    const query = { userId };
    if (memSpaceId) {
      query.memSpaceId = memSpaceId;
    }
    const memories = await Memory.find(query).sort({ createdAt: -1 });
    return res.json(memories);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Get single memory details
// @route   GET /api/memories/:id
// @access  Private
router.get("/:id", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    const memory = await Memory.findOne({ _id: id, userId });
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }
    return res.json(memory);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Create a new memory (no media - JSON body only)
// @route   POST /api/memories
// @access  Private
router.post("/", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const memoryData = { ...req.body, userId };

  try {
    const memory = await Memory.create(memoryData);
    return res.status(201).json(memory);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// @desc    Create a new memory WITH uploaded media (device files + Google Photos)
// @route   POST /api/memories/upload
// @access  Private
// @body    multipart/form-data:
//            - album        (string, required)  -> becomes Memory.title
//            - description  (string, optional)
//            - keepPrivate  ("true" | "false", optional string)
//            - memSpaceId   (string, optional)
//            - tags         (JSON stringified array, optional e.g. '["trip","family"]')
//            - requestId    (string, required)   -> client-generated idempotency key,
//                                                    e.g. crypto.randomUUID() created ONCE
//                                                    per import attempt and resent unchanged
//                                                    on any retry/double-submit of that
//                                                    same attempt
//            - media        (files)  -> device-uploaded files
//            - googleMedia  (files)  -> files sourced from Google Photos
router.post(
  "/upload",
  protect,
  upload.fields([
    { name: "media", maxCount: 50 },
    { name: "googleMedia", maxCount: 50 },
  ]),
  async (req, res) => {
    const userId = req.user._id.toString();
    const {
      album,
      description,
      keepPrivate,
      memSpaceId,
      tags,
      requestId,
    } = req.body;

    if (!album || !album.trim()) {
      return res.status(400).json({ message: "Album name is required" });
    }

    try {
      // --- Idempotency check -------------------------------------------------
      // If this exact import attempt already succeeded (same user + same
      // requestId), return the existing memory instead of creating a new one.
      // This covers double-clicks, network-timeout retries, and React
      // StrictMode double-invocations on the frontend, without relying on
      // the client to behave perfectly.
      if (requestId) {
        const existing = await Memory.findOne({ userId, requestId });
        if (existing) {
          return res.status(200).json(existing);
        }
      }

      const deviceFiles = req.files?.media || [];
      const googleFiles = req.files?.googleMedia || [];
      const isPrivate = keepPrivate === "true" || keepPrivate === true;

      const baseUrl = `${req.protocol}://${req.get("host")}`;
      const albumUrlPath = getAlbumUrlPath(userId, album);

      const toMediaItem = (file, idx, source) => ({
        id: `media-${Date.now()}-${idx}-${Math.round(Math.random() * 1e6)}`,
        url: `${baseUrl}/uploads/memories/${albumUrlPath}/${file.filename}`,
        caption: file.originalname,
        source,
        timestamp: new Date().toISOString(),
      });

      const deviceMediaItems = deviceFiles.map((f, i) =>
        toMediaItem(f, i, "Device Upload")
      );
      const googleMediaItems = googleFiles.map((f, i) =>
        toMediaItem(f, i, isPrivate ? "Private Google Photos" : "Google Photos")
      );

      const allMediaItems = [...deviceMediaItems, ...googleMediaItems];

      if (allMediaItems.length === 0) {
        return res.status(400).json({ message: "No media files were uploaded" });
      }

      let parsedTags = [];
      if (tags) {
        try {
          parsedTags = JSON.parse(tags);
        } catch {
          parsedTags = [];
        }
      }

      const sources = [];
      if (deviceMediaItems.length > 0) {
        sources.push({ name: "Device Upload", count: deviceMediaItems.length });
      }
      if (googleMediaItems.length > 0) {
        sources.push({
          name: isPrivate ? "Private Google Photos" : "Google Photos",
          count: googleMediaItems.length,
        });
      }

      let memory;
      try {
        memory = await Memory.create({
          userId,
          requestId: requestId || undefined,
          memSpaceId: memSpaceId || "personal",
          title: album.trim(),
          description: description?.trim() || `Imported album "${album.trim()}"`,
          coverImage: allMediaItems[0].url,
          location: googleMediaItems.length > 0 ? "Google Photos" : "",
          dateFormatted: "Recently Added",
          mediaCount: allMediaItems.length,
          sources,
          tags: parsedTags,
          timeline: [
            {
              title: "Uploaded Media",
              time: new Date().toISOString(),
              media: allMediaItems,
            },
          ],
        });
      } catch (err) {
        // Race condition fallback: two requests with the same requestId
        // both passed the findOne check above before either finished
        // writing. The unique index on requestId makes the second insert
        // fail with Mongo error code 11000 — treat that as "already
        // imported" and return the winning document instead of erroring.
        if (err.code === 11000 && requestId) {
          const winner = await Memory.findOne({ userId, requestId });
          if (winner) {
            return res.status(200).json(winner);
          }
        }
        throw err;
      }

      return res.status(201).json(memory);
    } catch (error) {
      console.error("Memory upload failed:", error);
      res.status(400).json({ message: error.message });
    }
  }
);

// @desc    Update a memory
// @route   PUT /api/memories/:id
// @access  Private
router.put("/:id", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    const memory = await Memory.findOneAndUpdate(
      { _id: id, userId },
      req.body,
      { new: true, runValidators: true }
    );
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }
    return res.json(memory);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// @desc    Delete a single media item from a memory
// @route   DELETE /api/memories/:id/media/:mediaId
// @access  Private
router.delete("/:id/media/:mediaId", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id, mediaId } = req.params;

  try {
    const memory = await Memory.findOne({ _id: id, userId });
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    let removedMedia = null;

    // Remove from timeline[].media
    for (const entry of memory.timeline) {
      const idx = entry.media.findIndex((m) => m.id === mediaId);
      if (idx !== -1) {
        removedMedia = entry.media[idx];
        entry.media.splice(idx, 1);
        break;
      }
    }

    // Also remove from the flat top-level `media` array, if present
    if (memory.media && memory.media.length) {
      const flatIdx = memory.media.findIndex((m) => m.id === mediaId);
      if (flatIdx !== -1) {
        removedMedia = removedMedia || memory.media[flatIdx];
        memory.media.splice(flatIdx, 1);
      }
    }

    if (!removedMedia) {
      return res.status(404).json({ message: "Media item not found" });
    }

    memory.mediaCount = Math.max(0, (memory.mediaCount || 1) - 1);

    // If the deleted image was the cover, fall back to the next available one
    if (memory.coverImage === removedMedia.url) {
      const nextMedia = memory.timeline.flatMap((t) => t.media || [])[0];
      memory.coverImage = nextMedia ? nextMedia.url : "";
    }

    await memory.save();

    // Remove the physical file from disk
    const uploadsIndex = removedMedia.url.indexOf("/uploads/");
    if (uploadsIndex !== -1) {
      const relativePath = removedMedia.url.slice(uploadsIndex + 1);
      const filePath = path.join(__dirname, "..", relativePath);
      fs.unlink(filePath, (err) => {
        if (err) console.error(`Failed to delete file: ${filePath}`, err.message);
      });
    }

    return res.json({ message: "Media deleted", memory });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Delete a memory (and its media files from disk)
// @route   DELETE /api/memories/:id
// @access  Private
router.delete("/:id", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    const memory = await Memory.findOneAndDelete({ _id: id, userId });
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    // Delete physical media files from disk
    const allMedia = memory.timeline?.flatMap((t) => t.media || []) || [];

    for (const media of allMedia) {
      if (!media.url) continue;

      const uploadsIndex = media.url.indexOf("/uploads/");
      if (uploadsIndex === -1) continue;

      const relativePath = media.url.slice(uploadsIndex + 1); // "uploads/memories/..."
      const filePath = path.join(__dirname, "..", relativePath);

      fs.unlink(filePath, (err) => {
        if (err) console.error(`Failed to delete file: ${filePath}`, err.message);
      });
    }

    return res.json({ message: "Memory and associated media deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;