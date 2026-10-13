import express from "express";
import Event from "../models/Event.js";
import Memory from "../models/Memory.js";
import { protect } from "../middleware/auth.js";
import { triggerCeleryTask } from "../services/celeryClient.js";

const router = express.Router();

// @desc    List all detected or created Events for a user
// @route   GET /api/events
// @access  Private
router.get("/", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { memSpaceId, memoryId, includeOrphaned } = req.query;

  try {
    const filter = { userId };
    if (memSpaceId) {
      filter.memSpaceId = memSpaceId;
    }
    if (memoryId) {
      filter.memoryId = memoryId;
    }
    if (includeOrphaned !== "true") {
      filter.orphaned = { $ne: true };
    }

    const events = await Event.find(filter)
      .sort({ dateStart: 1, createdAt: -1 })
      .lean();

    const formattedEvents = events.map((event) => ({
      ...event,
      id: event._id.toString(),
      mediaCount: Array.isArray(event.mediaIds) ? event.mediaIds.length : 0,
    }));

    return res.json(formattedEvents);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

// @desc    Get single Event with populated media items
// @route   GET /api/events/:id
// @access  Private
router.get("/:id", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    const event = await Event.findOne({ _id: id, userId }).lean();
    if (!event) {
      return res.status(404).json({ message: "Event not found" });
    }

    // Populate media items from parent Memory
    let media = [];
    if (event.memoryId && Array.isArray(event.mediaIds) && event.mediaIds.length > 0) {
      const memory = await Memory.findOne({ _id: event.memoryId, userId }).lean();
      if (memory && Array.isArray(memory.media)) {
        const mediaMap = new Map(memory.media.map((m) => [m.id, m]));
        media = event.mediaIds.map((mediaId) => mediaMap.get(mediaId)).filter(Boolean);
      }
    }

    return res.json({
      ...event,
      id: event._id.toString(),
      media,
      mediaCount: media.length,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

// @desc    Create a custom Event manually
// @route   POST /api/events
// @access  Private
router.post("/", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { title, memoryId, memSpaceId, dateStart, dateEnd, location, mediaIds } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ message: "title is required" });
  }
  if (!memoryId) {
    return res.status(400).json({ message: "memoryId is required" });
  }

  try {
    const memory = await Memory.findOne({ _id: memoryId, userId });
    if (!memory) {
      return res.status(404).json({ message: "Target Memory not found" });
    }

    if (memSpaceId && String(memSpaceId) !== String(memory.memSpaceId)) {
      return res.status(403).json({ message: "Event MemSpace must match the parent memory" });
    }
    const availableMediaIds = new Set((memory.media || []).map((item) => String(item.id)));
    const assignedMediaIds = Array.isArray(mediaIds) ? [...new Set(mediaIds.map(String))] : [];
    if (assignedMediaIds.some((mediaId) => !availableMediaIds.has(mediaId))) {
      return res.status(400).json({ message: "Event media must belong to the parent memory" });
    }

    const newEvent = await Event.create({
      userId,
      memSpaceId: memory.memSpaceId || "default",
      memoryId,
      title: title.trim(),
      dateStart: dateStart || null,
      dateEnd: dateEnd || null,
      location: location || "",
      mediaIds: assignedMediaIds,
      manuallyPinnedMediaIds: assignedMediaIds,
      algorithmVersion: "manual",
    });

    if (assignedMediaIds.length > 0) {
      await Memory.updateOne(
        { _id: memoryId, userId },
        { $set: { "media.$[elem].eventId": newEvent._id.toString() } },
        { arrayFilters: [{ "elem.id": { $in: assignedMediaIds } }] }
      );
    }

    // Trigger Neo4j graph resync
    triggerCeleryTask("sync_memory_graph", [memoryId, userId, newEvent.memSpaceId]).catch((err) => {
      console.warn(`[Graph Sync] Failed to enqueue sync after manual event creation for ${newEvent._id}:`, err.message);
    });

    return res.status(201).json({
      ...newEvent.toObject(),
      id: newEvent._id.toString(),
      mediaCount: assignedMediaIds.length,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

// @desc    Update an Event (rename, adjust dates, location, or member media)
// @route   PUT /api/events/:id
// @access  Private
router.put("/:id", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;
  const { title, dateStart, dateEnd, location, mediaIds, manuallyPinnedMediaIds } = req.body;

  try {
    const event = await Event.findOne({ _id: id, userId });
    if (!event) {
      return res.status(404).json({ message: "Event not found" });
    }

    if (typeof title === "string" && title.trim()) {
      event.title = title.trim();
    }
    if (dateStart !== undefined) event.dateStart = dateStart;
    if (dateEnd !== undefined) event.dateEnd = dateEnd;
    if (location !== undefined) event.location = location;
    if (Array.isArray(manuallyPinnedMediaIds)) {
      event.manuallyPinnedMediaIds = manuallyPinnedMediaIds;
    }

    // Synchronize media membership changes if provided
    if (Array.isArray(mediaIds)) {
      const parentMemory = await Memory.findOne({
        _id: event.memoryId,
        userId,
        memSpaceId: event.memSpaceId,
      }).select("media").lean();
      const availableMediaIds = new Set((parentMemory?.media || []).map((item) => String(item.id)));
      if (mediaIds.some((mediaId) => !availableMediaIds.has(String(mediaId)))) {
        return res.status(400).json({ message: "Event media must belong to the parent memory" });
      }
      const oldMediaIds = event.mediaIds || [];
      const newMediaIds = [...new Set(mediaIds.map(String))];
      const removed = oldMediaIds.filter((mid) => !newMediaIds.includes(mid));
      const added = newMediaIds.filter((mid) => !oldMediaIds.includes(mid));

      if (removed.length > 0) {
        await Memory.updateOne(
          { _id: event.memoryId, userId },
          { $set: { "media.$[elem].eventId": null } },
          { arrayFilters: [{ "elem.id": { $in: removed }, "elem.eventId": event._id.toString() }] }
        );
      }
      if (added.length > 0) {
        await Memory.updateOne(
          { _id: event.memoryId, userId },
          { $set: { "media.$[elem].eventId": event._id.toString() } },
          { arrayFilters: [{ "elem.id": { $in: added } }] }
        );
      }
      event.mediaIds = newMediaIds;
    }

    await event.save();

    // Trigger Neo4j graph resync
    triggerCeleryTask("sync_memory_graph", [event.memoryId, userId, event.memSpaceId]).catch((err) => {
      console.warn(`[Graph Sync] Failed to enqueue sync after event update for ${id}:`, err.message);
    });

    return res.json({
      ...event.toObject(),
      id: event._id.toString(),
      mediaCount: event.mediaIds?.length || 0,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

// @desc    Delete an Event and detach its media pointers
// @route   DELETE /api/events/:id
// @access  Private
router.delete("/:id", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    const event = await Event.findOne({ _id: id, userId });
    if (!event) {
      return res.status(404).json({ message: "Event not found" });
    }

    // Unset denormalized eventId on parent memory's media items
    await Memory.updateOne(
      { _id: event.memoryId, userId },
      { $set: { "media.$[elem].eventId": null } },
      { arrayFilters: [{ "elem.eventId": event._id.toString() }] }
    );

    await Event.deleteOne({ _id: id });

    // Clean up Neo4j Event node and re-sync parent memory graph
    triggerCeleryTask("delete_event_graph", [id, userId, event.memSpaceId]).catch((err) => {
      console.warn(`[Graph Cleanup] Failed to enqueue event deletion for ${id}:`, err.message);
    });
    triggerCeleryTask("sync_memory_graph", [event.memoryId, userId, event.memSpaceId]).catch((err) => {
      console.warn(`[Graph Sync] Failed to enqueue memory sync after event deletion for ${id}:`, err.message);
    });

    return res.json({ message: "Event deleted successfully", id });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

export default router;
