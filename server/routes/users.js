import express from "express";
import User from "../models/User.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

// @desc    Search users by username or name (for adding friends)
// @route   GET /api/users/search?q=
// @access  Private
router.get("/search", protect, async (req, res) => {
  const currentUserId = req.user._id.toString();
  const { q } = req.query;

  if (!q || !q.trim()) {
    return res.json([]);
  }

  const query = q.trim();

  try {
    const users = await User.find({
      _id: { $ne: currentUserId }, // exclude yourself from results
      $or: [
        { username: { $regex: query, $options: "i" } },
        { name: { $regex: query, $options: "i" } },
      ],
    })
      .select("name username displayName profilePicture") // never leak email/password/2FA
      .limit(20);

    return res.json(users);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;