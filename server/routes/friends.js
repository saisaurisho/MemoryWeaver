import express from "express";
import mongoose from "mongoose";
import Friendship from "../models/Friendship.js";
import User from "../models/User.js";
import Memory from "../models/Memory.js";
import { protect } from "../middleware/auth.js";
import Notification from "../models/Notification.js";
import { areFriends } from "../utils/friendship.js";
import { sanitizeErrorMessage } from "../middleware/errorHandler.js";

const router = express.Router();

// @desc    Send a friend request
// @route   POST /api/friends/request/:userId
// @access  Private
router.post("/request/:userId", protect, async (req, res) => {
  const requester = req.user._id.toString();
  const recipient = req.params.userId;

  if (requester === recipient) {
    return res.status(400).json({ message: "You can't friend yourself" });
  }

  if (!mongoose.isValidObjectId(recipient)) {
    return res.status(404).json({ message: "User not found" });
  }

  try {
    const recipientUser = await User.findById(recipient);
    if (!recipientUser) {
      return res.status(404).json({ message: "User not found" });
    }

    // Check if a friendship already exists in either direction
    const existing = await Friendship.findOne({
      $or: [
        { requester, recipient },
        { requester: recipient, recipient: requester },
      ],
    });

    if (existing) {
      if (existing.status === "accepted") {
        return res.status(400).json({ message: "You're already friends" });
      }
      if (existing.status === "pending") {
        return res.status(400).json({ message: "Friend request already pending" });
      }
      // If previously rejected, allow re-requesting by resetting it
      existing.requester = requester;
      existing.recipient = recipient;
      existing.status = "pending";
      await existing.save();

      await Notification.create({
        userId: recipient,
        message: `${req.user.name || req.user.username || "Someone"} sent you a friend request`,
        type: "friend_request",
        friendshipId: existing._id.toString(),
        read: false,
      });

      return res.status(201).json(existing);
    }

    const friendship = await Friendship.create({ requester, recipient, status: "pending" });

    await Notification.create({
      userId: recipient,
      message: `${req.user.name || req.user.username || "Someone"} sent you a friend request`,
      type: "friend_request",
      friendshipId: friendship._id.toString(),
      read: false,
    });

      return res.status(201).json(friendship);
    } catch (error) {
      if (error.name === "CastError") {
        return res.status(404).json({ message: "User not found" });
      }
      console.error("Friend request error:", error);
      res.status(400).json({ message: sanitizeErrorMessage(error, "Failed to send friend request") });
    }
  });

  // @desc    Accept a friend request
  // @route   PUT /api/friends/accept/:friendshipId
  // @access  Private
  router.put("/accept/:friendshipId", protect, async (req, res) => {
    const userId = req.user._id.toString();
    const { friendshipId } = req.params;

    if (!mongoose.isValidObjectId(friendshipId)) {
      return res.status(404).json({ message: "Friend request not found" });
    }

    try {
      const friendship = await Friendship.findById(friendshipId);
      if (!friendship) {
        return res.status(404).json({ message: "Friend request not found" });
      }
      if (friendship.recipient !== userId) {
        return res.status(403).json({ message: "Not authorized to accept this request" });
      }
      if (friendship.status !== "pending") {
        return res.status(400).json({ message: "This request is no longer pending" });
      }

      friendship.status = "accepted";
      await friendship.save();

      // Notify the original requester that their friend request was accepted
      await Notification.create({
        userId: friendship.requester,
        message: `${req.user.displayName || req.user.name || "Someone"} accepted your friend request`,
        type: "system",
        read: false,
      });

      return res.json(friendship);
    } catch (error) {
      if (error.name === "CastError") {
        return res.status(404).json({ message: "Friend request not found" });
      }
      console.error("Accept friend request error:", error);
      res.status(400).json({ message: sanitizeErrorMessage(error, "Failed to accept friend request") });
    }
  });

  // @desc    Reject a friend request
  // @route   PUT /api/friends/reject/:friendshipId
  // @access  Private
  router.put("/reject/:friendshipId", protect, async (req, res) => {
    const userId = req.user._id.toString();
    const { friendshipId } = req.params;

    if (!mongoose.isValidObjectId(friendshipId)) {
      return res.status(404).json({ message: "Friend request not found" });
    }

    try {
      const friendship = await Friendship.findById(friendshipId);
      if (!friendship) {
        return res.status(404).json({ message: "Friend request not found" });
      }
      if (friendship.recipient !== userId) {
        return res.status(403).json({ message: "Not authorized to reject this request" });
      }

      friendship.status = "rejected";
      await friendship.save();
      return res.json(friendship);
    } catch (error) {
      if (error.name === "CastError") {
        return res.status(404).json({ message: "Friend request not found" });
      }
      console.error("Reject friend request error:", error);
      res.status(400).json({ message: sanitizeErrorMessage(error, "Failed to reject friend request") });
    }
  });

  // @desc    Remove/cancel a friendship (works for accepted friends or cancelling your own sent request)
  // @route   DELETE /api/friends/:friendshipId
  // @access  Private
  router.delete("/:friendshipId", protect, async (req, res) => {
    const userId = req.user._id.toString();
    const { friendshipId } = req.params;

    if (!mongoose.isValidObjectId(friendshipId)) {
      return res.status(404).json({ message: "Friendship not found" });
    }

    try {
      const friendship = await Friendship.findById(friendshipId);
      if (!friendship) {
        return res.status(404).json({ message: "Friendship not found" });
      }
      if (friendship.requester !== userId && friendship.recipient !== userId) {
        return res.status(403).json({ message: "Not authorized" });
      }

      await Friendship.findByIdAndDelete(friendshipId);

      // Clean up any pending friend request notifications for this friendship
      await Notification.deleteMany({ friendshipId: friendshipId.toString() }).catch(() => {});

      return res.json({ message: "Friendship removed" });
    } catch (error) {
      if (error.name === "CastError") {
        return res.status(404).json({ message: "Friendship not found" });
      }
      console.error("Remove friendship error:", error);
      res.status(500).json({ message: sanitizeErrorMessage(error, "Failed to remove friendship") });
    }
  });

