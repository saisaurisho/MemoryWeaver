import express from "express";
import User from "../models/User.js";
import { protect } from "../middleware/auth.js";
import Friendship from "../models/Friendship.js";
import Memory from "../models/Memory.js";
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


// @desc    Get a user's public profile + folders (if friends)
// @route   GET /api/users/:userId
// @access  Private
router.get("/:userId", protect, async (req, res) => {
  const currentUserId = req.user._id.toString();
  const { userId } = req.params;

  try {
    const targetUser = await User.findById(userId).select(
      "name username displayName profilePicture"
    );
    if (!targetUser) {
      return res.status(404).json({ message: "User not found" });
    }

    // Viewing your own profile counts as full access
    const isSelf = currentUserId === userId;

    const friendship = isSelf
      ? null
      : await Friendship.findOne({
          status: "accepted",
          $or: [
            { requester: currentUserId, recipient: userId },
            { requester: userId, recipient: currentUserId },
          ],
        });

    const isFriend = isSelf || !!friendship;

    let folders = [];
    if (isFriend) {
      const memories = await Memory.find({
        userId: userId,
        restrictedUsers: { $ne: currentUserId }, // hide if THEY restricted YOU on this one
      })
        .select("title subtitle coverImage mediaCount dateFormatted location")
        .sort({ createdAt: -1 });

      folders = memories.map((m) => ({ ...m.toObject(), id: m._id }));
    }

    return res.json({
      user: targetUser,
      isFriend,
      isSelf,
      folders,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});


export default router;