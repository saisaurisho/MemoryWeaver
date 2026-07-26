import express from "express";
import Memory from "../models/Memory.js";
import { protect } from "../middleware/auth.js";
import { isMongoConnected, fallbackMemories } from "../models/fallbackDb.js";

const router = express.Router();

// @desc    Unified search across memories, places, tags, albums
// @route   GET /api/search
// @access  Private
router.get("/", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { q } = req.query;

  if (!q) {
    return res.json({ memories: [], places: [], tags: [], people: [] });
  }

  const queryRegex = new RegExp(q, "i");

  try {
    if (isMongoConnected()) {
      // Find memories matching search text
      const memories = await Memory.find({
        userId,
        $or: [
          { title: queryRegex },
          { subtitle: queryRegex },
          { description: queryRegex },
          { location: queryRegex },
          { tags: queryRegex }
        ]
      }).sort({ createdAt: -1 });

      // Extract unique places, tags, and people ids from matched memories
      const places = Array.from(new Set(memories.map(m => m.location).filter(Boolean)));
      const tags = Array.from(new Set(memories.flatMap(m => m.tags).filter(Boolean)));
      const people = Array.from(new Set(memories.flatMap(m => m.peopleIds).filter(Boolean)));

      return res.json({ memories, places, tags, people });
    } else {
      const memories = fallbackMemories.filter(
        (m) =>
          m.userId === userId &&
          (queryRegex.test(m.title) ||
            queryRegex.test(m.subtitle) ||
            queryRegex.test(m.description) ||
            queryRegex.test(m.location) ||
            (m.tags && m.tags.some(t => queryRegex.test(t))))
      );

      const places = Array.from(new Set(memories.map(m => m.location).filter(Boolean)));
      const tags = Array.from(new Set(memories.flatMap(m => m.tags || []).filter(Boolean)));
      const people = Array.from(new Set(memories.flatMap(m => m.peopleIds || []).filter(Boolean)));

      return res.json({ memories, places, tags, people });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
