import express from "express";
import Friendship from "../models/Friendship.js";
import User from "../models/User.js";
import { protect } from "../middleware/auth.js";
import Notification from "../models/Notification.js";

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
    res.status(400).json({ message: error.message });
  }
});

// @desc    Accept a friend request
// @route   PUT /api/friends/accept/:friendshipId
// @access  Private
router.put("/accept/:friendshipId", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { friendshipId } = req.params;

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
    return res.json(friendship);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// @desc    Reject a friend request
// @route   PUT /api/friends/reject/:friendshipId
// @access  Private
router.put("/reject/:friendshipId", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { friendshipId } = req.params;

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
    res.status(400).json({ message: error.message });
  }
});

// @desc    Remove/cancel a friendship (works for accepted friends or cancelling your own sent request)
// @route   DELETE /api/friends/:friendshipId
// @access  Private
router.delete("/:friendshipId", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { friendshipId } = req.params;

  try {
    const friendship = await Friendship.findById(friendshipId);
    if (!friendship) {
      return res.status(404).json({ message: "Friendship not found" });
    }
    if (friendship.requester !== userId && friendship.recipient !== userId) {
      return res.status(403).json({ message: "Not authorized" });
    }

    await Friendship.findByIdAndDelete(friendshipId);
    return res.json({ message: "Friendship removed" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    List accepted friends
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
      .select("name username displayName profilePicture");

    return res.json(friends);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    List incoming pending friend requests
// @route   GET /api/friends/requests
// @access  Private
router.get("/requests", protect, async (req, res) => {
  const userId = req.user._id.toString();

  try {
    const pending = await Friendship.find({ recipient: userId, status: "pending" });
    const requesterIds = pending.map((f) => f.requester);
    const requesterUsers = await User.find({ _id: { $in: requesterIds } })
      .select("name username displayName profilePicture");

    const usersById = Object.fromEntries(requesterUsers.map((u) => [u._id.toString(), u]));
    const result = pending.map((f) => ({
      friendshipId: f._id,
      user: usersById[f.requester],
    }));

    return res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Get friendship status with a specific user (for button state)
// @route   GET /api/friends/status/:userId
// @access  Private
router.get("/status/:userId", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { userId: otherUserId } = req.params;

  try {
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
    res.status(500).json({ message: error.message });
  }
});

export default router;