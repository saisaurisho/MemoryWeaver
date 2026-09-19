import express from "express";
import Memory from "../models/Memory.js";
import UniquePics from "../models/UniquePics.js";
import { protectService } from "../middleware/auth.js";
import ImageMetadata from "../models/ImageMetadata.js";
import Document from "../models/Document.js";
const router = express.Router();

router.get("/documents/:id", protectService, async (req, res) => {
  try {
    const document = await Document.findById(req.params.id).lean();
    if (!document) return res.status(404).json({ message: "Document not found" });
    return res.json(document);
  } catch (error) {
    return res.status(400).json({ message: "Invalid document id" });
  }
});

// Document workers can update lifecycle state without exposing worker details
// to the client. Indexing remains a separate future stage.
router.put("/documents/:id/status", protectService, async (req, res) => {
  const { status, errorMessage, extractionStatus, extractedText, pageCount, pages, chunks, normalizationStatus, chunkingStatus, ocrStatus, detectedScanned, ocrPages, embeddingStatus, indexStatus, indexedChunkCount, embeddingDimension } = req.body;
  const allowedStatuses = ["uploaded", "processing", "ready", "failed"];
  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ message: "A valid document status is required" });
  }
  try {
    const update = { status, processingError: errorMessage || undefined };
    if (extractionStatus) update.extractionStatus = extractionStatus;
    if (typeof extractedText === "string") update.extractedText = extractedText;
    if (typeof pageCount === "number") update.pageCount = pageCount;
    if (Array.isArray(pages)) update.pages = pages;
    if (Array.isArray(chunks)) update.chunks = chunks;
    if (normalizationStatus) update.normalizationStatus = normalizationStatus;
    if (chunkingStatus) update.chunkingStatus = chunkingStatus;
    if (ocrStatus) update.ocrStatus = ocrStatus;
    if (typeof detectedScanned === "boolean") update.detectedScanned = detectedScanned;
    if (Array.isArray(ocrPages)) update.ocrPages = ocrPages;
    if (embeddingStatus) update.embeddingStatus = embeddingStatus;
    if (indexStatus) update.indexStatus = indexStatus;
    if (typeof indexedChunkCount === "number") update.indexedChunkCount = indexedChunkCount;
    if (typeof embeddingDimension === "number") update.embeddingDimension = embeddingDimension;
    if (extractionStatus === "complete") update.extractedAt = new Date();
    const document = await Document.findByIdAndUpdate(
      req.params.id,
      update,
      { new: true, runValidators: true }
    );
    if (!document) return res.status(404).json({ message: "Document not found" });
    return res.json(document);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// @desc    Get {id, url, resourceType, mimeType, caption} for every media item in a memory — service-to-service only
// @route   GET /api/internal/memories/:id/media-list
// @access  Service key required
router.get("/memories/:id/media-list", protectService, async (req, res) => {
  const { id } = req.params;

  try {
    const memory = await Memory.findById(id);
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    // Canonical source of uploaded media is memory.media
    const allMedia = Array.isArray(memory.media) && memory.media.length > 0
      ? memory.media
      : (memory.timeline?.flatMap((t) => t.media || []) || []);

    const mediaList = allMedia
      .filter((m) => m.url)
      .map((m, idx) => ({
        id: m.id || m._id?.toString() || `media-${Date.now()}-${idx}`,
        url: m.url,
        thumbnailUrl: m.thumbnailUrl || "",
        resourceType: m.resourceType || (m.mimeType?.startsWith("video/") ? "video" : "image"),
        mimeType: m.mimeType || "",
        caption: m.caption || "",
        capturedAt: m.capturedAt || m.timestamp || "",
      }));

    return res.json({
      albumName: memory.title,
      userId: memory.userId,
      memSpaceId: memory.memSpaceId,
      images: mediaList, // Keep property name 'images' for backwards-compatibility with mongo_client.py
      media: mediaList,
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
  const { userId, memSpaceId, memoryId, imageId, url, metadata } = req.body;

  if (!userId || !memoryId || !imageId || !metadata) {
    return res.status(400).json({
      message: "userId, memoryId, imageId, and metadata are required",
    });
  }

  try {
    const update = {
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
    };
    if (memSpaceId) update.memSpaceId = memSpaceId;

    const result = await ImageMetadata.findOneAndUpdate(
      { memoryId, imageId },
      update,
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
  const { status, errorMessage, coverImage, pipelineProgress } = req.body;

  if (!status) {
    return res.status(400).json({ message: "status is required" });
  }

  try {
    const updateData = {
      status,
      processingError: errorMessage !== undefined ? errorMessage : undefined,
    };
    if (coverImage) {
      updateData.coverImage = coverImage;
    }
    if (pipelineProgress && typeof pipelineProgress === "object") {
      updateData.pipelineProgress = {
        ...pipelineProgress,
        updatedAt: new Date(),
      };
    }

    const memory = await Memory.findByIdAndUpdate(
      id,
      updateData,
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

// @desc    Get list of existing processed image IDs for a memory
// @route   GET /api/internal/memories/:id/processed-image-ids
// @access  Service key required
router.get("/memories/:id/processed-image-ids", protectService, async (req, res) => {
  const { id } = req.params;
  try {
    const existingDocs = await ImageMetadata.find({ memoryId: id }).select("imageId");
    const imageIds = existingDocs.map((doc) => doc.imageId);
    return res.json({ memoryId: id, processedImageIds: imageIds });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
