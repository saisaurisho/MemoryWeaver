import express from "express";
import Memory from "../models/Memory.js";
import ImageMetadata from "../models/ImageMetadata.js";
import UniquePics from "../models/UniquePics.js";
import { protect } from "../middleware/auth.js";
import { areFriends, getFriendIds } from "../utils/friendship.js";
import {
  upload,
  cloudinary,
  getAlbumUrlPath,
  uploadBufferToCloudinary,
} from "../middleware/upload.js";
import { getMediaItems, selectBestCoverMedia, countUniqueMediaItems } from "../utils/media.js";

const router = express.Router();

/**
 * Helper to extract Cloudinary public_id from a MediaItem object or URL string.
 */
function extractCloudinaryPublicId(urlOrItem) {
  if (!urlOrItem) return null;
  if (typeof urlOrItem === "object") {
    if (urlOrItem.publicId) return urlOrItem.publicId;
    urlOrItem = urlOrItem.url;
  }
  if (!urlOrItem || typeof urlOrItem !== "string") return null;
  if (!urlOrItem.includes("cloudinary.com")) return null;

  try {
    const parts = urlOrItem.split("/upload/");
    if (parts.length < 2) return null;
    let pathAfterUpload = parts[1];

    // Strip version prefix if present (e.g. v1690000000/)
    pathAfterUpload = pathAfterUpload.replace(/^v\d+\//, "");

    // Strip query parameters or hash
    pathAfterUpload = pathAfterUpload.split("?")[0].split("#")[0];

    // Strip file extension (.jpg, .png, .mp4, .webp, etc.)
    const lastDotIndex = pathAfterUpload.lastIndexOf(".");
    if (lastDotIndex !== -1) {
      pathAfterUpload = pathAfterUpload.substring(0, lastDotIndex);
    }

    return pathAfterUpload || null;
  } catch (err) {
    return null;
  }
}

/**
 * Helper to safely destroy a file from Cloudinary (trying image, then video/raw if needed)
 */
async function deleteFromCloudinary(publicId, url = "") {
  if (!publicId) return;

  const isVideo = url && (/\.(mp4|mov|avi|mkv|webm)$/i.test(url) || url.includes("/video/upload/"));
  const primaryType = isVideo ? "video" : "image";
  const secondaryType = isVideo ? "image" : "video";

  try {
    const res = await cloudinary.uploader.destroy(publicId, { resource_type: primaryType });
    if (res && res.result === "not found") {
      await cloudinary.uploader.destroy(publicId, { resource_type: secondaryType });
    }
  } catch (err) {
    console.error(`Failed to delete Cloudinary file (${publicId}):`, err.message);
  }
}

/**
 * Helper to fully remove a Cloudinary folder (assets + derived + the folder itself).
 * Safe to call even if the folder doesn't exist or is already empty.
 */
async function deleteCloudinaryFolder(folder) {
  if (!folder) return;

  try {
    // Remove any remaining image assets (and their derived/transformed versions) under this prefix
    await cloudinary.api.delete_resources_by_prefix(folder, { resource_type: "image" });
  } catch (err) {
    console.error(`Failed to delete image resources under (${folder}):`, err.message);
  }

  try {
    // Remove any remaining video assets under this prefix
    await cloudinary.api.delete_resources_by_prefix(folder, { resource_type: "video" });
  } catch (err) {
    console.error(`Failed to delete video resources under (${folder}):`, err.message);
  }

  try {
    // Finally remove the now-empty folder itself
    await cloudinary.api.delete_folder(folder);
  } catch (err) {
    // Throws if folder isn't empty (e.g. untracked assets) or doesn't exist — safe to ignore
    console.error(`Failed to delete Cloudinary folder (${folder}):`, err.message);
  }
}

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
          originalname: file.originalname, // Preserve original filename for type detection
          source,
          timestamp: new Date().toISOString(),
          mimeType: file.mimetype,
          resourceType: result.resource_type || "auto",
        };
      };

      // Batch upload files (3 concurrent streams max) to prevent Cloudinary connection saturation & 499 timeouts
      const uploadBatch = async (files, sourcePrefix) => {
        const items = [];
        const chunkSize = 3;
        for (let i = 0; i < files.length; i += chunkSize) {
          const chunk = files.slice(i, i + chunkSize);
          const chunkItems = await Promise.all(
            chunk.map((f, idx) => uploadAndBuildItem(f, i + idx, sourcePrefix))
          );
          items.push(...chunkItems);
        }
        return items;
      };

      const deviceMediaItems = await uploadBatch(deviceFiles, "Device Upload");
      const googleMediaItems = await uploadBatch(
        googleFiles,
        isPrivate ? "Private Google Photos" : "Google Photos"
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

      const coverMedia = selectBestCoverMedia({ media: allMediaItems, timeline: [{ media: allMediaItems }] });
      const mediaCount = allMediaItems.length;

      let memory;
      try {
        memory = await Memory.create({
          userId,
          requestId: requestId || undefined,
          memSpaceId,
          title: album.trim(),
          description: description?.trim() || `Imported album "${album.trim()}"`,
          coverImage: coverMedia?.url || allMediaItems[0].url,
          coverMimeType: coverMedia?.mimeType || coverMedia?.resourceType || allMediaItems[0]?.mimeType || "",
          location: googleMediaItems.length > 0 ? "Google Photos" : "",
          dateFormatted: "Recently Added",
          mediaCount,
          media: allMediaItems,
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
            // Fire off the dedup + metadata pipeline via Celery (through the
      // Python trigger service). Doesn't block or delay the response.
      const triggerUrl = process.env.PYTHON_TRIGGER_URL || "http://127.0.0.1:6000";
      const serviceKey = process.env.SERVICE_API_KEY || "de2d5e976bb7ab666b880ecb42653f9e741f84089073e35331950a4ee1459956";

      fetch(`${triggerUrl}/trigger/album`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Service-Key": serviceKey,
        },
        body: JSON.stringify({ memory_id: memory._id.toString() }),
      }).catch((err) => {
        console.error(`[AI Pipeline] Trigger skipped/failed at ${triggerUrl}`, err.cause || err);
      });
      
      return res.status(201).json(memory);
    } catch (error) {
      console.error("Memory upload failed:", error);
      res.status(400).json({ message: error.message });
    }
  }
);

