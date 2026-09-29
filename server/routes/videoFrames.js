/**
 * Video Frames API Routes  (READ-ONLY from Node)
 *
 * Data is written DIRECTLY to MongoDB by the Python Celery worker via PyMongo.
 * Node only serves read endpoints so the frontend can browse frame metadata.
 *
 * GET  /api/video-frames?albumId=&memSpaceId=           → list all VideoFrames docs for an album
 * GET  /api/video-frames/by-video/:videoId              → VideoFrames doc by videoId
 * GET  /api/video-frames/:videoFramesId/frames          → paginated FrameMetadata for a video
 * GET  /api/video-frames/:videoFramesId/frames/:frameId → single FrameMetadata detail
 */

import express from "express";
import mongoose from "mongoose";
import { protect } from "../middleware/auth.js";
import VideoFrames from "../models/VideoFrames.js";
import FrameMetadata from "../models/FrameMetadata.js";
import MemSpace from "../models/MemSpace.js";

const router = express.Router();

// ─── Auth helper ──────────────────────────────────────────────────────────────
async function checkMemSpaceAccess(memSpaceId, user) {
  const space = await MemSpace.findOne({
    _id: memSpaceId,
    $or: [
      { userId: user._id.toString() },
      { "contributors.email": user.email, "contributors.status": "accepted" },
    ],
  })
    .select("_id")
    .lean();
  return !!space;
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/video-frames?albumId=&memSpaceId=
// ─────────────────────────────────────────────────────────────────────────────
router.get("/", protect, async (req, res) => {
  const { albumId, memSpaceId } = req.query;

  if (!albumId || !memSpaceId) {
    return res.status(400).json({ message: "albumId and memSpaceId are required" });
  }
  if (!mongoose.isValidObjectId(albumId) || !mongoose.isValidObjectId(memSpaceId)) {
    return res.status(400).json({ message: "Invalid albumId or memSpaceId" });
  }

  const hasAccess = await checkMemSpaceAccess(memSpaceId, req.user);
  if (!hasAccess) return res.status(403).json({ message: "Access denied" });

  try {
    const docs = await VideoFrames.find({ albumId, memSpaceId })
      .select("-frameMetadataIds -spatialMovements -spatialRelationships -trackedPersons")
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ videoFrames: docs, count: docs.length });
  } catch (err) {
    console.error("[VideoFrames] List error:", err.message);
    return res.status(500).json({ message: "Failed to fetch video frames" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/video-frames/by-video/:videoId
// ─────────────────────────────────────────────────────────────────────────────
router.get("/by-video/:videoId", protect, async (req, res) => {
  const { videoId } = req.params;
  const { memSpaceId } = req.query;

  if (memSpaceId && !mongoose.isValidObjectId(memSpaceId)) {
    return res.status(400).json({ message: "Invalid memSpaceId" });
  }

  try {
    const filter = { videoId, userId: req.user._id.toString() };
    if (memSpaceId) filter.memSpaceId = memSpaceId;

    const doc = await VideoFrames.findOne(filter).select("-frameMetadataIds").lean();
    if (!doc) {
      return res.status(404).json({ message: "No video frame data found for this video" });
    }
    return res.json({ videoFrames: doc });
  } catch (err) {
    console.error("[VideoFrames] by-video error:", err.message);
    return res.status(500).json({ message: "Failed to fetch video frame data" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/video-frames/:videoFramesId/frames?page=1&limit=20&sort=asc
// ─────────────────────────────────────────────────────────────────────────────
router.get("/:videoFramesId/frames", protect, async (req, res) => {
  const { videoFramesId } = req.params;
  const page  = Math.max(1,   parseInt(req.query.page)  || 1);
  const limit = Math.min(100, parseInt(req.query.limit) || 20);
  const skip  = (page - 1) * limit;
  const sort  = req.query.sort === "desc" ? -1 : 1;

  if (!mongoose.isValidObjectId(videoFramesId)) {
    return res.status(400).json({ message: "Invalid videoFramesId" });
  }

  try {
    const vf = await VideoFrames.findOne({
      _id: videoFramesId,
      userId: req.user._id.toString(),
    }).select("_id").lean();

    if (!vf) return res.status(403).json({ message: "Access denied or not found" });

    const [frames, total] = await Promise.all([
      FrameMetadata.find({ videoFramesId })
        .select("-faces.embedding")
        .sort({ frameNumber: sort })
        .skip(skip)
        .limit(limit)
        .lean(),
      FrameMetadata.countDocuments({ videoFramesId }),
    ]);

    return res.json({
      frames,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    console.error("[VideoFrames] frames list error:", err.message);
    return res.status(500).json({ message: "Failed to fetch frames" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/video-frames/:videoFramesId/frames/:frameId
// ─────────────────────────────────────────────────────────────────────────────
router.get("/:videoFramesId/frames/:frameId", protect, async (req, res) => {
  const { videoFramesId, frameId } = req.params;

  if (!mongoose.isValidObjectId(videoFramesId) || !mongoose.isValidObjectId(frameId)) {
    return res.status(400).json({ message: "Invalid ID" });
  }

  try {
    const vf = await VideoFrames.findOne({
      _id: videoFramesId,
      userId: req.user._id.toString(),
    }).select("_id").lean();

    if (!vf) return res.status(403).json({ message: "Access denied or not found" });

    const frame = await FrameMetadata.findOne({ _id: frameId, videoFramesId }).lean();
    if (!frame) return res.status(404).json({ message: "Frame not found" });

    return res.json({ frame });
  } catch (err) {
    console.error("[VideoFrames] frame detail error:", err.message);
    return res.status(500).json({ message: "Failed to fetch frame" });
  }
});

export default router;
