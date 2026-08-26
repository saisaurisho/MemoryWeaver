import express from "express";
import Memory from "../models/Memory.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

// @desc    Unified search across memories, places, tags, albums
// @route   GET /api/search
// @access  Private
router.get("/", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { q, memSpaceId } = req.query;

  if (!q) {
    return res.json({ memories: [], places: [], tags: [], people: [] });
  }

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  const queryRegex = new RegExp(escapeRegex(q), "i");

  try {
    // Build memory query with MemSpace filtering if provided
    const memoryQuery = {
      userId,
      $or: [
        { title: queryRegex },
        { subtitle: queryRegex },
        { description: queryRegex },
        { location: queryRegex },
        { tags: queryRegex }
      ]
    };

    // If memSpaceId is provided, filter by it
    if (memSpaceId) {
      memoryQuery.memSpaceId = memSpaceId;
    }

    // Find memories matching search text
    const memories = await Memory.find(memoryQuery).sort({ createdAt: -1 });


    // Extract unique places, tags, and people ids from matched memories
    const places = Array.from(new Set(memories.map(m => m.location).filter(Boolean)));
    const tags = Array.from(new Set(memories.flatMap(m => m.tags).filter(Boolean)));
    const people = Array.from(new Set(memories.flatMap(m => m.peopleIds).filter(Boolean)));

    return res.json({ memories, places, tags, people });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
