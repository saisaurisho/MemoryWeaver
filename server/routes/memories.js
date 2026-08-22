import express from "express";
import Memory from "../models/Memory.js";
import { protect } from "../middleware/auth.js";
import { areFriends, getFriendIds } from "../utils/friendship.js";
import {
  upload,
  cloudinary,
  getAlbumUrlPath,
  uploadBufferToCloudinary,
} from "../middleware/upload.js";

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

// @desc    Get single memory details (owner OR non-restricted friend)
// @route   GET /api/memories/:id
// @access  Private
router.get("/:id", protect, async (req, res) => {
  const requesterId = req.user._id.toString();
  const { id } = req.params;

  try {
    const memory = await Memory.findById(id);
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    // Owner always has access
    if (memory.userId === requesterId) {
      return res.json(memory);
    }

    // Not the owner -> must be an accepted friend
    const friends = await areFriends(memory.userId, requesterId);
    if (!friends) {
      return res.status(403).json({ message: "Not authorized to view this memory" });
    }

    // Friend, but check if owner has restricted this specific requester
    if (memory.restrictedUsers.includes(requesterId)) {
      return res.status(403).json({ message: "Access to this memory has been restricted" });
    }

    return res.json(memory);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});


// @desc    Get owner's friends + restriction status for a memory (owner only)
// @route   GET /api/memories/:id/restrictions
// @access  Private
router.get("/:id/restrictions", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    const memory = await Memory.findOne({ _id: id, userId });
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    const friendIds = await getFriendIds(userId);
    // Fetch friend user docs for display (name, avatar) - adjust fields as needed
    const User = (await import("../models/User.js")).default;
    const friends = await User.find({ _id: { $in: friendIds } }).select(
      "name displayName profilePicture"
    );

    const result = friends.map((f) => ({
      _id: f._id,
      name: f.displayName || f.name,
      profilePicture: f.profilePicture,
      restricted: memory.restrictedUsers.includes(f._id.toString()),
    }));

    return res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});


// @desc    Set the restricted friend list for a memory (owner only)
// @route   PATCH /api/memories/:id/restrictions
// @access  Private
router.patch("/:id/restrictions", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;
  const { restrictedUsers } = req.body; // array of userIds

  if (!Array.isArray(restrictedUsers)) {
    return res.status(400).json({ message: "restrictedUsers must be an array" });
  }

  try {
    const memory = await Memory.findOneAndUpdate(
      { _id: id, userId },
      { restrictedUsers },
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
// @desc    Create a new memory (no media - JSON body only)
// @route   POST /api/memories
// @access  Private
router.post("/", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { memSpaceId, ...rest } = req.body;

  if (!memSpaceId) {
    return res.status(400).json({ message: "memSpaceId is required" });
  }

  const memoryData = { ...rest, userId, memSpaceId };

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

    if (!memSpaceId) {
      return res.status(400).json({ message: "memSpaceId is required" });
    }

    try {
      // --- Idempotency check -------------------------------------------------
      if (requestId) {
        const existing = await Memory.findOne({ userId, requestId });
        if (existing) {
          return res.status(200).json(existing);
        }
      }

      const deviceFiles = req.files?.media || [];
      const googleFiles = req.files?.googleMedia || [];
      const isPrivate = keepPrivate === "true" || keepPrivate === true;

      const folder = `memoryweaver/${getAlbumUrlPath(userId, album)}`;

      // Upload every file's buffer to Cloudinary and build the MediaItem
      // from Cloudinary's response (secure_url + public_id).
      const uploadAndBuildItem = async (file, idx, source) => {
        const result = await uploadBufferToCloudinary(file, folder);
        return {
          id: `media-${Date.now()}-${idx}-${Math.round(Math.random() * 1e6)}`,
          url: result.secure_url,
          publicId: result.public_id,
          caption: file.originalname,
          source,
          timestamp: new Date().toISOString(),
        };
      };

      const deviceMediaItems = await Promise.all(
        deviceFiles.map((f, i) => uploadAndBuildItem(f, i, "Device Upload"))
      );
      const googleMediaItems = await Promise.all(
        googleFiles.map((f, i) =>
          uploadAndBuildItem(f, i, isPrivate ? "Private Google Photos" : "Google Photos")
        )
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
          memSpaceId,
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

    for (const entry of memory.timeline) {
      const idx = entry.media.findIndex((m) => m.id === mediaId);
      if (idx !== -1) {
        removedMedia = entry.media[idx];
        entry.media.splice(idx, 1);
        break;
      }
    }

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

    if (memory.coverImage === removedMedia.url) {
      const nextMedia = memory.timeline.flatMap((t) => t.media || [])[0];
      memory.coverImage = nextMedia ? nextMedia.url : "";
    }

    await memory.save();

    // Remove the file from Cloudinary instead of local disk.
    if (removedMedia.publicId) {
      try {
        await cloudinary.uploader.destroy(removedMedia.publicId, {
          resource_type: "auto",
        });
      } catch (err) {
        console.error(`Failed to delete Cloudinary file: ${removedMedia.publicId}`, err.message);
      }
    }

    return res.json({ message: "Media deleted", memory });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Delete a memory (and its media files from Cloudinary)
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

    const allMedia = memory.timeline?.flatMap((t) => t.media || []) || [];

    for (const media of allMedia) {
      if (!media.publicId) continue;
      try {
        await cloudinary.uploader.destroy(media.publicId, { resource_type: "auto" });
      } catch (err) {
        console.error(`Failed to delete Cloudinary file: ${media.publicId}`, err.message);
      }
    }

    return res.json({ message: "Memory and associated media deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;