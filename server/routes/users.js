import express from "express";
import mongoose from "mongoose";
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
      .select("name username displayName profilePicture") // never leak email/password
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
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(404).json({ message: "User not found" });
    }

    const targetUser = await User.findById(userId).select(
      "name username displayName profilePicture bio"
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
    let photosCount = 0;
    let places = [];

    if (isFriend) {
      const memories = await Memory.find({
        userId: userId,
        restrictedUsers: { $ne: currentUserId }, // hide if THEY restricted YOU on this one
      })
        .select("title subtitle coverImage coverMimeType media mediaCount dateFormatted location tags isFavorite createdAt")
        .sort({ createdAt: -1 });

      folders = memories.map((m) => ({ ...m.toObject(), id: m._id }));
      photosCount = memories.reduce(
        (sum, m) =>
          sum + ((Array.isArray(m.media) && m.media.length > 0) ? m.media.length : m.mediaCount || 0),
        0
      );
      places = [...new Set(memories.map((m) => m.location).filter(Boolean))];
    }

    return res.json({
      user: targetUser,
      isFriend,
      isSelf,
      folders,
      memories: folders,
      stats: {
        memoriesCount: folders.length,
        foldersCount: folders.length,
        photosCount,
        placesCount: places.length,
        recentMemory: folders.length > 0 ? (folders[0].dateFormatted || folders[0].title) : "—"
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});


export default router;