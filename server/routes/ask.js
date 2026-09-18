import express from "express";
import mongoose from "mongoose";
import MemSpace from "../models/MemSpace.js";
import Document from "../models/Document.js";
import { protect } from "../middleware/auth.js";
import { buildDocumentContext } from "../services/documentContext.js";
import { generateGroundedAnswer } from "../services/llmProvider.js";

const router = express.Router();

async function retrieveDocuments(query, userId, memSpaceId, limit, documentId = null) {
  const triggerUrl = process.env.PYTHON_TRIGGER_URL || "http://127.0.0.1:6001";
  const payload = {
    query,
    user_id: userId,
    mem_space_id: memSpaceId,
    limit,
  };
  if (documentId) {
    payload.document_id = documentId.toString();
  }
  const response = await fetch(`${triggerUrl}/retrieve/documents`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(process.env.SERVICE_API_KEY ? { "X-Service-Key": process.env.SERVICE_API_KEY } : {}),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error("Document retrieval unavailable");
  const data = await response.json();
  return data.results || [];
}

router.post("/", protect, async (req, res) => {
  const question = req.body.question?.trim();
  const memSpaceId = req.body.memSpaceId;
  if (!question || !memSpaceId) return res.status(400).json({ message: "question and memSpaceId are required" });

  try {
    const space = await MemSpace.findOne({ _id: memSpaceId, userId: req.user._id.toString() }).select("_id").lean();
    if (!space) return res.status(403).json({ message: "You do not have access to this MemSpace" });

    let targetDocId = null;
    if (req.body.documentId) {
      const docIdStr = req.body.documentId.toString();
      const filter = mongoose.isValidObjectId(docIdStr)
        ? { $or: [{ _id: docIdStr }, { mediaId: docIdStr }], userId: req.user._id.toString(), memSpaceId }
        : { mediaId: docIdStr, userId: req.user._id.toString(), memSpaceId };
      const doc = await Document.findOne(filter).select("_id").lean();
      if (!doc) {
        return res.status(404).json({ message: "Document not found or unauthorized in this MemSpace" });
      }
      targetDocId = doc._id.toString();
    }

    const results = await retrieveDocuments(
      question,
      req.user._id.toString(),
      memSpaceId,
      req.body.limit,
      targetDocId
    );

    const built = buildDocumentContext(results);
    if (!built.chunks.length) {
      return res.json({
        status: "no_context",
        answer: "I couldn't find enough information in your documents to answer that.",
        sources: [],
      });
    }

    let answer;
    try {
      answer = await generateGroundedAnswer(question, built.context);
    } catch (llmErr) {
      console.warn("[Ask] LLM provider error:", llmErr.message || llmErr);
      return res.status(503).json({ message: llmErr.message || "LLM provider is currently unavailable" });
    }
    return res.json({ status: "grounded", answer, sources: built.sources });
  } catch (err) {
    console.warn("[Ask] Processing error:", err.message || err);
    return res.status(503).json({ message: err.message || "Document-grounded answers are currently unavailable" });
  }
});

export default router;
