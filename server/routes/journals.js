import express from "express";
import mongoose from "mongoose";
import Journal from "../models/Journal.js";
import MemSpace from "../models/MemSpace.js";
import Memory from "../models/Memory.js";
import Friendship from "../models/Friendship.js";
import Event from "../models/Event.js";
import Person from "../models/Person.js";
import Place from "../models/Place.js";
import AskConversation from "../models/AskConversation.js";
import { protect } from "../middleware/auth.js";
import { createSignedVideoStreamUrl } from "../utils/videoStream.js";

const router = express.Router();

async function canReadMemSpace(user, memSpaceId) {
  if (!memSpaceId) return false;
  const space = await MemSpace.findOne({
    _id: memSpaceId,
    $or: [
      { userId: String(user._id) },
      { "contributors.email": user.email, "contributors.status": "accepted" },
    ],
  }).select("_id").lean();
  return Boolean(space);
}

async function findReadableSourceMemories(user, memSpaceId, memoryIds) {
  const userId = String(user._id);
  const ids = [...new Set((memoryIds || []).map(String))];
  if (!ids.length) return [];

  const memories = await Memory.find({ _id: { $in: ids } }).lean();
  const sharedSpace = await MemSpace.findOne({
    _id: memSpaceId,
    $or: [
      { userId },
      { "contributors.email": user.email, "contributors.status": "accepted" },
    ],
  }).select("_id").lean();
  const ownerIds = [...new Set(memories
    .map((memory) => String(memory.userId))
    .filter((ownerId) => ownerId !== String(userId)))];
  const friendships = ownerIds.length
    ? await Friendship.find({
        status: "accepted",
        $or: [
          { requester: String(userId), recipient: { $in: ownerIds } },
          { recipient: String(userId), requester: { $in: ownerIds } },
        ],
      }).select("requester recipient").lean()
    : [];
  const readableFriendIds = new Set(friendships.map((friendship) =>
    String(friendship.requester) === String(userId)
      ? String(friendship.recipient)
      : String(friendship.requester)
  ));

  return memories.filter((memory) => {
    const ownerId = String(memory.userId);
    if (ownerId === userId) return true;
    if ((memory.restrictedUsers || []).map(String).includes(userId)) return false;
    const friendCanRead = readableFriendIds.has(ownerId);
    const sharedSpaceCanRead = Boolean(sharedSpace) && String(memory.memSpaceId) === String(memSpaceId);
    return friendCanRead || sharedSpaceCanRead;
  });
}

