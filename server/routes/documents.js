import express from "express";
import mongoose from "mongoose";
import path from "path";
import fs from "fs";
import { Readable } from "stream";
import { execFile } from "child_process";
import { promisify } from "util";
import os from "os";
import crypto from "crypto";
import { fileURLToPath } from "url";
import Document from "../models/Document.js";
import MemSpace from "../models/MemSpace.js";
import Memory from "../models/Memory.js";
import { protect } from "../middleware/auth.js";
import { cloudinary } from "../middleware/upload.js";
import { signDocumentRecord, signMediaItem } from "../utils/cloudinarySecurity.js";
import { sanitizeErrorMessage } from "../middleware/errorHandler.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();
const STALE_PROCESSING_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes
const execFileAsync = promisify(execFile);
const PREVIEW_CACHE_DIR = path.resolve(__dirname, "..", ".document-preview-cache");
const OFFICE_EXECUTABLES = process.platform === "win32"
  ? ["soffice.exe", "C:\\Program Files\\LibreOffice\\program\\soffice.exe", "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe"]
  : ["soffice", "libreoffice"];

function previewSourceVersion(document) {
  // preview generation itself updates the document record, so updatedAt cannot
  // participate here or every open would invalidate its own cache. Replacing a
  // stored source changes its storage reference/public id (and normally size).
  return crypto.createHash("sha256").update(`${document.url || ""}:${document.publicId || ""}:${document.size || 0}`).digest("hex");
}

async function findOfficeExecutable() {
  for (const executable of OFFICE_EXECUTABLES) {
    try {
      await execFileAsync(executable, ["--version"], { timeout: 5000, windowsHide: true });
      return executable;
    } catch { /* try the next supported location */ }
  }
  return null;
}

async function readDocumentSource(document) {
  if (document.url?.startsWith("http://") || document.url?.startsWith("https://")) {
    const signedItem = signMediaItem({ url: document.url, publicId: document.publicId, resourceType: "raw" });
    const fetchUrl = signedItem?.url || document.url;
    const response = await fetch(fetchUrl);
    if (!response.ok) throw new Error("Failed to retrieve the source document from storage");
    return Buffer.from(await response.arrayBuffer());
  }
  const uploadsRoot = path.resolve(__dirname, "..", "uploads");
  const localFilePath = path.resolve(uploadsRoot, (document.url || "").replace(/^\/?uploads\/?/, ""));
  if (!localFilePath.startsWith(uploadsRoot) || !fs.existsSync(localFilePath)) throw new Error("Source document file not found");
  return fs.promises.readFile(localFilePath);
}

