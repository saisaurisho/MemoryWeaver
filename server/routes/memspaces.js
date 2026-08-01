import express from "express";
import MemSpace from "../models/MemSpace.js";
import { protect } from "../middleware/auth.js";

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
    const customSpaces = await MemSpace.find({ userId });
    return res.json([...defaultSpaces, ...customSpaces]);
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

  // Protect default spaces from edits
  if (defaultSpaces.some((s) => s.id === id)) {
    return res.status(400).json({ message: "Default memory spaces cannot be modified" });
  }

  try {
    const memSpace = await MemSpace.findOneAndUpdate(
      { _id: id, userId },
      req.body,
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

  if (defaultSpaces.some((s) => s.id === id)) {
    return res.status(400).json({ message: "Default memory spaces cannot be deleted" });
  }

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
      // In case it's a default space, let's return success message representing simulated invite
      if (defaultSpaces.some((s) => s.id === id)) {
        return res.json({
          message: `Simulated invitation email successfully sent to ${email}`,
          memSpace: { id, userId, name: id.charAt(0).toUpperCase() + id.slice(1) + " Space", contributors: [inviteInfo] }
        });
      }
      return res.status(404).json({ message: "Memory space not found" });
    }
    return res.json({ message: `Simulated invitation email successfully sent to ${email}`, memSpace });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
