import express from "express";
import mongoose from "mongoose";
import Document from "../models/Document.js";
import MemSpace from "../models/MemSpace.js";
import Memory from "../models/Memory.js";
import { protect } from "../middleware/auth.js";
import { cloudinary } from "../middleware/upload.js";

const router = express.Router();
const STALE_PROCESSING_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes

async function triggerDocumentPipeline(documentId) {
  const triggerUrl = process.env.PYTHON_TRIGGER_URL || "http://127.0.0.1:6001";
  const serviceKey = process.env.SERVICE_API_KEY;
  const response = await fetch(`${triggerUrl}/trigger/document`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(serviceKey ? { "X-Service-Key": serviceKey } : {}),
    },
    body: JSON.stringify({ document_id: documentId.toString() }),
  });
  if (!response.ok) throw new Error(`Document pipeline trigger failed with HTTP ${response.status}`);
}

async function deleteDocumentVectors(documentId) {
  if (!documentId) return false;
  const triggerUrl = process.env.PYTHON_TRIGGER_URL || "http://127.0.0.1:6001";
  const serviceKey = process.env.SERVICE_API_KEY;
  try {
    const response = await fetch(`${triggerUrl}/delete/document`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(serviceKey ? { "X-Service-Key": serviceKey } : {}),
      },
      body: JSON.stringify({ document_id: documentId.toString() }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      console.warn(`[Document Vectors] Deletion returned HTTP ${response.status} for document ${documentId}`);
      return false;
    }
    return true;
  } catch (error) {
    console.warn(`[Document Vectors] Vector deletion unavailable for document ${documentId}:`, error.message);
    return false;
  }
}

async function deleteFromCloudinary(publicId, url = "") {
  if (!publicId) return;

  const isVideo = url && (/\.(mp4|mov|avi|mkv|webm)$/i.test(url) || url.includes("/video/upload/"));
  const isRaw = url && (/\.(pdf|docx|pptx|xlsx|txt|csv|doc|ppt|xls)$/i.test(url) || url.includes("/raw/upload/"));

  let primaryType = "image";
  if (isVideo) primaryType = "video";
  else if (isRaw) primaryType = "raw";

  const fallbackTypes = ["image", "video", "raw"].filter((t) => t !== primaryType);

  try {
    const res = await cloudinary.uploader.destroy(publicId, { resource_type: primaryType });
    if (res && res.result === "not found") {
      for (const fallback of fallbackTypes) {
        const fallbackRes = await cloudinary.uploader.destroy(publicId, { resource_type: fallback });
        if (fallbackRes && fallbackRes.result === "ok") break;
      }
    }
  } catch (err) {
    console.error(`Failed to delete Cloudinary file (${publicId}):`, err.message);
  }
}