async function getOrCreatePdfPreview(document) {
  const sourceVersion = previewSourceVersion(document);
  if (document.preview?.status === "ready" && document.preview.sourceVersion === sourceVersion && document.preview.path && fs.existsSync(document.preview.path)) {
    return document.preview.path;
  }

  const office = await findOfficeExecutable();
  if (!office) {
    const error = "LibreOffice is not installed on this server, so a faithful preview cannot be generated.";
    await Document.updateOne({ _id: document._id }, { $set: { preview: { status: "failed", format: "pdf", sourceVersion, error } } });
    const previewError = new Error(error);
    previewError.status = 503;
    throw previewError;
  }

  const extension = path.extname(document.name || "").toLowerCase() || ".bin";
  const workDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "memoryweaver-preview-"));
  try {
    const inputPath = path.join(workDir, `source${extension}`);
    await fs.promises.writeFile(inputPath, await readDocumentSource(document));
    await execFileAsync(office, ["--headless", "--convert-to", "pdf", "--outdir", workDir, inputPath], { timeout: 120000, windowsHide: true });
    const outputPath = path.join(workDir, "source.pdf");
    if (!fs.existsSync(outputPath)) throw new Error("LibreOffice did not produce a PDF preview");
    await fs.promises.mkdir(PREVIEW_CACHE_DIR, { recursive: true });
    const cachePath = path.join(PREVIEW_CACHE_DIR, `${document._id}-${sourceVersion}.pdf`);
    await fs.promises.copyFile(outputPath, cachePath);
    await Document.updateOne({ _id: document._id }, { $set: { preview: { status: "ready", format: "pdf", path: cachePath, generatedAt: new Date(), sourceVersion } } });
    return cachePath;
  } catch (error) {
    await Document.updateOne({ _id: document._id }, { $set: { preview: { status: "failed", format: "pdf", sourceVersion, error: error.message } } });
    throw error;
  } finally {
    await fs.promises.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function findAuthorizedDocument(req) {
  const id = req.params.id;
  const { memSpaceId } = req.query;
  const filter = mongoose.isValidObjectId(id)
    ? { $or: [{ _id: id }, { mediaId: id }], userId: req.user._id.toString() }
    : { mediaId: id, userId: req.user._id.toString() };
  const document = await Document.findOne(filter);
  if (!document) return { status: 404, message: "Document not found" };
  if (memSpaceId && document.memSpaceId !== memSpaceId.toString()) return { status: 403, message: "Document does not belong to the specified MemSpace" };
  const space = await MemSpace.findOne({ _id: document.memSpaceId, userId: req.user._id.toString() }).select("_id").lean();
  if (!space) return { status: 403, message: "You do not have access to this document's MemSpace" };
  return { document };
}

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

  const isVideo = url && (/\.(mp4|mov|avi|mkv|webm)$/i.test(url) || url.includes("/video/"));
  const isRaw = url && (/\.(pdf|docx|pptx|xlsx|txt|csv|doc|ppt|xls)$/i.test(url) || url.includes("/raw/"));

  let primaryType = "image";
  if (isVideo) primaryType = "video";
  else if (isRaw) primaryType = "raw";

  const deliveryTypes = url.includes("/authenticated/") ? ["authenticated", "upload"] : ["upload", "authenticated"];
  const resourceTypes = [primaryType, ...["image", "video", "raw"].filter((t) => t !== primaryType)];

  for (const dType of deliveryTypes) {
    for (const rType of resourceTypes) {
      try {
        const res = await cloudinary.uploader.destroy(publicId, { resource_type: rType, type: dType });
        if (res && res.result === "ok") return;
      } catch (err) {
        // Continue to fallback
      }
    }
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
    const response = documents.map((document) =>
      signDocumentRecord({
        ...document,
        memoryTitle: document.memoryId?.title,
        memoryId: document.memoryId?._id || document.memoryId,
      })
    );
    return res.json(response);
  } catch (error) {
    console.error("Failed to list documents:", error);
    return res.status(500).json({ message: sanitizeErrorMessage(error, "Failed to retrieve documents") });
  }
});

router.get("/:id", protect, async (req, res) => {
  try {
    const id = req.params.id;
    const { memSpaceId } = req.query;
    const filter = mongoose.isValidObjectId(id)
      ? { $or: [{ _id: id }, { mediaId: id }], userId: req.user._id.toString() }
      : { mediaId: id, userId: req.user._id.toString() };

    const document = await Document.findOne(filter).populate("memoryId", "title").lean();
    if (!document) return res.status(404).json({ message: "Document not found" });

    if (memSpaceId && document.memSpaceId !== memSpaceId.toString()) {
      return res.status(403).json({ message: "Document does not belong to the specified MemSpace" });
    }

    const space = await MemSpace.findOne({ _id: document.memSpaceId, userId: req.user._id.toString() }).select("_id").lean();
    if (!space) {
      return res.status(403).json({ message: "You do not have access to this document's MemSpace" });
    }

    return res.json(
      signDocumentRecord({
        ...document,
        memoryTitle: document.memoryId?.title,
        memoryId: document.memoryId?._id || document.memoryId,
      })
    );
  } catch (error) {
    return res.status(500).json({ message: "Failed to retrieve document" });
  }
});