// @desc    Add media to an existing memory
// @route   POST /api/memories/:id/media
// @access  Private
router.post(
  "/:id/media",
  protect,
  upload.array("media", 50),
  async (req, res) => {
    const userId = req.user._id.toString();
    const { id } = req.params;

    try {
      const memory = await Memory.findOne({ _id: id, userId });
      if (!memory) {
        return res.status(404).json({ message: "Memory not found" });
      }

      const files = req.files || [];
      if (files.length === 0) {
        return res.status(400).json({ message: "No media files were uploaded" });
      }

      const folder = `memoryweaver/${getAlbumUrlPath(userId, memory.title || "memory")}`;
      const uploadAndBuildItem = async (file, idx) => {
        const result = await uploadBufferToCloudinary(file, folder);
        return {
          id: `media-${Date.now()}-${idx}-${Math.round(Math.random() * 1e6)}`,
          url: result.secure_url,
          publicId: result.public_id,
          caption: file.originalname,
          originalname: file.originalname, // Preserve original filename for type detection
          source: "Memory Detail Upload",
          timestamp: new Date().toISOString(),
          mimeType: file.mimetype,
          resourceType: result.resource_type || "auto",
        };
      };

      const uploadedMedia = await Promise.all(files.map((file, idx) => uploadAndBuildItem(file, idx)));
      const existingMedia = getMediaItems(memory);
      const nextMedia = [...existingMedia, ...uploadedMedia];

      memory.media = nextMedia;
      memory.timeline = memory.timeline || [];
      if (!memory.timeline.length) {
        memory.timeline.push({
          title: "Uploaded Media",
          time: new Date().toISOString(),
          media: [],
        });
      }
      memory.timeline[0].media = [
        ...(memory.timeline[0].media || []),
        ...uploadedMedia,
      ];
      memory.mediaCount = countUniqueMediaItems({ media: nextMedia, timeline: memory.timeline });

      const coverMedia = selectBestCoverMedia({ media: nextMedia, timeline: memory.timeline });
      memory.coverImage = coverMedia?.url || memory.coverImage || "";
      memory.coverMimeType = coverMedia?.mimeType || coverMedia?.resourceType || memory.coverMimeType || "";

      await memory.save();
      return res.json(memory);
    } catch (error) {
      console.error("Memory media upload failed:", error);
      return res.status(400).json({ message: error.message });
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

// @desc    Add new media items to an existing memory
// @route   POST /api/memories/:id/media
// @access  Private
router.post(
  "/:id/media",
  protect,
  upload.array("media", 50),
  async (req, res) => {
    const userId = req.user._id.toString();
    const { id } = req.params;

    try {
      const memory = await Memory.findById(id);
      if (!memory) {
        return res.status(404).json({ message: "Memory not found" });
      }

      if (memory.userId.toString() !== userId) {
        return res.status(403).json({ message: "Not authorized to modify this memory" });
      }

      const files = req.files || [];
      if (files.length === 0) {
        return res.status(400).json({ message: "No media files uploaded" });
      }

      const folder = `memoryweaver/${getAlbumUrlPath(userId, memory.title)}`;

      const newMediaItems = [];
      const chunkSize = 3;
      for (let i = 0; i < files.length; i += chunkSize) {
        const chunk = files.slice(i, i + chunkSize);
        const chunkItems = await Promise.all(
          chunk.map(async (file, idx) => {
            const result = await uploadBufferToCloudinary(file, folder);
            return {
              id: `media-${Date.now()}-${i + idx}-${Math.round(Math.random() * 1e6)}`,
              url: result.secure_url,
              publicId: result.public_id,
              caption: file.originalname,
              source: "Device Upload",
              timestamp: new Date().toISOString(),
            };
          })
        );
        newMediaItems.push(...chunkItems);
      }

      if (!memory.media) memory.media = [];
      memory.media.push(...newMediaItems);

      if (!memory.timeline) memory.timeline = [];
      let uploadEvent = memory.timeline.find((t) => t.title === "Uploaded Media");
      if (!uploadEvent) {
        uploadEvent = {
          title: "Uploaded Media",
          time: new Date().toISOString(),
          media: [],
        };
        memory.timeline.push(uploadEvent);
      }
      uploadEvent.media.push(...newMediaItems);

      memory.mediaCount = (memory.mediaCount || 0) + newMediaItems.length;

      if (!memory.coverImage && newMediaItems.length > 0) {
        memory.coverImage = newMediaItems[0].url;
      }

      await memory.save();
      return res.json(memory);
    } catch (error) {
      console.error("Failed to add media:", error);
      res.status(500).json({ message: error.message });
    }
  }
);

// @desc    Delete a single media item from a memory
// @route   DELETE /api/memories/:id/media/:mediaId
// @access  Private
router.delete("/:id/media/:mediaId", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id, mediaId } = req.params;

  try {
    const memory = await Memory.findById(id);
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    if (memory.userId.toString() !== userId) {
      return res.status(403).json({ message: "Not authorized to modify this memory" });
    }

    let removedMedia = null;

<<<<<<< HEAD
    memory.timeline = (memory.timeline || []).map((entry) => {
      const nextMedia = (entry.media || []).filter((media) => {
        const isMatch = media.id === mediaId;
        if (isMatch) {
          removedMedia = removedMedia || media;
        }
        return !isMatch;
      });
      return { ...entry, media: nextMedia };
    });

    memory.media = (memory.media || []).filter((media) => {
      const isMatch = media.id === mediaId;
      if (isMatch) {
        removedMedia = removedMedia || media;
=======
    if (Array.isArray(memory.timeline)) {
      for (const entry of memory.timeline) {
        if (Array.isArray(entry.media)) {
          const idx = entry.media.findIndex((m) => m.id === mediaId);
          if (idx !== -1) {
            removedMedia = entry.media[idx];
            entry.media.splice(idx, 1);
            break;
          }
        }
      }
    }

    if (Array.isArray(memory.media)) {
      const flatIdx = memory.media.findIndex((m) => m.id === mediaId);
      if (flatIdx !== -1) {
        removedMedia = removedMedia || memory.media[flatIdx];
        memory.media.splice(flatIdx, 1);
>>>>>>> 5485422cd1314fbc07567fa8a0cf95d7e8516fd7
      }
      return !isMatch;
    });

    if (!removedMedia) {
      return res.status(404).json({ message: "Media item not found" });
    }

    memory.mediaCount = countUniqueMediaItems(memory);

<<<<<<< HEAD
    const coverMedia = selectBestCoverMedia(memory);
    memory.coverImage = coverMedia?.url || "";
    memory.coverMimeType = coverMedia?.mimeType || coverMedia?.resourceType || "";
=======
    if (memory.coverImage === removedMedia.url) {
      const nextMedia =
        memory.timeline?.flatMap((t) => t.media || [])[0] ||
        memory.media?.[0];
      memory.coverImage = nextMedia ? nextMedia.url : "";
    }
>>>>>>> 5485422cd1314fbc07567fa8a0cf95d7e8516fd7

    await memory.save();

    // Clean up from Cloudinary
    const pId = extractCloudinaryPublicId(removedMedia);
    if (pId) {
      await deleteFromCloudinary(pId, removedMedia.url);
    }

    // Clean up ImageMetadata record for this single image
    await ImageMetadata.deleteMany({ memoryId: id, imageId: mediaId });

    return res.json({ message: "Media deleted", memory });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Delete a memory (and its media files from Cloudinary and Atlas DB)
// @route   DELETE /api/memories/:id
// @access  Private
router.delete("/:id", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    const memory = await Memory.findById(id);
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    // Verify ownership (compare as string to handle both String and ObjectId in Atlas)
    if (memory.userId.toString() !== userId) {
      return res.status(403).json({ message: "Not authorized to delete this memory" });
    }

    // Collect all media items from timeline, flat media array, and cover image
    const mediaItems = [];

    if (Array.isArray(memory.timeline)) {
      for (const t of memory.timeline) {
        if (Array.isArray(t.media)) {
          mediaItems.push(...t.media);
        }
      }
    }

    if (Array.isArray(memory.media)) {
      mediaItems.push(...memory.media);
    }

    if (memory.coverImage) {
      mediaItems.push({ url: memory.coverImage });
    }

    // 1. Delete Memory document from Atlas MongoDB
    await Memory.findByIdAndDelete(id);

    // 2. Delete associated documents from Atlas MongoDB collections
    await ImageMetadata.deleteMany({ memoryId: id });
    await UniquePics.deleteMany({ userId, memSpaceId: memory.memSpaceId, albumName: memory.title });

    // 3. Delete files from Cloudinary
    const processedPublicIds = new Set();

    for (const item of mediaItems) {
      const pId = extractCloudinaryPublicId(item);
      const urlStr = typeof item === "string" ? item : item?.url || "";
      if (pId && !processedPublicIds.has(pId)) {
        processedPublicIds.add(pId);
        await deleteFromCloudinary(pId, urlStr);
      }
    }

    // 4. Remove the now-empty Cloudinary folder for this album
    const folder = `memoryweaver/${getAlbumUrlPath(userId, memory.title)}`;
    await deleteCloudinaryFolder(folder);

    return res.json({ message: "Memory and associated media deleted successfully" });
  } catch (error) {
    console.error("Failed to delete memory:", error);
    res.status(500).json({ message: error.message });
  }
});

export default router;
