import express from "express";
import Notification from "../models/Notification.js";
import { protect } from "../middleware/auth.js";
import { isMongoConnected, fallbackNotifications } from "../models/fallbackDb.js";

const router = express.Router();

// @desc    Get user notifications
// @route   GET /api/notifications
// @access  Private
router.get("/", protect, async (req, res) => {
  const userId = req.user._id.toString();

  try {
    if (isMongoConnected()) {
      const notifications = await Notification.find({ userId }).sort({ createdAt: -1 });
      return res.json(notifications);
    } else {
      const notifications = fallbackNotifications
        .filter((n) => n.userId === userId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      return res.json(notifications);
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Create a notification
// @route   POST /api/notifications
// @access  Private
router.post("/", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { message, type } = req.body;

  try {
    if (isMongoConnected()) {
      const notification = await Notification.create({
        userId,
        message,
        type: type || "info"
      });
      return res.status(201).json(notification);
    } else {
      const notification = {
        id: `mock-notif-${Date.now()}`,
        userId,
        message,
        type: type || "info",
        read: false,
        createdAt: new Date().toISOString()
      };
      fallbackNotifications.push(notification);
      return res.status(201).json(notification);
    }
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// @desc    Mark notification as read
// @route   PUT /api/notifications/:id/read
// @access  Private
router.put("/:id/read", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    if (isMongoConnected()) {
      const notification = await Notification.findOneAndUpdate(
        { _id: id, userId },
        { read: true },
        { new: true }
      );
      if (!notification) {
        return res.status(404).json({ message: "Notification not found" });
      }
      return res.json(notification);
    } else {
      const index = fallbackNotifications.findIndex((n) => n.id === id && n.userId === userId);
      if (index === -1) {
        return res.status(404).json({ message: "Notification not found" });
      }
      fallbackNotifications[index].read = true;
      return res.json(fallbackNotifications[index]);
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Delete a notification
// @route   DELETE /api/notifications/:id
// @access  Private
router.delete("/:id", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    if (isMongoConnected()) {
      const notification = await Notification.findOneAndDelete({ _id: id, userId });
      if (!notification) {
        return res.status(404).json({ message: "Notification not found" });
      }
      return res.json({ message: "Notification deleted successfully" });
    } else {
      const index = fallbackNotifications.findIndex((n) => n.id === id && n.userId === userId);
      if (index === -1) {
        return res.status(404).json({ message: "Notification not found" });
      }
      fallbackNotifications.splice(index, 1);
      return res.json({ message: "Notification deleted successfully" });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