// @desc    List accepted friends with memory and photo stats
// @route   GET /api/friends
// @access  Private
router.get("/", protect, async (req, res) => {
  const userId = req.user._id.toString();

  try {
    const friendships = await Friendship.find({
      status: "accepted",
      $or: [{ requester: userId }, { recipient: userId }],
    });

    const friendIds = friendships.map((f) =>
      f.requester === userId ? f.recipient : f.requester
    );

    const friends = await User.find({ _id: { $in: friendIds } })
      .select("name username displayName profilePicture bio");

    // Fetch memory stats for all friends in one query (excluding restricted ones)
    const memories = await Memory.find({
      userId: { $in: friendIds },
      restrictedUsers: { $ne: userId },
    })
      .select("userId title dateFormatted media mediaCount createdAt")
      .sort({ createdAt: -1 });

    const statsByFriendId = {};
    for (const fid of friendIds) {
      statsByFriendId[fid] = {
        photosCount: 0,
        albumsCount: 0,
        recentMemory: "",
      };
    }

    for (const m of memories) {
      const fid = m.userId ? m.userId.toString() : null;
      if (!fid || !statsByFriendId[fid]) continue;

      statsByFriendId[fid].albumsCount += 1;
      const count =
        Array.isArray(m.media) && m.media.length > 0
          ? m.media.length
          : m.mediaCount || 0;
      statsByFriendId[fid].photosCount += count;

      if (!statsByFriendId[fid].recentMemory) {
        statsByFriendId[fid].recentMemory =
          m.dateFormatted ||
          (m.createdAt
            ? new Date(m.createdAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
              })
            : m.title || "Recent");
      }
    }

    const result = friends.map((f) => {
      const fid = f._id.toString();
      const stats = statsByFriendId[fid] || {
        photosCount: 0,
        albumsCount: 0,
        recentMemory: "",
      };
      return {
        ...f.toObject(),
        photosCount: stats.photosCount,
        albumsCount: stats.albumsCount,
        recentMemory: stats.recentMemory || "—",
      };
    });

    return res.json(result);
  } catch (error) {
    console.error("Failed to list friends:", error);
    res.status(500).json({ message: sanitizeErrorMessage(error, "Failed to list friends") });
  }
});

// @desc    List pending friend requests (incoming by default, or outgoing if ?type=sent)
// @route   GET /api/friends/requests
// @access  Private
router.get("/requests", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { type } = req.query;

  try {
    const isSent = type === "sent" || type === "outgoing";
    const query = isSent
      ? { requester: userId, status: "pending" }
      : { recipient: userId, status: "pending" };

    const pending = await Friendship.find(query).sort({ createdAt: -1 });
    const targetUserIds = pending.map((f) => isSent ? f.recipient : f.requester);
    const targetUsers = await User.find({ _id: { $in: targetUserIds } })
      .select("name username displayName profilePicture bio");

    const usersById = Object.fromEntries(targetUsers.map((u) => [u._id.toString(), u]));
    const result = pending.map((f) => ({
      friendshipId: f._id,
      user: usersById[isSent ? f.recipient : f.requester],
      createdAt: f.createdAt,
    }));

    return res.json(result);
  } catch (error) {
    console.error("Failed to list friend requests:", error);
    res.status(500).json({ message: sanitizeErrorMessage(error, "Failed to list friend requests") });
  }
});