async function validateOwnedReferences(Model, ids, userId, memSpaceId) {
  if (!Array.isArray(ids) || ids.some((id) => !mongoose.isValidObjectId(id))) return false;
  const uniqueIds = [...new Set(ids.map(String))];
  if (!uniqueIds.length) return true;
  const records = await Model.find({
    _id: { $in: uniqueIds },
    userId: String(userId),
    memSpaceId: String(memSpaceId),
  }).select("_id").lean();
  return records.length === uniqueIds.length;
}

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
    const readableJournals = await Promise.all(journals.map(async (journal) =>
      await canReadMemSpace(req.user, journal.memSpaceId) ? journal : null
    ));

    // Populate source memory counts and titles safely (handles missing/deleted memories gracefully)
    const enriched = await Promise.all(
      readableJournals.filter(Boolean).map(async (j) => {
        const sourceMemories = await findReadableSourceMemories(req.user, j.memSpaceId, j.memoryIds);
        const firstMem = sourceMemories[0];
        const memCount = sourceMemories.length;
        const coverUrl = firstMem?.coverImage || firstMem?.media?.[0]?.thumbnailUrl || firstMem?.media?.[0]?.url || null;
        const taskId = j.output?.taskId;
        const output = taskId ? { ...j.output, url: createSignedVideoStreamUrl(taskId, req) } : j.output;

        return {
          ...j,
          memoryIds: sourceMemories.map((memory) => memory._id),
          output,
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
    memoryIds = [],
    eventIds = [],
    peopleIds = [],
    placeIds = [],
    sourceConversationId = null,
  } = req.body;

  if (!title?.trim() || !memSpaceId) {
    return res.status(400).json({ message: "title and memSpaceId are required" });
  }

  if (!mongoose.isValidObjectId(memSpaceId)) {
    return res.status(400).json({ message: "Invalid memSpaceId" });
  }

  try {
    // Verify user has access to MemSpace
    const space = await MemSpace.findOne({ _id: memSpaceId })
      .select("userId contributors")
      .lean();

    if (!space) {
      return res.status(403).json({ message: "You do not have access to this MemSpace" });
    }

    const requesterId = req.user._id.toString();
    const requesterRole = (space.contributors || []).find((contributor) =>
      contributor.email === req.user.email && contributor.status === "accepted"
    )?.role;
    if (String(space.userId) !== requesterId && !["editor", "admin"].includes(requesterRole)) {
      return res.status(403).json({ message: "Editor access is required to create a journal in this MemSpace" });
    }

    if (![memoryIds, eventIds, peopleIds, placeIds].every(Array.isArray)) {
      return res.status(400).json({ message: "Source reference fields must be arrays" });
    }
    if ([...memoryIds, ...eventIds, ...peopleIds, ...placeIds].some((id) => !mongoose.isValidObjectId(id))) {
      return res.status(400).json({ message: "One or more source IDs are invalid" });
    }

    const readableMemories = await findReadableSourceMemories(req.user, memSpaceId, memoryIds);
    if (readableMemories.length !== new Set(memoryIds.map(String)).size) {
      return res.status(403).json({ message: "You do not have access to one or more source memories" });
    }

    const ownedReferencesAreValid = await Promise.all([
      validateOwnedReferences(Event, eventIds, req.user._id, memSpaceId),
      validateOwnedReferences(Person, peopleIds, req.user._id, memSpaceId),
      validateOwnedReferences(Place, placeIds, req.user._id, memSpaceId),
    ]);
    if (ownedReferencesAreValid.some((valid) => !valid)) {
      return res.status(403).json({ message: "You do not have access to one or more source records" });
    }

    let authorizedConversationId = null;
    if (sourceConversationId) {
      if (!mongoose.isValidObjectId(sourceConversationId)) {
        return res.status(400).json({ message: "Invalid sourceConversationId" });
      }
      const conversation = await AskConversation.findOne({
        _id: sourceConversationId,
        userId: req.user._id,
        memSpaceId,
      }).select("_id").lean();
      if (!conversation) return res.status(403).json({ message: "You do not have access to the source conversation" });
      authorizedConversationId = conversation._id;
    }

    const coverMemory = readableMemories[0];
    const coverItem = coverMemory?.media?.[0];
    const safeCoverMedia = coverMemory ? {
      url: coverMemory.coverImage || coverItem?.url || null,
      thumbnail: coverItem?.thumbnailUrl || coverMemory.coverImage || coverItem?.url || null,
      memoryId: coverMemory._id,
    } : {};

    const journal = await Journal.create({
      userId: req.user._id,
      memSpaceId,
      title: title.trim(),
      description: description?.trim() || "",
      type,
      status: "draft",
      coverMedia: safeCoverMedia,
      memoryIds: readableMemories.map((memory) => memory._id),
      eventIds,
      peopleIds,
      placeIds,
      sourceConversationId: authorizedConversationId,
      output: {},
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
    if (!await canReadMemSpace(req.user, journal.memSpaceId)) {
      return res.status(403).json({ message: "You no longer have access to this journal's MemSpace" });
    }

    // Load available source memories (gracefully omitting any that were deleted)
    const sourceMemories = await findReadableSourceMemories(req.user, journal.memSpaceId, journal.memoryIds);
    const taskId = journal.output?.taskId;
    const output = taskId ? { ...journal.output, url: createSignedVideoStreamUrl(taskId, req) } : journal.output;

    return res.json({
      journal: {
        ...journal,
        memoryIds: sourceMemories.map((memory) => memory._id),
        output,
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
