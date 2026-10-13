import express from "express";
import MemSpace from "../models/MemSpace.js";
import { protect } from "../middleware/auth.js";
import { areFriends } from "../utils/friendship.js";

const router = express.Router();

// @desc    Get all memory spaces for a user (or an accepted friend)
// @route   GET /api/memspaces
// @access  Private
router.get("/", protect, async (req, res) => {
  const currentUserId = req.user._id.toString();
  const targetUserId = req.query.userId || currentUserId;

  try {
    if (targetUserId !== currentUserId) {
      const friends = await areFriends(currentUserId, targetUserId);
      if (!friends) {
        return res.status(403).json({ message: "Not authorized to view this user's memory spaces" });
      }
    }

    const spaces = await MemSpace.find({ userId: targetUserId }).sort({ createdAt: 1 });
    return res.json(spaces);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Create a custom memory space
// @route   POST /api/memspaces
// @access  Private
router.post("/", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { name, icon, description, tags } = req.body;

  try {
    const memSpace = await MemSpace.create({
      userId,
      name,
      icon: icon || "📁",
      description: description || `Custom memory space for ${name}`,
      tags: tags || [name]
    });
    return res.status(201).json(memSpace);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// @desc    Update a memory space
// @route   PUT /api/memspaces/:id
// @access  Private
router.put("/:id", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    const allowedFields = ["name", "description", "icon", "tags", "contributors"];
    const updates = Object.fromEntries(
      allowedFields.filter((field) => Object.hasOwn(req.body, field)).map((field) => [field, req.body[field]])
    );
    const memSpace = await MemSpace.findOneAndUpdate(
      { _id: id, userId },
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!memSpace) {
      return res.status(404).json({ message: "Memory space not found" });
    }
    return res.json(memSpace);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// @desc    Delete a memory space
// @route   DELETE /api/memspaces/:id
// @access  Private
router.delete("/:id", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    const memSpace = await MemSpace.findOneAndDelete({ _id: id, userId });
    if (!memSpace) {
      return res.status(404).json({ message: "Memory space not found" });
    }
    return res.json({ message: "Memory space deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Invite contributor to memory space / send request access email simulated
// @route   POST /api/memspaces/:id/invite
// @access  Private
router.post("/:id/invite", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;
  const { email, role } = req.body;

  if (!email) {
    return res.status(400).json({ message: "Email is required to invite contributor" });
  }

  try {
    const inviteInfo = { email, role: role || "viewer", status: "pending" };

    const memSpace = await MemSpace.findOneAndUpdate(
      { _id: id, userId },
      { $push: { contributors: inviteInfo } },
      { new: true }
    );
    if (!memSpace) {
      return res.status(404).json({ message: "Memory space not found" });
    }
    return res.json({ message: `Simulated invitation email successfully sent to ${email}`, memSpace });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Merge memory spaces
// @route   POST /api/memspaces/merge
// @access  Private
router.post("/merge", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { sourceId, targetId } = req.body;

  if (!sourceId || !targetId) {
    return res.status(400).json({ message: "Both sourceId and targetId are required" });
  }

  if (sourceId === targetId) {
    return res.status(400).json({ message: "Source and target spaces must be different" });
  }

  try {
    // Verify both spaces belong to the user
    const sourceSpace = await MemSpace.findOne({ _id: sourceId, userId });
    const targetSpace = await MemSpace.findOne({ _id: targetId, userId });

    if (!sourceSpace) {
      return res.status(404).json({ message: "Source space not found" });
    }

    if (!targetSpace) {
      return res.status(404).json({ message: "Target space not found" });
    }

    // Import Memory model to update memories
    const Memory = (await import("../models/Memory.js")).default;

    // Update all memories in source space to target space
    const updateResult = await Memory.updateMany(
      { userId, memSpaceId: sourceId },
      { memSpaceId: targetId }
    );

    // Delete source space
    await MemSpace.findOneAndDelete({ _id: sourceId, userId });

    return res.json({
      message: "Memory spaces merged successfully",
      memoriesUpdated: updateResult.modifiedCount
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
