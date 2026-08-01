import express from "express";
import Memory from "../models/Memory.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

// @desc    Get all memories for a user
// @route   GET /api/memories
// @access  Private
router.get("/", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { memSpaceId } = req.query;

  try {
    const query = { userId };
    if (memSpaceId) {
      query.memSpaceId = memSpaceId;
    }
    const memories = await Memory.find(query).sort({ createdAt: -1 });
    return res.json(memories);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Get single memory details
// @route   GET /api/memories/:id
// @access  Private
router.get("/:id", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    const memory = await Memory.findOne({ _id: id, userId });
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }
    return res.json(memory);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Create a new memory
// @route   POST /api/memories
// @access  Private
router.post("/", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const memoryData = { ...req.body, userId };

  try {
    const memory = await Memory.create(memoryData);
    return res.status(201).json(memory);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// @desc    Update a memory
// @route   PUT /api/memories/:id
// @access  Private
router.put("/:id", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    const memory = await Memory.findOneAndUpdate(
      { _id: id, userId },
      req.body,
      { new: true, runValidators: true }
    );
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }
    return res.json(memory);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// @desc    Delete a memory
// @route   DELETE /api/memories/:id
// @access  Private
router.delete("/:id", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    const memory = await Memory.findOneAndDelete({ _id: id, userId });
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }
    return res.json({ message: "Memory deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
