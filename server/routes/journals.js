import express from "express";
import mongoose from "mongoose";
import Journal from "../models/Journal.js";
import MemSpace from "../models/MemSpace.js";
import Memory from "../models/Memory.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

// @route   GET /api/journals
// @desc    List journals for the authenticated user and MemSpace
router.get("/", protect, async (req, res) => {
  const memSpaceId = req.query.memSpaceId;

  const filter = {
    userId: req.user._id,
  };

  if (memSpaceId) {
    if (!mongoose.isValidObjectId(memSpaceId)) {
      return res.status(400).json({ message: "Invalid memSpaceId" });
    }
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

    filter.memSpaceId = memSpaceId;
  }

  try {
    const journals = await Journal.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    // Populate source memory counts and titles safely (handles missing/deleted memories gracefully)
    const enriched = await Promise.all(
      journals.map(async (j) => {
        const memCount = Array.isArray(j.memoryIds) ? j.memoryIds.length : 0;
        let coverUrl = j.coverMedia?.url || null;

        // If no explicit cover, try to pick up first valid memory's thumbnail/cover
        if (!coverUrl && memCount > 0) {
          try {
            const firstMem = await Memory.findById(j.memoryIds[0])
              .select("coverImage media")
              .lean();
            if (firstMem) {
              coverUrl = firstMem.coverImage || firstMem.media?.[0]?.url || null;
            }
          } catch {
            // Gracefully ignore missing memory
          }
        }

        return {
          ...j,
          memoryCount: memCount,
          coverUrl,
        };
      })
    );

    return res.json({ journals: enriched });
  } catch (err) {
    console.error("[Journals API] Failed to list journals:", err.message);
    return res.status(500).json({ message: "Failed to list journals" });
  }
});

// @route   POST /api/journals
// @desc    Create a new Journal record
router.post("/", protect, async (req, res) => {
  const {
    memSpaceId,
    title,
    description,
    type = "video",
    status = "draft",
    coverMedia,
    memoryIds = [],
    eventIds = [],
    peopleIds = [],
    placeIds = [],
    sourceConversationId = null,
    output = {},
  } = req.body;

  if (!title?.trim() || !memSpaceId) {
    return res.status(400).json({ message: "title and memSpaceId are required" });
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

    const journal = await Journal.create({
      userId: req.user._id,
      memSpaceId,
      title: title.trim(),
      description: description?.trim() || "",
      type,
      status,
      coverMedia: coverMedia || {},
      memoryIds: memoryIds.filter((id) => mongoose.isValidObjectId(id)),
      eventIds: eventIds.filter((id) => mongoose.isValidObjectId(id)),
      peopleIds: peopleIds.filter((id) => mongoose.isValidObjectId(id)),
      placeIds: placeIds.filter((id) => mongoose.isValidObjectId(id)),
      sourceConversationId: mongoose.isValidObjectId(sourceConversationId) ? sourceConversationId : null,
      output: output || {},
    });

    return res.status(201).json({ journal });
  } catch (err) {
    console.error("[Journals API] Failed to create journal:", err.message);
    return res.status(500).json({ message: "Failed to create journal" });
  }
});

// @route   GET /api/journals/:id
// @desc    Get a single journal by ID with source memory metadata
router.get("/:id", protect, async (req, res) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ message: "Invalid journal ID" });
  }

  try {
    const journal = await Journal.findOne({
      _id: id,
      userId: req.user._id,
    }).lean();

    if (!journal) {
      return res.status(404).json({ message: "Journal not found or unauthorized" });
    }

    // Load available source memories (gracefully omitting any that were deleted)
    let sourceMemories = [];
    if (Array.isArray(journal.memoryIds) && journal.memoryIds.length > 0) {
      sourceMemories = await Memory.find({
        _id: { $in: journal.memoryIds },
      })
        .select("_id title coverImage media date location tags")
        .lean();
    }

    return res.json({
      journal: {
        ...journal,
        sourceMemories,
        memoryCount: sourceMemories.length,
      },
    });
  } catch (err) {
    console.error("[Journals API] Failed to get journal:", err.message);
    return res.status(500).json({ message: "Failed to get journal" });
  }
});

// @route   DELETE /api/journals/:id
// @desc    Delete a journal without deleting source memories
router.delete("/:id", protect, async (req, res) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ message: "Invalid journal ID" });
  }

  try {
    const journal = await Journal.findOneAndDelete({
      _id: id,
      userId: req.user._id,
    });

    if (!journal) {
      return res.status(404).json({ message: "Journal not found or unauthorized" });
    }

    return res.json({
      success: true,
      message: "Journal deleted successfully",
      journalId: id,
    });
  } catch (err) {
    console.error("[Journals API] Failed to delete journal:", err.message);
    return res.status(500).json({ message: "Failed to delete journal" });
  }
});

export default router;
