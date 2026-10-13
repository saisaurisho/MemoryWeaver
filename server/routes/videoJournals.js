import express from "express";
import mongoose from "mongoose";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import MemSpace from "../models/MemSpace.js";
import Memory from "../models/Memory.js";
import Journal from "../models/Journal.js";
import AskConversation from "../models/AskConversation.js";
import { protect } from "../middleware/auth.js";
import { areFriends } from "../utils/friendship.js";
import { createSignedVideoStreamUrl, verifySignedVideoStream } from "../utils/videoStream.js";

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
    const space = await MemSpace.findOne({ _id: memSpaceId }).select("userId contributors").lean();

    if (!space) {
      return res.status(403).json({ message: "You do not have access to this MemSpace" });
    }

    const requesterId = req.user._id.toString();
    const requesterRole = (space.contributors || []).find((contributor) =>
      contributor.email === req.user.email && contributor.status === "accepted"
    )?.role;
    if (String(space.userId) !== requesterId && !["editor", "admin"].includes(requesterRole)) {
      return res.status(403).json({ message: "Editor access is required to create a video journal in this MemSpace" });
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
        userId: requesterId,
        memSpaceId: String(memSpaceId),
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

    }

    // Journal sources are Memory documents, never album IDs or image IDs.
    if (req.body.memoryIds !== undefined && !Array.isArray(req.body.memoryIds)) {
      return res.status(400).json({ message: "memoryIds must be an array" });
    }
    let requestedValues = [...(req.body.memoryIds || [])];
    if (req.body.albumIds !== undefined) {
      if (Array.isArray(req.body.albumIds)) requestedValues.push(...req.body.albumIds);
      else if (typeof req.body.albumIds === "string") requestedValues.push(...req.body.albumIds.split(",").map((value) => value.trim()).filter(Boolean));
      else return res.status(400).json({ message: "albumIds must be an array or comma-separated string" });
    }
    if (albumId) requestedValues.push(albumId);
    if (requestedValues.some((value) => !mongoose.isValidObjectId(value))) {
      return res.status(400).json({ message: "One or more source memory IDs are invalid" });
    }
    const requestedMemoryIds = [...new Set([...requestedValues, ...resolvedAlbumIds].map(String))];
    let sourceMemories = requestedMemoryIds.length
      ? await Memory.find({
          _id: { $in: requestedMemoryIds },
        }).select("_id media title userId memSpaceId restrictedUsers").lean()
      : [];
    const journalMemIds = sourceMemories.map((memory) => String(memory._id));
    if (requestedMemoryIds.some((id) => !journalMemIds.includes(id))) {
      return res.status(404).json({ message: "One or more selected memories are unavailable" });
    }
    if (!journalMemIds.length) {
      return res.status(400).json({ message: "Select at least one source memory for this video journal" });
    }
    for (const memory of sourceMemories) {
      if (String(memory.userId) === requesterId) {
        if (String(memory.memSpaceId) !== String(memSpaceId)) {
          return res.status(400).json({ message: "One or more selected memories are unavailable in this MemSpace" });
        }
        continue;
      }
      const sharedSpaceAccess = String(memory.memSpaceId) === String(memSpaceId);
      const isFriend = await areFriends(requesterId, String(memory.userId));
      if ((memory.restrictedUsers || []).map(String).includes(requesterId) || (!sharedSpaceAccess && !isFriend)) {
        return res.status(403).json({ message: "You do not have access to one or more selected memories" });
      }
    }
    if (sourceMemories.some((memory) => !(memory.media || []).some((item) => item?.url || item?.path || item?.thumbnailUrl))) {
      return res.status(400).json({ message: "Selected memories do not contain usable media" });
    }
    const finalAlbumIdArg = journalMemIds.join(",");
    resolvedAlbumTitle = sourceMemories.map((memory) => memory.title).filter(Boolean).join(", ") || null;

    let sourceConversationId = null;
    if (req.body.sourceConversationId) {
      if (!mongoose.isValidObjectId(req.body.sourceConversationId)) {
        return res.status(400).json({ message: "Invalid sourceConversationId" });
      }
      const conversation = await AskConversation.findOne({
        _id: req.body.sourceConversationId,
        userId: req.user._id,
        memSpaceId,
      }).select("_id").lean();
      if (!conversation) return res.status(403).json({ message: "You do not have access to the source conversation" });
      sourceConversationId = conversation._id;
    }

    const allowLowerThreshold = Boolean(req.body.allowLowerThreshold);
    const requestedDuration = Number(req.body.targetDuration || 30);
    if (!Number.isFinite(requestedDuration) || requestedDuration <= 0) {
      return res.status(400).json({ message: "Video duration must be greater than zero" });
    }
    const targetDuration = Math.round(requestedDuration);
    const style = req.body.style || "nostalgic";

    // Persist the canonical source memories before dispatching so every task
    // starts with a durable journal-to-memory relationship.
    const journal = await Journal.create({
      userId: req.user._id,
      memSpaceId,
      title: resolvedAlbumTitle ? `${resolvedAlbumTitle} Video Journal` : (req.body.title || prompt.slice(0, 50)),
      description: `Generated from prompt: "${prompt}"`,
      type: "video",
      status: "generating",
      memoryIds: journalMemIds,
      sourceConversationId,
      output: { duration: null, style },
    });

    // Dispatch through the authenticated Python service so Celery uses its configured broker.
    const triggerUrl = process.env.PYTHON_TRIGGER_URL || "http://127.0.0.1:6001";
    const serviceKey = process.env.SERVICE_API_KEY;
    let taskId;
    try {
      const response = await fetch(`${triggerUrl}/trigger/video-journal`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(serviceKey ? { "X-Service-Key": serviceKey } : {}),
      },
      body: JSON.stringify({
        prompt,
        user_id: req.user._id.toString(),
        mem_space_id: memSpaceId,
        album_id: finalAlbumIdArg,
        allow_lower_threshold: allowLowerThreshold,
        target_duration: targetDuration,
        style,
        memory_ids: journalMemIds,
        memory_refs: sourceMemories.map((memory) => ({
          memory_id: String(memory._id),
          user_id: String(memory.userId),
          mem_space_id: String(memory.memSpaceId),
        })),
      }),
      signal: AbortSignal.timeout(15000),
      });
      const acknowledgement = await response.json().catch(() => ({}));
      if (!response.ok || !acknowledgement.task_id) {
        throw new Error(acknowledgement.detail || acknowledgement.message || `AI trigger returned HTTP ${response.status}`);
      }
      taskId = acknowledgement.task_id;
      await Journal.updateOne({ _id: journal._id, userId: req.user._id }, { $set: { "output.taskId": taskId } });
    } catch (dispatchError) {
      await Journal.updateOne(
        { _id: journal._id, userId: req.user._id },
        { $set: { status: "failed", "output.metadata": { status: "failed", stage: "dispatch", message: dispatchError.message } } }
      ).catch(() => {});
      throw dispatchError;
    }

    return res.status(202).json({
      status: "queued",
      taskId,
      journalId: String(journal._id),
      message: "Your video journal is being created.",
      prompt,
      memSpaceId,
      albumId: finalAlbumIdArg,
      albumIds: resolvedAlbumIds,
      albumTitle: resolvedAlbumTitle,
      memoryIds: journalMemIds,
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
  if (!verifySignedVideoStream(safeFilename, req.query.expires, req.query.signature)) {
    return res.status(401).json({ message: "Video link is invalid or expired" });
  }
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
    const journal = await Journal.findOne({ "output.taskId": taskId, userId: req.user._id }).select("_id status output createdAt").lean();
    if (!journal) return res.status(404).json({ message: "Video journal not found" });

    // If journal has already been marked failed in DB, return failed status immediately
    if (journal.status === "failed") {
      const failMsg = journal.output?.metadata?.message || "Your video journal could not be created. Please try again with different memories.";
      return res.json({
        taskId,
        status: "failed",
        message: failMsg,
      });
    }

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
            { "output.taskId": taskId, userId: req.user._id },
            { status: "failed", "output.metadata": statusJson }
          ).catch(() => {});
          return res.json({
            taskId,
            ...statusJson,
          });
        }
        if (statusJson.status === "failed") {
          await Journal.findOneAndUpdate(
            { "output.taskId": taskId, userId: req.user._id },
            { status: "failed", "output.metadata": statusJson }
          ).catch(() => {});
          return res.json({ taskId, ...statusJson });
        }
        if (statusJson.status === "completed") {
          const videoPath = path.join(videoDir, `video_journal_${taskId}.mp4`);
          const duration = Number(statusJson.video_duration);
          if (!fs.existsSync(videoPath) || fs.statSync(videoPath).size <= 0 || !Number.isFinite(duration) || duration <= 0 || !statusJson.video_stream) {
            const failure = { ...statusJson, status: "failed", message: "The video could not be verified as playable" };
            await Journal.findOneAndUpdate(
              { "output.taskId": taskId, userId: req.user._id },
              { status: "failed", "output.metadata": failure }
            ).catch(() => {});
            return res.json({ taskId, ...failure });
          }
          const fileSize = fs.statSync(videoPath).size;
          const videoUrl = createSignedVideoStreamUrl(taskId, req);
          if (!videoUrl) return res.status(503).json({ message: "Video streaming is not configured" });
          const storedUrl = `/api/video-journals/stream/video_journal_${taskId}.mp4`;
          await Journal.findOneAndUpdate(
            { "output.taskId": taskId, userId: req.user._id },
            { status: "ready", "output.url": storedUrl, "output.fileSize": fileSize, "output.duration": duration, "output.metadata": statusJson }
          ).catch(() => {});
          return res.json({
            taskId,
            ...statusJson,
            video_duration: duration,
            videoUrl,
          });
        }
      } catch (parseErr) {
        // continue to mp4 check
      }
    }

    // 2. Task is still in progress
    return res.json({ status: "queued", taskId });
  } catch (err) {
    console.error("[VideoJournals API] Status check error:", err.message);
    return res.status(500).json({ message: "Failed to check video journal status" });
  }
});

export default router;

