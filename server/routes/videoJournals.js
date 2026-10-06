import express from "express";
import mongoose from "mongoose";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import MemSpace from "../models/MemSpace.js";
import Memory from "../models/Memory.js";
import UniquePics from "../models/UniquePics.js";
import Journal from "../models/Journal.js";
import { protect } from "../middleware/auth.js";
import { triggerCeleryTask } from "../services/celeryClient.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

router.post("/", protect, async (req, res) => {
  const prompt = req.body.prompt?.trim();
  const memSpaceId = req.body.memSpaceId;

  if (!prompt || !memSpaceId) {
    return res.status(400).json({ message: "prompt and memSpaceId are required" });
  }

  if (!mongoose.isValidObjectId(memSpaceId)) {
    return res.status(400).json({ message: "Invalid memSpaceId" });
  }

  try {
    // Authorization check: Verify user has access to MemSpace
    const space = await MemSpace.findOne({
      _id: memSpaceId,
      $or: [
        { userId: req.user._id.toString() },
        { "contributors.email": req.user.email, "contributors.status": "accepted" },
      ],
    }).select("_id").lean();

    if (!space) {
      return res.status(403).json({ message: "You do not have access to this MemSpace" });
    }

    let albumId = req.body.albumId || null;
    let resolvedAlbumTitle = null;

    // Collect all candidate album IDs from request body
    const resolvedAlbumIds = [];
    if (req.body.albumIds) {
      if (Array.isArray(req.body.albumIds)) {
        resolvedAlbumIds.push(...req.body.albumIds.filter(Boolean).map(String));
      } else if (typeof req.body.albumIds === "string") {
        resolvedAlbumIds.push(...req.body.albumIds.split(",").map(s => s.trim()).filter(Boolean));
      }
    }
    if (albumId && !resolvedAlbumIds.includes(String(albumId))) {
      resolvedAlbumIds.push(String(albumId));
    }

    const resolvedAlbumTitles = [];

    // Album Name Resolution: Match prompt against album titles (both Memory and UniquePics)
    if (prompt) {
      const quotedMatches = prompt.match(/['"‘“]([^'”’”]+)['"’”]/g) || [];
      const quotedClean = quotedMatches.map(m => m.replace(/['"‘“'”’”]/g, "").trim().toLowerCase()).filter(Boolean);

      // 1. Check Memory collection
      const memories = await Memory.find({
        $or: [
          { userId: req.user._id.toString() },
          { memSpaceId: memSpaceId }
        ]
      }).select("_id title tags").lean();

      for (const m of memories) {
        if (!m.title?.trim()) continue;
        const cleanTitle = m.title.trim();
        const escaped = cleanTitle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const titleRegex = new RegExp(`(^|\\s|["'‘“])${escaped}(["'’”]|\\s|$)`, "i");
        const isQuotedMatch = quotedClean.includes(cleanTitle.toLowerCase());

        if (isQuotedMatch || titleRegex.test(prompt)) {
          const idStr = m._id.toString();
          if (!resolvedAlbumIds.includes(idStr)) {
            resolvedAlbumIds.push(idStr);
          }
          if (!resolvedAlbumTitles.includes(cleanTitle)) {
            resolvedAlbumTitles.push(cleanTitle);
          }
        }
      }

      // 2. Check UniquePics collection
      const uniqueAlbums = await UniquePics.find({}).select("_id albumName").lean();
      for (const u of uniqueAlbums) {
        if (!u.albumName?.trim()) continue;
        const cleanName = u.albumName.trim();
        const escaped = cleanName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const nameRegex = new RegExp(`(^|\\s|["'‘“])${escaped}(["'’”]|\\s|$)`, "i");
        const isQuotedMatch = quotedClean.includes(cleanName.toLowerCase());

        if (isQuotedMatch || nameRegex.test(prompt)) {
          const idStr = u._id.toString();
          if (!resolvedAlbumIds.includes(idStr)) {
            resolvedAlbumIds.push(idStr);
          }
          if (!resolvedAlbumTitles.includes(cleanName)) {
            resolvedAlbumTitles.push(cleanName);
          }
        }
      }
    }

    const finalAlbumIdArg = resolvedAlbumIds.length > 0 ? resolvedAlbumIds.join(",") : (albumId || null);
    resolvedAlbumTitle = resolvedAlbumTitles.length > 0 ? resolvedAlbumTitles.join(", ") : null;

    const allowLowerThreshold = Boolean(req.body.allowLowerThreshold);
    const targetDuration = req.body.targetDuration ? parseInt(req.body.targetDuration, 10) : 30;
    const style = req.body.style || "nostalgic";

    // Dispatch directly to video_journal_generation queue over RabbitMQ
    const taskId = await triggerCeleryTask(
      "tasks.video_journal_tasks.generate_video_journal",
      [prompt, req.user._id.toString(), memSpaceId, finalAlbumIdArg, allowLowerThreshold, targetDuration, style],
      {},
      "video_journal_generation"
    );

    // Persist Journal record for traceability
    try {
      const journalMemIds = [];
      if (albumId && mongoose.isValidObjectId(albumId)) {
        journalMemIds.push(albumId);
      }
      if (Array.isArray(req.body.memoryIds)) {
        req.body.memoryIds.forEach((id) => {
          if (mongoose.isValidObjectId(id) && !journalMemIds.includes(id)) {
            journalMemIds.push(id);
          }
        });
      }

      await Journal.create({
        userId: req.user._id,
        memSpaceId,
        title: resolvedAlbumTitle ? `${resolvedAlbumTitle} Video Journal` : (req.body.title || prompt.slice(0, 50)),
        description: `Generated from prompt: "${prompt}"`,
        type: "video",
        status: "generating",
        memoryIds: journalMemIds,
        sourceConversationId: req.body.sourceConversationId && mongoose.isValidObjectId(req.body.sourceConversationId) ? req.body.sourceConversationId : null,
        output: {
          taskId,
          duration: targetDuration,
          style,
        },
      });
    } catch (jErr) {
      console.warn("[VideoJournals API] Failed to create journal record:", jErr.message);
    }

    return res.status(202).json({
      status: "queued",
      taskId,
      message: resolvedAlbumTitle
        ? `Video journal creation queued on video_journal_generation for albums: '${resolvedAlbumTitle}'`
        : "Video journal creation task dispatched to video_journal_generation queue",
      prompt,
      memSpaceId,
      albumId: finalAlbumIdArg,
      albumIds: resolvedAlbumIds,
      albumTitle: resolvedAlbumTitle,
    });
  } catch (err) {
    console.error("[VideoJournals API] Task dispatch error:", err.message || err);
    return res.status(500).json({ message: "Failed to dispatch video journal task to queue" });
  }
});

// @route   GET /api/video-journals/stream/:filename
// @desc    Stream MP4 video file with Range header (206 Partial Content) & CORS
router.get("/stream/:filename", (req, res) => {
  const { filename } = req.params;
  const safeFilename = path.basename(filename);
  const videoPath = path.join(__dirname, "../../AI/assets/video_journals", safeFilename);

  if (!fs.existsSync(videoPath)) {
    return res.status(404).send("Video file not found");
  }

  const stat = fs.statSync(videoPath);
  const fileSize = stat.size;
  const rangeHeader = req.headers.range;

  // CORS headers
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Range");
  res.setHeader("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges");
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.setHeader("Content-Type", "video/mp4");

  if (rangeHeader) {
    // Parse Range header: "bytes=start-end"
    const parts = rangeHeader.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    const chunkSize = end - start + 1;

    res.status(206);
    res.setHeader("Content-Range", `bytes ${start}-${end}/${fileSize}`);
    res.setHeader("Content-Length", chunkSize);
    fs.createReadStream(videoPath, { start, end }).pipe(res);
  } else {
    // No range header — stream full file
    res.setHeader("Content-Length", fileSize);
    fs.createReadStream(videoPath).pipe(res);
  }
});

// @route   GET /api/video-journals/:taskId/status
// @desc    Poll video journal task completion status
router.get("/:taskId/status", protect, async (req, res) => {
  const { taskId } = req.params;
  try {
    const videoDir = path.join(__dirname, "../../AI/assets/video_journals");
    const exactPath = path.join(videoDir, `video_journal_${taskId}.mp4`);
    const statusPath = path.join(videoDir, `status_${taskId}.json`);

    const host = req.headers.host || "localhost:5000";
    const protocol = req.protocol || "http";
    const baseUrl = `${protocol}://${host}`;

    // 1. Check if Celery worker wrote a status JSON file (for completed or insufficient_data)
    if (fs.existsSync(statusPath)) {
      try {
        const statusJson = JSON.parse(fs.readFileSync(statusPath, "utf-8"));
        if (statusJson.status === "insufficient_data") {
          await Journal.findOneAndUpdate(
            { "output.taskId": taskId },
            { status: "failed", "output.metadata": statusJson }
          ).catch(() => {});
          return res.json({
            taskId,
            ...statusJson,
          });
        }
        if (statusJson.status === "completed") {
          const videoUrl = `${baseUrl}/api/video-journals/stream/video_journal_${taskId}.mp4`;
          await Journal.findOneAndUpdate(
            { "output.taskId": taskId },
            { status: "ready", "output.url": videoUrl, "output.metadata": statusJson }
          ).catch(() => {});
          return res.json({
            taskId,
            ...statusJson,
            videoUrl,
          });
        }
      } catch (parseErr) {
        // continue to mp4 check
      }
    }

    // 2. Check for exact task output MP4 (and ensure it's not a temporary _raw file)
    if (fs.existsSync(exactPath)) {
      const stats = fs.statSync(exactPath);
      // Ensure file is non-empty and finished rendering
      if (stats.size > 1000) {
        const videoUrl = `${baseUrl}/api/video-journals/stream/video_journal_${taskId}.mp4`;
        await Journal.findOneAndUpdate(
          { "output.taskId": taskId },
          { status: "ready", "output.url": videoUrl, "output.fileSize": stats.size }
        ).catch(() => {});
        return res.json({
          status: "completed",
          taskId,
          videoUrl,
        });
      }
    }

    return res.json({ status: "queued", taskId });
  } catch (err) {
    console.error("[VideoJournals API] Status check error:", err.message);
    return res.json({ status: "queued", taskId });
  }
});

export default router;

