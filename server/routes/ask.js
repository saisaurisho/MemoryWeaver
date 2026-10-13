import express from "express";
import mongoose from "mongoose";
import MemSpace from "../models/MemSpace.js";
import Document from "../models/Document.js";
import AskConversation from "../models/AskConversation.js";
import AskMessage from "../models/AskMessage.js";
import { protect } from "../middleware/auth.js";
import { retrieveMemoryContext } from "../services/unifiedRetrieval.js";
import { buildUnifiedContext } from "../services/memoryContext.js";
import { generateGroundedAnswer, refineQuery } from "../services/llmProvider.js";
import { resolveTargetContext } from "../services/targetResolver.js";
import {
  generateConversationTitle,
  buildConversationContext,
  resolveContextualQuery,
} from "../services/conversationContext.js";
import { signMediaItem, isCloudinaryUrl } from "../utils/cloudinarySecurity.js";
import { sanitizeErrorMessage } from "../middleware/errorHandler.js";

const router = express.Router();

/**
 * Shared Ask retrieval pipeline.
 * Coordinates target resolution, query refinement, unified retrieval, and LLM answer generation.
 */
async function executeAskPipeline({
  question,
  userId,
  user,
  memSpaceId,
  documentId = null,
  targetContext = null,
  conversationContext = null,
  limit = 8,
}) {
  let targetDocId = null;
  if (documentId) {
    const docIdStr = documentId.toString();
    const filter = mongoose.isValidObjectId(docIdStr)
      ? { $or: [{ _id: docIdStr }, { mediaId: docIdStr }], userId: userId.toString(), memSpaceId }
      : { mediaId: docIdStr, userId: userId.toString(), memSpaceId };
    const doc = await Document.findOne(filter).select("_id").lean();
    if (!doc) {
      throw { status: 404, message: "Document not found or unauthorized in this MemSpace" };
    }
    targetDocId = doc._id.toString();
  }

  // Target-Aware & Contextual Resolution:
  let effectiveTargetContext = targetContext;
  let effectiveRetrievalQuery = question;
  let inheritedContext = false;

  if (!effectiveTargetContext) {
    try {
      const contextual = await resolveContextualQuery({
        query: question,
        userId: userId.toString(),
        memSpaceId,
        currentUser: user,
        conversationContext,
      });

      if (contextual?.targetContext?.resolved && contextual?.targetContext?.targets?.length > 0) {
        effectiveTargetContext = contextual.targetContext;
      }
      if (contextual?.retrievalQuery) {
        effectiveRetrievalQuery = contextual.retrievalQuery;
      }
      inheritedContext = Boolean(contextual?.inherited);
    } catch (resolverErr) {
      console.warn("[Ask] Auto target resolution failed:", resolverErr.message || resolverErr);
    }
  }

  // Refine query for retrieval
  const refinedQuery = await refineQuery(effectiveRetrievalQuery);
  if (refinedQuery !== effectiveRetrievalQuery) {
    console.log(`[Ask] Query refined: "${effectiveRetrievalQuery}" → "${refinedQuery}"`);
  }

  const retrievalResult = await retrieveMemoryContext({
    userId: userId.toString(),
    memSpaceId,
    query: refinedQuery,
    targetContext: effectiveTargetContext || undefined,
    filters: {
      documentId: targetDocId,
    },
    limit: limit || 8,
  });

  const built = buildUnifiedContext(retrievalResult.results);
  if (!built.hasContext) {
    return {
      status: "no_context",
      answer: "I couldn't find enough information in your memories or documents to answer that.",
      sources: [],
      matchTypes: retrievalResult.matchTypes || [],
      targetContextResult: retrievalResult.targetContextResult || effectiveTargetContext,
      effectiveTargetContext,
      inheritedContext,
    };
  }

  let answer;
  try {
    answer = await generateGroundedAnswer(question, built.context);
  } catch (llmErr) {
    console.warn("[Ask] LLM provider offline/error, returning retrieved context directly:", llmErr.message || llmErr);
    const topSnippets = built.sources
      .map((s) => `- **${s.title || s.documentName || "Memory"}**: ${s.snippet || ""}`)
      .slice(0, 3)
      .join("\n");
    answer = `Here are the relevant memories and sources found for your query:\n\n${topSnippets}\n\n*(Note: LLM synthesis server is currently offline; displaying retrieved memory sources directly.)*`;
  }

  const signedSources = (built.sources || []).map((s) => {
    const copy = { ...s };
    if (copy.imageUrl && isCloudinaryUrl(copy.imageUrl)) {
      copy.imageUrl = signMediaItem({ url: copy.imageUrl, publicId: copy.imageId || copy.id, resourceType: "image" })?.url || copy.imageUrl;
    }
    if (copy.coverImage && isCloudinaryUrl(copy.coverImage)) {
      copy.coverImage = signMediaItem({ url: copy.coverImage, resourceType: "image" })?.url || copy.coverImage;
    }
    return copy;
  });

  return {
    status: "grounded",
    answer,
    sources: signedSources,
    matchTypes: retrievalResult.matchTypes,
    targetContextResult: retrievalResult.targetContextResult || effectiveTargetContext,
    effectiveTargetContext,
    inheritedContext,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// CONVERSATIONS REST ENDPOINTS
// ─────────────────────────────────────────────────────────────────────────────

// @route   GET /api/ask/conversations
// @desc    List all active conversations for the authenticated user and MemSpace
router.get("/conversations", protect, async (req, res) => {
  const memSpaceId = req.query.memSpaceId;
  if (!memSpaceId) {
    return res.status(400).json({ message: "memSpaceId query parameter is required" });
  }

  if (!mongoose.isValidObjectId(memSpaceId)) {
    return res.status(400).json({ message: "Invalid memSpaceId" });
  }

  try {
    // Verify user has access to MemSpace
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

    const conversations = await AskConversation.find({
      userId: req.user._id,
      memSpaceId,
      archived: { $ne: true },
    })
      .sort({ updatedAt: -1 })
      .lean();

    return res.json({ conversations });
  } catch (err) {
    console.error("[Ask API] Failed to fetch conversations:", err.message);
    return res.status(500).json({ message: "Failed to fetch conversations" });
  }
});

// @route   POST /api/ask/conversations
// @desc    Create a new persistent conversation
router.post("/conversations", protect, async (req, res) => {
  const memSpaceId = req.body.memSpaceId;
  const title = req.body.title?.trim() || "New Conversation";

  if (!memSpaceId) {
    return res.status(400).json({ message: "memSpaceId is required" });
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

    const conversation = await AskConversation.create({
      userId: req.user._id,
      memSpaceId,
      title,
      messageCount: 0,
      lastMessageAt: new Date(),
    });

    return res.status(201).json({ conversation });
  } catch (err) {
    console.error("[Ask API] Failed to create conversation:", err.message);
    return res.status(500).json({ message: "Failed to create conversation" });
  }
});

// @route   GET /api/ask/conversations/:conversationId
// @desc    Fetch conversation metadata and all its persisted messages
router.get("/conversations/:conversationId", protect, async (req, res) => {
  const { conversationId } = req.params;

  if (!mongoose.isValidObjectId(conversationId)) {
    return res.status(400).json({ message: "Invalid conversationId" });
  }

  try {
    const conversation = await AskConversation.findOne({
      _id: conversationId,
      userId: req.user._id,
      archived: { $ne: true },
    }).lean();

    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found or unauthorized" });
    }

    // Verify user has access to conversation's MemSpace
    const space = await MemSpace.findOne({
      _id: conversation.memSpaceId,
      $or: [
        { userId: req.user._id.toString() },
        { "contributors.email": req.user.email, "contributors.status": "accepted" },
      ],
    }).select("_id").lean();

    if (!space) {
      return res.status(403).json({ message: "You do not have access to this MemSpace" });
    }

    const messages = await AskMessage.find({
      conversationId,
      userId: req.user._id,
    })
      .sort({ createdAt: 1 })
      .lean();

    const signedMessages = messages.map((msg) => {
      if (!Array.isArray(msg.sources)) return msg;
      return {
        ...msg,
        sources: msg.sources.map((s) => {
          const copy = { ...s };
          if (copy.imageUrl && isCloudinaryUrl(copy.imageUrl)) {
            copy.imageUrl = signMediaItem({ url: copy.imageUrl, publicId: copy.imageId || copy.id, resourceType: "image" })?.url || copy.imageUrl;
          }
          if (copy.coverImage && isCloudinaryUrl(copy.coverImage)) {
            copy.coverImage = signMediaItem({ url: copy.coverImage, resourceType: "image" })?.url || copy.coverImage;
          }
          return copy;
        }),
      };
    });

    return res.json({ conversation, messages: signedMessages });
  } catch (err) {
    console.error("[Ask API] Failed to get conversation:", err.message);
    return res.status(500).json({ message: "Failed to get conversation" });
  }
});

// @route   DELETE /api/ask/conversations/:conversationId
// @desc    Archive / soft delete a conversation
router.delete("/conversations/:conversationId", protect, async (req, res) => {
  const { conversationId } = req.params;

  if (!mongoose.isValidObjectId(conversationId)) {
    return res.status(400).json({ message: "Invalid conversationId" });
  }

  try {
    const conversation = await AskConversation.findOne({
      _id: conversationId,
      userId: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found or unauthorized" });
    }

    conversation.archived = true;
    await conversation.save();

    return res.json({ success: true, message: "Conversation archived successfully", conversationId });
  } catch (err) {
    console.error("[Ask API] Failed to archive conversation:", err.message);
    return res.status(500).json({ message: "Failed to archive conversation" });
  }
});

// @route   POST /api/ask/conversations/:conversationId/messages
// @desc    Send a message to an existing conversation using the Ask pipeline & persist results
router.post("/conversations/:conversationId/messages", protect, async (req, res) => {
  const { conversationId } = req.params;
  const question = req.body.question?.trim();

  if (!question) {
    return res.status(400).json({ message: "question is required" });
  }

  if (!mongoose.isValidObjectId(conversationId)) {
    return res.status(400).json({ message: "Invalid conversationId" });
  }

  try {
    const conversation = await AskConversation.findOne({
      _id: conversationId,
      userId: req.user._id,
      archived: { $ne: true },
    });

    if (!conversation) {
      return res.status(404).json({ message: "Conversation not found or unauthorized" });
    }

    const memSpaceId = conversation.memSpaceId.toString();

    // Verify user has access to conversation's MemSpace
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

    // 1. Fetch recent messages to build compact context
    const recentMessages = await AskMessage.find({
      conversationId,
      userId: req.user._id,
    })
      .sort({ createdAt: -1 })
      .limit(6)
      .lean();

    const chronologicalRecent = recentMessages.reverse();
    const conversationContext = buildConversationContext(chronologicalRecent);

    // 2. Run existing Ask pipeline
    const pipelineResult = await executeAskPipeline({
      question,
      userId: req.user._id,
      user: req.user,
      memSpaceId,
      documentId: req.body.documentId,
      targetContext: req.body.targetContext,
      conversationContext,
      limit: req.body.limit || 8,
    });

    // 3. Persist user message
    const userMessage = await AskMessage.create({
      conversationId: conversation._id,
      userId: req.user._id,
      memSpaceId: conversation.memSpaceId,
      role: "user",
      content: question,
      targetContext: null,
      sources: [],
      metadata: {},
    });

    // 4. Persist assistant message with all returned sources and evidence
    const assistantMessage = await AskMessage.create({
      conversationId: conversation._id,
      userId: req.user._id,
      memSpaceId: conversation.memSpaceId,
      role: "assistant",
      content: pipelineResult.answer,
      targetContext: pipelineResult.targetContextResult || null,
      sources: pipelineResult.sources || [],
      metadata: {
        status: pipelineResult.status,
        matchTypes: pipelineResult.matchTypes || [],
        inheritedContext: pipelineResult.inheritedContext || false,
      },
    });

    // 5. Update conversation title if default or first message
    if (conversation.messageCount === 0 || conversation.title === "New Conversation") {
      const generatedTitle = generateConversationTitle(
        question,
        pipelineResult.targetContextResult || pipelineResult.effectiveTargetContext,
        pipelineResult.sources,
        { conversationContext }
      );
      conversation.title = generatedTitle;
    }

    conversation.messageCount = (conversation.messageCount || 0) + 2;
    conversation.lastMessageAt = new Date();
    await conversation.save();

    return res.json({
      conversation,
      userMessage,
      assistantMessage,
      status: pipelineResult.status,
      answer: pipelineResult.answer,
      sources: pipelineResult.sources,
      targetContextResult: pipelineResult.targetContextResult,
      matchTypes: pipelineResult.matchTypes,
    });
  } catch (err) {
    console.error("[Ask API] Failed to process conversation message:", err.message || err);
    if (err.status) {
      return res.status(err.status).json({ message: sanitizeErrorMessage(err, "Failed to process message") });
    }
    return res.status(503).json({ message: sanitizeErrorMessage(err, "Failed to process message. Please try again.") });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// BACKWARD-COMPATIBLE ONE-SHOT ASK ENDPOINT
// ─────────────────────────────────────────────────────────────────────────────

// @route   POST /api/ask
// @desc    Direct non-persistent memory query (stateless backward-compatible)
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

    const pipelineResult = await executeAskPipeline({
      question,
      userId: req.user._id,
      user: req.user,
      memSpaceId,
      documentId: req.body.documentId,
      targetContext: req.body.targetContext,
      conversationContext: null,
      limit: req.body.limit || 8,
    });

    return res.json({
      status: pipelineResult.status,
      answer: pipelineResult.answer,
      sources: pipelineResult.sources,
      matchTypes: pipelineResult.matchTypes,
      targetContextResult: pipelineResult.targetContextResult,
    });
  } catch (err) {
    console.warn("[Ask] Processing error:", err.message || err);
    if (err.status) {
      return res.status(err.status).json({ message: sanitizeErrorMessage(err, "Failed to process request") });
    }
    return res.status(503).json({ message: sanitizeErrorMessage(err, "Memory-grounded answers are currently unavailable. Please try again.") });
  }
});

export default router;
