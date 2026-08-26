import express from "express";
import Memory from "../models/Memory.js";
import UniquePics from "../models/UniquePics.js";
import { protectService } from "../middleware/auth.js";
import ImageMetadata from "../models/ImageMetadata.js";
const router = express.Router();

// @desc    Get {id, url} for every image in a memory/album — service-to-service only
// @route   GET /api/internal/memories/:id/media-list
// @access  Service key required
router.get("/memories/:id/media-list", protectService, async (req, res) => {
  const { id } = req.params;

  try {
    const memory = await Memory.findById(id);
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    const allMedia = memory.timeline?.flatMap((t) => t.media || []) || [];

    const imageList = allMedia
      .filter((m) => m.url)
      .map((m) => ({ id: m.id, url: m.url }));

    return res.json({
      albumName: memory.title,
      userId: memory.userId,
      memSpaceId: memory.memSpaceId,
      images: imageList,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Save/update the deduplicated best-image selection for an album
// @route   POST /api/internal/uniquepics
// @access  Service key required
router.post("/uniquepics", protectService, async (req, res) => {
  const { userId, memSpaceId, albumName, images } = req.body;

  if (!userId || !albumName || !Array.isArray(images)) {
    return res.status(400).json({
      message: "userId, albumName, and images[] are required",
    });
  }

  try {
    const result = await UniquePics.findOneAndUpdate(
      { userId, albumName },
      { userId, memSpaceId, albumName, images },
      { new: true, upsert: true, runValidators: true }
    );

    return res.status(200).json(result);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});



// @desc    Save per-image metadata from Stage 2 of the AI pipeline
// @route   POST /api/internal/image-metadata
// @access  Service key required
router.post("/image-metadata", protectService, async (req, res) => {
  const { userId, memoryId, imageId, url, metadata } = req.body;

  if (!userId || !memoryId || !imageId || !metadata) {
    return res.status(400).json({
      message: "userId, memoryId, imageId, and metadata are required",
    });
  }

  try {
    const result = await ImageMetadata.findOneAndUpdate(
      { memoryId, imageId },
      {
        userId,
        memoryId,
        imageId,
        url,
        caption: metadata.caption,
        clip: metadata.clip,
        objects: metadata.objects,
        faces: metadata.faces,
        emotions: metadata.emotions,
        ocr: metadata.ocr,
        aesthetic: metadata.aesthetic,
      },
      { new: true, upsert: true, runValidators: true }
    );

    return res.status(200).json(result);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// @desc    Update memory status and processing error (service-to-service)
// @route   PUT /api/internal/memories/:id/status
// @access  Service key required
router.put("/memories/:id/status", protectService, async (req, res) => {
  const { id } = req.params;
  const { status, errorMessage } = req.body;

  if (!status) {
    return res.status(400).json({ message: "status is required" });
  }

  try {
    const memory = await Memory.findByIdAndUpdate(
      id,
      { status, processingError: errorMessage || undefined },
      { new: true }
    );
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }
    return res.json(memory);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;