router.post("/retrieve", protect, async (req, res) => {
  const { query, memSpaceId, limit, documentId } = req.body;
  if (!query?.trim() || !memSpaceId) return res.status(400).json({ message: "query and memSpaceId are required" });

  try {
    const space = await MemSpace.findOne({ _id: memSpaceId, userId: req.user._id.toString() }).select("_id").lean();
    if (!space) return res.status(403).json({ message: "You do not have access to this MemSpace" });

    let targetDocId = null;
    if (documentId) {
      const docIdStr = documentId.toString();
      const filter = mongoose.isValidObjectId(docIdStr)
        ? { $or: [{ _id: docIdStr }, { mediaId: docIdStr }], userId: req.user._id.toString(), memSpaceId }
        : { mediaId: docIdStr, userId: req.user._id.toString(), memSpaceId };
      const doc = await Document.findOne(filter).select("_id").lean();
      if (!doc) return res.status(404).json({ message: "Document not found or unauthorized in this MemSpace" });
      targetDocId = doc._id.toString();
    }

    const triggerUrl = process.env.PYTHON_TRIGGER_URL || "http://127.0.0.1:6001";
    const payload = {
      query: query.trim(),
      user_id: req.user._id.toString(),
      mem_space_id: memSpaceId,
      limit,
    };
    if (targetDocId) payload.document_id = targetDocId;

    const response = await fetch(`${triggerUrl}/retrieve/documents`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(process.env.SERVICE_API_KEY ? { "X-Service-Key": process.env.SERVICE_API_KEY } : {}),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return res.status(503).json({ message: result.message || "Document retrieval is unavailable" });
    return res.json(result);
  } catch (error) {
    return res.status(503).json({ message: "Document retrieval is unavailable" });
  }
});

router.get("/", protect, async (req, res) => {
  const { memSpaceId } = req.query;
  if (!memSpaceId) return res.status(400).json({ message: "memSpaceId is required" });
  try {
    const documents = await Document.find({ userId: req.user._id.toString(), memSpaceId })
      .populate("memoryId", "title")
      .sort({ createdAt: -1 })
      .lean();
    const response = documents.map((document) => ({
      ...document,
      memoryTitle: document.memoryId?.title,
      memoryId: document.memoryId?._id || document.memoryId,
    }));
    return res.json(response);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

router.get("/:id", protect, async (req, res) => {
  try {
    const id = req.params.id;
    const filter = mongoose.isValidObjectId(id)
      ? { $or: [{ _id: id }, { mediaId: id }], userId: req.user._id.toString() }
      : { mediaId: id, userId: req.user._id.toString() };

    const document = await Document.findOne(filter).populate("memoryId", "title").lean();
    if (!document) return res.status(404).json({ message: "Document not found" });
    return res.json({ ...document, memoryTitle: document.memoryId?.title, memoryId: document.memoryId?._id || document.memoryId });
  } catch (error) {
    return res.status(500).json({ message: "Failed to retrieve document" });
  }
});

router.post("/:id/retry", protect, async (req, res) => {
  try {
    const id = req.params.id;
    const filter = mongoose.isValidObjectId(id)
      ? { $or: [{ _id: id }, { mediaId: id }], userId: req.user._id.toString() }
      : { mediaId: id, userId: req.user._id.toString() };

    const existingDoc = await Document.findOne(filter);
    if (!existingDoc) return res.status(404).json({ message: "Document not found" });

    // Validate state eligibility
    const now = Date.now();
    const isFailed = existingDoc.status === "failed";
    const isUploaded = existingDoc.status === "uploaded";
    const isStaleProcessing =
      existingDoc.status === "processing" &&
      now - new Date(existingDoc.updatedAt || existingDoc.createdAt).getTime() >= STALE_PROCESSING_THRESHOLD_MS;

    if (existingDoc.status === "ready") {
      return res.status(409).json({ message: "Document is already processed and ready" });
    }

    if (existingDoc.status === "processing" && !isStaleProcessing) {
      return res.status(409).json({
        message: "Document is currently being processed by an active worker. Please wait.",
      });
    }

    if (!isFailed && !isUploaded && !isStaleProcessing) {
      return res.status(409).json({ message: `Cannot retry document in status '${existingDoc.status}'` });
    }

    // Atomic update to prevent race conditions where two simultaneous retry calls both enqueue tasks
    const staleDate = new Date(now - STALE_PROCESSING_THRESHOLD_MS);
    const atomicFilter = {
      _id: existingDoc._id,
      userId: req.user._id.toString(),
      $or: [
        { status: "failed" },
        { status: "uploaded" },
        { status: "processing", updatedAt: { $lte: staleDate } },
      ],
    };

    const document = await Document.findOneAndUpdate(
      atomicFilter,
      {
        $set: {
          status: "uploaded",
          extractionStatus: "pending",
          normalizationStatus: "pending",
          chunkingStatus: "pending",
          ocrStatus: "pending",
          embeddingStatus: "pending",
          indexStatus: "pending",
        },
        $unset: {
          processingError: "",
        },
      },
      { new: true }
    );

    if (!document) {
      return res.status(409).json({ message: "Document was already retried or updated by another process" });
    }

    try {
      await triggerDocumentPipeline(document._id);
    } catch (error) {
      document.status = "failed";
      document.processingError = "Document pipeline trigger is unavailable";
      await document.save();
      return res.status(503).json({ message: "Document retry is unavailable" });
    }
    return res.status(202).json({ message: "Document retry started", documentId: document._id });
  } catch (error) {
    return res.status(500).json({ message: "Document retry failed" });
  }
});

router.delete("/:id", protect, async (req, res) => {
  try {
    const id = req.params.id;
    const filter = mongoose.isValidObjectId(id)
      ? { $or: [{ _id: id }, { mediaId: id }], userId: req.user._id.toString() }
      : { mediaId: id, userId: req.user._id.toString() };

    const document = await Document.findOneAndDelete(filter);
    if (!document) return res.status(404).json({ message: "Document not found" });

    // 1. Delete vectors from Milvus
    await deleteDocumentVectors(document._id);

    // 2. Delete raw asset from Cloudinary
    if (document.publicId) {
      await deleteFromCloudinary(document.publicId, document.url);
    }

    // 3. Unlink from Memory.media if memory still exists
    if (document.memoryId && document.mediaId) {
      await Memory.updateOne(
        { _id: document.memoryId, userId: req.user._id.toString() },
        { $pull: { media: { id: document.mediaId } } }
      ).catch(() => {});
    }

    return res.json({ message: "Document deleted successfully", documentId: document._id });
  } catch (error) {
    console.error("Document deletion failed:", error);
    return res.status(500).json({ message: error.message || "Failed to delete document" });
  }
});

export default router;