// @desc    Get friendship status with a specific user (for button state)
// @route   GET /api/friends/status/:userId
// @access  Private
router.get("/status/:userId", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { userId: otherUserId } = req.params;

  if (!mongoose.isValidObjectId(otherUserId)) {
    return res.json({ status: "none" });
  }

  try {
    if (userId === otherUserId) {
      return res.json({ status: "self" });
    }

    const friendship = await Friendship.findOne({
      $or: [
        { requester: userId, recipient: otherUserId },
        { requester: otherUserId, recipient: userId },
      ],
    });

    if (!friendship) {
      return res.json({ status: "none" });
    }

    if (friendship.status === "accepted") {
      return res.json({ status: "accepted", friendshipId: friendship._id });
    }

    if (friendship.status === "pending") {
      const direction = friendship.requester === userId ? "outgoing" : "incoming";
      return res.json({ status: "pending", direction, friendshipId: friendship._id });
    }

    return res.json({ status: "none" });
  } catch (error) {
    console.error("Friend status error:", error);
    res.status(500).json({ message: sanitizeErrorMessage(error, "Failed to check friend status") });
  }
});

// @desc    Get shared memories from all accepted friends accessible to current user
// @route   GET /api/friends/shared-memories
// @access  Private
router.get("/shared-memories", protect, async (req, res) => {
  const userId = req.user._id.toString();

  try {
    const friendships = await Friendship.find({
      status: "accepted",
      $or: [{ requester: userId }, { recipient: userId }],
    });

    const friendIds = friendships.map((f) =>
      f.requester === userId ? f.recipient : f.requester
    );

    if (!friendIds.length) {
      return res.json([]);
    }

    const friends = await User.find({ _id: { $in: friendIds } })
      .select("name username displayName profilePicture");

    const memories = await Memory.find({
      userId: { $in: friendIds },
      restrictedUsers: { $ne: userId },
    })
      .select("title subtitle coverImage coverMimeType media mediaCount dateFormatted location tags isFavorite createdAt userId")
      .sort({ createdAt: -1 });

    const grouped = friends.map((friend) => {
      const fid = friend._id.toString();
      const friendMemories = memories
        .filter((m) => m.userId && m.userId.toString() === fid)
        .map((m) => ({
          _id: m._id.toString(),
          id: m._id.toString(),
          title: m.title || "Untitled Memory",
          subtitle: m.subtitle || "",
          mediaCount: (Array.isArray(m.media) && m.media.length > 0) ? m.media.length : (m.mediaCount || 0),
          coverImage: m.coverImage || (Array.isArray(m.media) && m.media[0]?.url) || null,
          dateFormatted: m.dateFormatted,
          location: m.location,
          createdAt: m.createdAt,
          ownerName: friend.displayName || friend.name || friend.username || "Friend",
          ownerId: fid,
          isFriendMemory: true,
        }));

      return {
        friendId: fid,
        friendName: friend.displayName || friend.name || friend.username || "Friend",
        friendUsername: friend.username || "",
        friendProfilePicture: friend.profilePicture || "",
        memories: friendMemories,
      };
    });

    return res.json(grouped);
  } catch (error) {
    console.error("Failed to get shared memories:", error);
    res.status(500).json({ message: sanitizeErrorMessage(error, "Failed to retrieve shared memories") });
  }
});

// @desc    Get memories for a specific friend accessible to current user
// @route   GET /api/friends/:friendId/memories
// @access  Private
router.get("/:friendId/memories", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { friendId } = req.params;

  if (!mongoose.isValidObjectId(friendId)) {
    return res.status(404).json({ message: "Friend not found" });
  }

  try {
    const isFriend = await areFriends(userId, friendId);
    if (!isFriend) {
      return res.status(403).json({ message: "Not authorized to access memories from this user" });
    }

    const memories = await Memory.find({
      userId: friendId,
      restrictedUsers: { $ne: userId },
    })
      .select("title subtitle coverImage coverMimeType media mediaCount dateFormatted location tags isFavorite createdAt userId")
      .sort({ createdAt: -1 });

    const formatted = memories.map((m) => ({
      _id: m._id.toString(),
      id: m._id.toString(),
      title: m.title || "Untitled Memory",
      subtitle: m.subtitle || "",
      mediaCount: (Array.isArray(m.media) && m.media.length > 0) ? m.media.length : (m.mediaCount || 0),
      coverImage: m.coverImage || (Array.isArray(m.media) && m.media[0]?.url) || null,
      dateFormatted: m.dateFormatted,
      location: m.location,
      createdAt: m.createdAt,
      ownerId: friendId,
      isFriendMemory: true,
    }));

    return res.json(formatted);
  } catch (error) {
    if (error.name === "CastError") {
      return res.status(404).json({ message: "Friend not found" });
    }
    console.error("Failed to get friend memories:", error);
    res.status(500).json({ message: sanitizeErrorMessage(error, "Failed to retrieve friend memories") });
  }
});

export default router;