// Authenticated visual preview. Office files are converted once and the derived
// PDF is cached locally; it never exposes a storage URL or filesystem path.
router.get("/:id/preview", protect, async (req, res) => {
  try {
    const authorized = await findAuthorizedDocument(req);
    if (!authorized.document) return res.status(authorized.status).json({ message: authorized.message });
    const document = authorized.document;
    const isPdf = document.mimeType?.toLowerCase().includes("pdf") || /\.pdf$/i.test(document.name || "");
    if (isPdf) {
      const bytes = await readDocumentSource(document);
      res.set({ "Content-Type": "application/pdf", "Content-Disposition": "inline", "Cache-Control": "private, no-store" });
      return res.send(bytes);
    }
    if (!/\.(docx?|pptx?|xlsx?)$/i.test(document.name || "")) return res.status(422).json({ message: "This format does not have a page preview" });
    const previewPath = await getOrCreatePdfPreview(document);
    res.set({ "Content-Type": "application/pdf", "Content-Disposition": "inline", "Cache-Control": "private, no-store" });
    return fs.createReadStream(previewPath).pipe(res);
  } catch (error) {
    console.error("Document preview failed:", error.message);
    return res.status(error.status || 500).json({ message: "MemoryWeaver couldn't render this document for preview." });
  }
});

router.get("/:id/file", protect, async (req, res) => {
  try {
    const id = req.params.id;
    const { memSpaceId } = req.query;
    const filter = mongoose.isValidObjectId(id)
      ? { $or: [{ _id: id }, { mediaId: id }], userId: req.user._id.toString() }
      : { mediaId: id, userId: req.user._id.toString() };

    const document = await Document.findOne(filter).lean();
    if (!document) return res.status(404).json({ message: "Document not found" });

    if (memSpaceId && document.memSpaceId !== memSpaceId.toString()) {
      return res.status(403).json({ message: "Document does not belong to the specified MemSpace" });
    }

    const space = await MemSpace.findOne({ _id: document.memSpaceId, userId: req.user._id.toString() }).select("_id").lean();
    if (!space) {
      return res.status(403).json({ message: "You do not have access to this document's MemSpace" });
    }

    if (!document.url) {
      return res.status(404).json({ message: "Document file URL not found" });
    }

    const mimeType = document.mimeType || "application/octet-stream";
    const filename = document.name || "document";

    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(filename)}"`);
    res.setHeader("Cache-Control", "private, no-cache, no-store, must-revalidate");

    if (document.url.startsWith("http://") || document.url.startsWith("https://")) {
      const signedItem = signMediaItem({ url: document.url, publicId: document.publicId, resourceType: "raw" });
      const fetchUrl = signedItem?.url || document.url;
      const fileResponse = await fetch(fetchUrl);
      if (!fileResponse.ok) {
        return res.status(502).json({ message: "Failed to retrieve file from storage provider" });
      }
      const contentLength = fileResponse.headers.get("content-length");
      if (contentLength) {
        res.setHeader("Content-Length", contentLength);
      }
      return Readable.fromWeb(fileResponse.body).pipe(res);
    }

    // Local file fallback
    const uploadsRoot = path.resolve(__dirname, "..", "uploads");
    const relativePath = document.url.replace(/^\/?uploads\/?/, "");
    const localFilePath = path.resolve(uploadsRoot, relativePath);

    if (!localFilePath.startsWith(uploadsRoot) || !fs.existsSync(localFilePath)) {
      return res.status(404).json({ message: "Local file not found" });
    }

    const stat = fs.statSync(localFilePath);
    res.setHeader("Content-Length", stat.size);
    return fs.createReadStream(localFilePath).pipe(res);
  } catch (error) {
    console.error("Document file streaming failed:", error);
    return res.status(500).json({ message: "Failed to stream document file" });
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
    return res.status(500).json({ message: sanitizeErrorMessage(error, "Failed to delete document") });
  }
});

export default router;
