import express from "express";
import MemSpace from "../models/MemSpace.js";
import { protect } from "../middleware/auth.js";
import { isMongoConnected, fallbackMemSpaces } from "../models/fallbackDb.js";

const router = express.Router();

// Default hardcoded memory spaces that everyone gets access to
const defaultSpaces = [
  { id: "personal", name: "Personal Space", description: "My private memories vault", icon: "🔒", tags: ["personal"] },
  { id: "family", name: "Family Space", description: "Shared family archive", icon: "👨‍👩‍👧‍👦", tags: ["family"] },
  { id: "friends", name: "Friend Crew", description: "College & travel trips", icon: "🥂", tags: ["friends"] },
  { id: "work", name: "Office Portal", description: "Professional milestones", icon: "💼", tags: ["work"] }
];

// @desc    Get all memory spaces for a user
// @route   GET /api/memspaces
// @access  Private
router.get("/", protect, async (req, res) => {
  const userId = req.user._id.toString();

  try {
    if (isMongoConnected()) {
      const customSpaces = await MemSpace.find({ userId });
      return res.json([...defaultSpaces, ...customSpaces]);
    } else {
      const customSpaces = fallbackMemSpaces.filter((s) => s.userId === userId);
      return res.json([...defaultSpaces, ...customSpaces]);
    }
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
    if (isMongoConnected()) {
      const memSpace = await MemSpace.create({
        userId,
        name,
        icon: icon || "📁",
        description: description || `Custom memory space for ${name}`,
        tags: tags || [name]
      });
      return res.status(201).json(memSpace);
    } else {
      const memSpace = {
        id: name.toLowerCase().replace(/\s+/g, "-") + `-${Date.now()}`,
        userId,
        name,
        icon: icon || "📁",
        description: description || `Custom memory space for ${name}`,
        tags: tags || [name]
      };
      fallbackMemSpaces.push(memSpace);
      return res.status(201).json(memSpace);
    }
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

  // Protect default spaces from edits
  if (defaultSpaces.some((s) => s.id === id)) {
    return res.status(400).json({ message: "Default memory spaces cannot be modified" });
  }

  try {
    if (isMongoConnected()) {
      const memSpace = await MemSpace.findOneAndUpdate(
        { _id: id, userId },
        req.body,
        { new: true, runValidators: true }
      );
      if (!memSpace) {
        return res.status(404).json({ message: "Memory space not found" });
      }
      return res.json(memSpace);
    } else {
      const index = fallbackMemSpaces.findIndex((s) => s.id === id && s.userId === userId);
      if (index === -1) {
        return res.status(404).json({ message: "Memory space not found" });
      }
      const updated = {
        ...fallbackMemSpaces[index],
        ...req.body,
      };
      fallbackMemSpaces[index] = updated;
      return res.json(updated);
    }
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

  if (defaultSpaces.some((s) => s.id === id)) {
    return res.status(400).json({ message: "Default memory spaces cannot be deleted" });
  }

  try {
    if (isMongoConnected()) {
      const memSpace = await MemSpace.findOneAndDelete({ _id: id, userId });
      if (!memSpace) {
        return res.status(404).json({ message: "Memory space not found" });
      }
      return res.json({ message: "Memory space deleted successfully" });
    } else {
      const index = fallbackMemSpaces.findIndex((s) => s.id === id && s.userId === userId);
      if (index === -1) {
        return res.status(404).json({ message: "Memory space not found" });
      }
      fallbackMemSpaces.splice(index, 1);
      return res.json({ message: "Memory space deleted successfully" });
    }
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

    if (isMongoConnected()) {
      const memSpace = await MemSpace.findOneAndUpdate(
        { _id: id, userId },
        { $push: { contributors: inviteInfo } },
        { new: true }
      );
      if (!memSpace) {
        return res.status(404).json({ message: "Memory space not found" });
      }
      return res.json({ message: `Simulated invitation email successfully sent to ${email}`, memSpace });
    } else {
      const index = fallbackMemSpaces.findIndex((s) => s.id === id && s.userId === userId);
      if (index === -1) {
        return res.status(404).json({ message: "Memory space not found" });
      }
      if (!fallbackMemSpaces[index].contributors) {
        fallbackMemSpaces[index].contributors = [];
      }
      fallbackMemSpaces[index].contributors.push(inviteInfo);
      return res.json({
        message: `Simulated invitation email successfully sent to ${email}`,
        memSpace: fallbackMemSpaces[index]
      });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
