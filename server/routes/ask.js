import express from "express";
import mongoose from "mongoose";
import MemSpace from "../models/MemSpace.js";
import Document from "../models/Document.js";
import { protect } from "../middleware/auth.js";
import { retrieveMemoryContext } from "../services/unifiedRetrieval.js";
import { buildUnifiedContext } from "../services/memoryContext.js";
import { generateGroundedAnswer, refineQuery } from "../services/llmProvider.js";

const router = express.Router();

router.post("/", protect, async (req, res) => {
  const question = req.body.question?.trim();
  const memSpaceId = req.body.memSpaceId;
  if (!question || !memSpaceId) {
    return res.status(400).json({ message: "question and memSpaceId are required" });
  }

  if (!mongoose.isValidObjectId(memSpaceId)) {
    return res.status(400).json({ message: "Invalid memSpaceId" });
  }

  try {
    const space = await MemSpace.findOne({
      _id: memSpaceId,
      $or: [
        { userId: req.user._id.toString() },
        { "contributors.email": req.user.email, "contributors.status": "accepted" },
      ],
    }).select("_id").lean();
    if (!space) {
      return res.status(403).json({ message: "You do not have access to this MemSpace" });
    }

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

    // Refine the query for retrieval (one refinement per request).
    // Falls back to the original question on any error so Ask is never blocked.
    // The original question is preserved for the LLM answer-generation step.
    const retrievalQuery = await refineQuery(question);
    if (retrievalQuery !== question) {
      console.log(`[Ask] Query refined: "${question}" → "${retrievalQuery}"`);
    }

    const retrievalResult = await retrieveMemoryContext({
      userId: req.user._id.toString(),
      memSpaceId,
      query: retrievalQuery,
      filters: {
        documentId: targetDocId,
      },
      limit: req.body.limit || 8,
    });

    const built = buildUnifiedContext(retrievalResult.results);
    if (!built.hasContext) {
      return res.json({
        status: "no_context",
        answer: "I couldn't find enough information in your memories or documents to answer that.",
        sources: [],
      });
    }

    let answer;
    try {
      answer = await generateGroundedAnswer(question, built.context);
    } catch (llmErr) {
      console.warn("[Ask] LLM provider offline/error, returning retrieved context directly:", llmErr.message || llmErr);
      const topSnippets = built.sources.map(s => `- **${s.title || s.documentName || "Memory"}**: ${s.snippet || ""}`).slice(0, 3).join("\n");
      answer = `Here are the relevant memories and sources found for your query:\n\n${topSnippets}\n\n*(Note: LLM synthesis server is currently offline; displaying retrieved memory sources directly.)*`;
    }

    return res.json({
      status: "grounded",
      answer,
      sources: built.sources,
      matchTypes: retrievalResult.matchTypes,
    });

  } catch (err) {
    console.warn("[Ask] Processing error:", err.message || err);
    return res.status(503).json({ message: err.message || "Memory-grounded answers are currently unavailable" });
  }
});

export default router;
