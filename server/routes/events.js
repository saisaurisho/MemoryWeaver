import express from "express";
import Memory from "../models/Memory.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

// @desc    Get all unique event names for a user
// @route   GET /api/events
// @access  Private
router.get("/", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { memSpaceId } = req.query;

  try {
    const query = { userId };
    if (memSpaceId) {
      query.memSpaceId = memSpaceId;
    }

    // Extract distinct event names from memories
    const memoryEvents = await Memory.distinct("eventName", query);
    const validEvents = (memoryEvents || [])
      .filter((name) => name && typeof name === "string" && name.trim())
      .map((name, idx) => ({ id: `event-${idx}`, name, title: name }));

    return res.json(validEvents);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
