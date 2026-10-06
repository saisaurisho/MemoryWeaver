import express from "express";
import Memory from "../models/Memory.js";
import ImageMetadata from "../models/ImageMetadata.js";
import UniquePics from "../models/UniquePics.js";
import { protect } from "../middleware/auth.js";
import { areFriends, getFriendIds } from "../utils/friendship.js";
import {
  upload,
  cloudinary,
  getAlbumUrlPath,
  uploadBufferToCloudinary,
} from "../middleware/upload.js";
import Document from "../models/Document.js";
import Event from "../models/Event.js";
import Person from "../models/Person.js";
import Place from "../models/Place.js";
import FaceCluster from "../models/FaceCluster.js";
import { getMediaItems, selectBestCoverMedia, countUniqueMediaItems, getMediaKind } from "../utils/media.js";
import { extractMediaMetadata } from "../utils/exif.js";
import { buildTimelineEvents } from "../utils/timeline.js";
import { triggerCeleryTask } from "../services/celeryClient.js";

const router = express.Router();

async function createDocumentRecords(memory, mediaItems, userId) {
  const documentMedia = (mediaItems || []).filter((item) => getMediaKind(item) === "document");
  if (documentMedia.length === 0) return [];

  const operations = documentMedia.map((item) => ({
    updateOne: {
      filter: { memoryId: memory._id, mediaId: item.id },
      update: {
        $setOnInsert: {
          userId,
          memSpaceId: memory.memSpaceId,
          memoryId: memory._id,
          mediaId: item.id,
          name: item.originalname || item.caption || "Document",
          mimeType: item.mimeType || "application/octet-stream",
          size: item.size || 0,
          url: item.url,
          publicId: item.publicId,
          source: item.source === "Google Drive" ? "google_drive" : "local",
          externalFileId: item.sourceMediaId,
          status: "uploaded",
        },
      },
      upsert: true,
    },
  }));

  await Document.bulkWrite(operations, { ordered: false });

  const mediaIds = documentMedia.map((item) => item.id);
  const createdDocs = await Document.find({
    memoryId: memory._id,
    mediaId: { $in: mediaIds },
  }).select("_id mediaId").lean();

  // Populate media.documentId back onto memory.media
  const docMap = new Map(createdDocs.map((doc) => [doc.mediaId, doc._id.toString()]));
  let memoryNeedsSave = false;
  for (const item of memory.media || []) {
    if (item.id && docMap.has(item.id) && !item.documentId) {
      item.documentId = docMap.get(item.id);
      memoryNeedsSave = true;
    }
  }
  if (memoryNeedsSave) {
    await memory.save();
  }

  return createdDocs;
}

async function triggerDocumentPipeline(documentId) {
  const triggerUrl = process.env.PYTHON_TRIGGER_URL || "http://127.0.0.1:6001";
  const serviceKey = process.env.SERVICE_API_KEY;
  const response = await fetch(`${triggerUrl}/trigger/document`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(serviceKey ? { "X-Service-Key": serviceKey } : {}) },
    body: JSON.stringify({ document_id: documentId.toString() }),
  });
  if (!response.ok) throw new Error(`Document pipeline trigger failed with HTTP ${response.status}`);
}

/**
 * Detects video media items from an uploaded media list and dispatches one
 * `process_video_metadata` Celery task per video to `video_metadata_queue`
 * via RabbitMQ. Runs fire-and-forget — never throws to the caller.
 *
 * @param {Object} memory      - Saved Memory mongoose document
 * @param {Array}  mediaItems  - Array of MediaItem objects just uploaded
 */
async function triggerVideoMetadataTasks(memory, mediaItems) {
  const VIDEO_EXTS = /\.(mp4|mov|avi|mkv|webm)$/i;

  const videoItems = (mediaItems || []).filter(
    (item) =>
      item?.url &&
      (item.resourceType === "video" ||
        (item.mimeType || "").startsWith("video/") ||
        VIDEO_EXTS.test(item.url) ||
        VIDEO_EXTS.test(item.originalname || ""))
  );

  if (videoItems.length === 0) return;

  console.log(
    `[VideoMetadata] Dispatching ${videoItems.length} video task(s) for memory '${memory._id}'`
  );

  for (const item of videoItems) {
    const videoItem = {
      id:     item.id,
      url:    item.url,
      source: item.source || "Upload",
    };

    // Args match the Celery task signature:
    // process_video_metadata(self, video_item, memory_id, user_id, mem_space_id, album_title)
    triggerCeleryTask(
      "tasks.video_metadata_tasks.process_video_metadata",
      [
        videoItem,
        memory._id.toString(),
        memory.userId.toString(),
        memory.memSpaceId?.toString() || "",
        memory.title || "",
      ],
      {},
      "video_metadata_queue"
    ).catch((err) => {
      console.warn(
        `[VideoMetadata] RabbitMQ dispatch failed for video ${item.id}: ${err.message}`
      );
    });
  }
}

async function deleteDocumentVectors(documentId) {
  if (!documentId) return false;
  const triggerUrl = process.env.PYTHON_TRIGGER_URL || "http://127.0.0.1:6001";
  const serviceKey = process.env.SERVICE_API_KEY;
  try {
    const response = await fetch(`${triggerUrl}/delete/document`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(serviceKey ? { "X-Service-Key": serviceKey } : {}),
      },
      body: JSON.stringify({ document_id: documentId.toString() }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      console.warn(`[Document Vectors] Deletion returned HTTP ${response.status} for document ${documentId}`);
      return false;
    }
    return true;
  } catch (error) {
    console.warn(`[Document Vectors] Vector deletion unavailable for document ${documentId}:`, error.message);
    return false;
  }
}

async function triggerAiPipeline(memoryId) {
  const triggerUrl = process.env.PYTHON_TRIGGER_URL || "http://127.0.0.1:6001";
  const serviceKey = process.env.SERVICE_API_KEY;
  const response = await fetch(`${triggerUrl}/trigger/album`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(serviceKey ? { "X-Service-Key": serviceKey } : {}),
    },
    body: JSON.stringify({ memory_id: memoryId.toString() }),
  });

  const responseText = await response.text();
  if (!response.ok) {
    let detail = responseText.trim();
    try {
      const payload = JSON.parse(responseText);
      detail = payload?.message || payload?.error || detail;
    } catch {
      // Keep the plain response text when Flask did not return JSON.
    }
    throw new Error(
      `AI trigger returned HTTP ${response.status}${detail ? `: ${detail.slice(0, 500)}` : ""}`
    );
  }

  let payload;
  try {
    payload = JSON.parse(responseText);
  } catch {
    throw new Error("AI trigger returned an invalid acknowledgement");
  }
  if (!payload || payload.memory_id !== memoryId.toString()) {
    throw new Error("AI trigger returned an unexpected acknowledgement");
  }

  return payload;
}

async function cleanupUploadedAssets(assets) {
  await Promise.all(
    assets.map(({ publicId, url }) => deleteFromCloudinary(publicId, url))
  );
}

/**
 * Helper to extract Cloudinary public_id from a MediaItem object or URL string.
 */
function extractCloudinaryPublicId(urlOrItem) {
  if (!urlOrItem) return null;
  if (typeof urlOrItem === "object") {
    if (urlOrItem.publicId) return urlOrItem.publicId;
    urlOrItem = urlOrItem.url;
  }
  if (!urlOrItem || typeof urlOrItem !== "string") return null;
  if (!urlOrItem.includes("cloudinary.com")) return null;

  try {
    const parts = urlOrItem.split("/upload/");
    if (parts.length < 2) return null;
    let pathAfterUpload = parts[1];

    // Strip version prefix if present (e.g. v1690000000/)
    pathAfterUpload = pathAfterUpload.replace(/^v\d+\//, "");

    // Strip query parameters or hash
    pathAfterUpload = pathAfterUpload.split("?")[0].split("#")[0];

    // Strip file extension (.jpg, .png, .mp4, .webp, etc.)
    const lastDotIndex = pathAfterUpload.lastIndexOf(".");
    if (lastDotIndex !== -1) {
      pathAfterUpload = pathAfterUpload.substring(0, lastDotIndex);
    }

    return pathAfterUpload || null;
  } catch (err) {
    return null;
  }
}

/**
 * Helper to safely destroy a file from Cloudinary (handling image, video, and raw document types)
 */
async function deleteFromCloudinary(publicId, url = "") {
  if (!publicId) return;

  const isVideo = url && (/\.(mp4|mov|avi|mkv|webm)$/i.test(url) || url.includes("/video/upload/"));
  const isRaw = url && (/\.(pdf|docx|pptx|xlsx|txt|csv|doc|ppt|xls)$/i.test(url) || url.includes("/raw/upload/"));

  let primaryType = "image";
  if (isVideo) primaryType = "video";
  else if (isRaw) primaryType = "raw";

  const fallbackTypes = ["image", "video", "raw"].filter((t) => t !== primaryType);

  try {
    const res = await cloudinary.uploader.destroy(publicId, { resource_type: primaryType });
    if (res && res.result === "not found") {
      for (const fallback of fallbackTypes) {
        const fallbackRes = await cloudinary.uploader.destroy(publicId, { resource_type: fallback });
        if (fallbackRes && fallbackRes.result === "ok") break;
      }
    }
  } catch (err) {
    console.error(`Failed to delete Cloudinary file (${publicId}):`, err.message);
  }
}

/**
 * Helper to fully remove a Cloudinary folder (assets + derived + the folder itself).
 * Safe to call even if the folder doesn't exist or is already empty.
 */
async function deleteCloudinaryFolder(folder) {
  if (!folder) return;

  for (const rType of ["image", "video", "raw"]) {
    try {
      await cloudinary.api.delete_resources_by_prefix(folder, { resource_type: rType });
    } catch (err) {
      console.error(`Failed to delete ${rType} resources under (${folder}):`, err.message);
    }
  }

  try {
    // Finally remove the now-empty folder itself
    await cloudinary.api.delete_folder(folder);
  } catch (err) {
    // Throws if folder isn't empty (e.g. untracked assets) or doesn't exist — safe to ignore
    console.error(`Failed to delete Cloudinary folder (${folder}):`, err.message);
  }
}

// @desc    Get all memories for a user
// @route   GET /api/memories
// @access  Private
router.get("/", protect, async (req, res) => {
  const currentUserId = req.user._id.toString();
  const targetUserId = req.query.userId || currentUserId;
  const { memSpaceId } = req.query;

  try {
    const query = { userId: targetUserId };
    if (targetUserId !== currentUserId) {
      const friends = await areFriends(currentUserId, targetUserId);
      if (!friends) {
        return res.status(403).json({ message: "Not authorized to view this user's memories" });
      }
      query.restrictedUsers = { $ne: currentUserId };
    }

    if (memSpaceId) {
      query.memSpaceId = memSpaceId;
    }
    const memories = await Memory.find(query).sort({ createdAt: -1 });
    return res.json(memories);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Get single memory details (owner OR non-restricted friend)
// @route   GET /api/memories/:id
// @access  Private
router.get("/:id", protect, async (req, res) => {
  const requesterId = req.user._id.toString();
  const { id } = req.params;

  try {
    const memory = await Memory.findById(id);
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    // Owner always has access
    if (memory.userId === requesterId) {
      return res.json(memory);
    }

    // Not the owner -> must be an accepted friend
    const friends = await areFriends(memory.userId, requesterId);
    if (!friends) {
      return res.status(403).json({ message: "Not authorized to view this memory" });
    }

    // Friend, but check if owner has restricted this specific requester
    if (memory.restrictedUsers.includes(requesterId)) {
      return res.status(403).json({ message: "Access to this memory has been restricted" });
    }

    return res.json(memory);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});


// @desc    Get owner's friends + restriction status for a memory (owner only)
// @route   GET /api/memories/:id/restrictions
// @access  Private
router.get("/:id/restrictions", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    const memory = await Memory.findOne({ _id: id, userId });
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    const friendIds = await getFriendIds(userId);
    // Fetch friend user docs for display (name, avatar) - adjust fields as needed
    const User = (await import("../models/User.js")).default;
    const friends = await User.find({ _id: { $in: friendIds } }).select(
      "name displayName profilePicture"
    );

    const result = friends.map((f) => ({
      _id: f._id,
      name: f.displayName || f.name,
      profilePicture: f.profilePicture,
      restricted: memory.restrictedUsers.includes(f._id.toString()),
    }));

    return res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});


// @desc    Set the restricted friend list for a memory (owner only)
// @route   PATCH /api/memories/:id/restrictions
// @access  Private
router.patch("/:id/restrictions", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;
  const { restrictedUsers } = req.body; // array of userIds

  if (!Array.isArray(restrictedUsers)) {
    return res.status(400).json({ message: "restrictedUsers must be an array" });
  }

  try {
    const memory = await Memory.findOneAndUpdate(
      { _id: id, userId },
      { restrictedUsers },
      { new: true, runValidators: true }
    );
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }
    return res.json(memory);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});
// @desc    Create a new memory (JSON body)
// @route   POST /api/memories
// @access  Private
router.post("/", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { memSpaceId, ...rest } = req.body;

  if (!memSpaceId) {
    return res.status(400).json({ message: "memSpaceId is required" });
  }

  const memoryData = {
    ...rest,
    userId,
    memSpaceId,
    status: (rest.media && rest.media.length > 0) ? "Processing" : (rest.status || "Ready"),
  };

  try {
    const memory = await Memory.create(memoryData);

    if (memory.media && memory.media.length > 0) {
      try {
        await triggerAiPipeline(memory._id);
        memory.status = "Processing";
        memory.pipelineProgress = {
          stage: "processing",
          stageProgress: 10,
          overallProgress: 20,
          message: "Media detected. AI pipeline dispatched.",
          updatedAt: new Date(),
        };
        await memory.save();
      } catch (err) {
        console.error(`[AI Pipeline] Trigger failed for memory ${memory._id}:`, err.message || err);
        memory.status = "Failed";
        memory.processingError = `AI trigger failed: ${(err.message || "Unknown trigger error").slice(0, 500)}`;
        memory.pipelineProgress = {
          stage: "failed",
          failedStage: "processing",
          overallProgress: 20,
          message: `AI service dispatch failed: ${(err.message || "trigger unavailable").slice(0, 200)}`,
          updatedAt: new Date(),
        };
        await memory.save();
      }
    }

    return res.status(201).json(memory);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// @desc    Manually trigger or retry AI pipeline for a memory
// @route   POST /api/memories/:id/trigger
// @access  Private
router.post("/:id/trigger", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    const memory = await Memory.findOne({ _id: id, userId });
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    try {
      await triggerAiPipeline(memory._id);
    } catch (flaskErr) {
      try {
        await triggerCeleryTask("process_album", [memory._id.toString()]);
      } catch (celeryErr) {
        throw new Error(`Failed to dispatch AI trigger via Flask (${flaskErr.message}) and RabbitMQ (${celeryErr.message})`);
      }
    }
    memory.status = "Processing";
    memory.processingError = undefined;
    memory.pipelineProgress = {
      stage: "processing",
      stageProgress: 10,
      overallProgress: 20,
      message: "AI pipeline dispatched.",
      updatedAt: new Date(),
    };
    await memory.save();

    return res.json({ message: "AI pipeline triggered", memory });
  } catch (err) {
    return res.status(500).json({ message: err.message || "Failed to trigger pipeline" });
  }
});

// @desc    Create a new memory WITH uploaded media (device files + Google Photos)
// @route   POST /api/memories/upload
// @access  Private
router.post(
  "/upload",
  protect,
  upload.fields([
    { name: "media", maxCount: 200 },
    { name: "googleMedia", maxCount: 200 },
  ]),
  async (req, res) => {
    const userId = req.user._id.toString();
    const {
      album,
      description,
      keepPrivate,
      memSpaceId,
      tags,
      requestId,
    } = req.body;

    if (!album || !album.trim()) {
      return res.status(400).json({ message: "Album name is required" });
    }

    if (!memSpaceId) {
      return res.status(400).json({ message: "memSpaceId is required" });
    }

    const uploadedAssets = [];
    try {
      // --- Idempotency check -------------------------------------------------
      if (requestId) {
        const existing = await Memory.findOne({ userId, requestId });
        if (existing) {
          return res.status(200).json(existing);
        }
      }

      const deviceFiles = req.files?.media || [];
      const googleFiles = req.files?.googleMedia || [];
      const isPrivate = keepPrivate === "true" || keepPrivate === true;

      const folder = `memoryweaver/${getAlbumUrlPath(userId, album)}`;

      let googleMetadataList = [];
      if (req.body.googleMediaMetadata) {
        try {
          googleMetadataList = JSON.parse(req.body.googleMediaMetadata);
        } catch (err) {
          console.error("Failed to parse googleMediaMetadata:", err);
        }
      }

      // Upload every file's buffer to Cloudinary and build the MediaItem
      // with extracted EXIF metadata and stable IDs
      const uploadAndBuildItem = async (file, idx, source) => {
        // 1. Extract EXIF / GPS / Camera metadata from file buffer
        const exifData = await extractMediaMetadata(file.buffer, file.mimetype, file.originalname);

        // 2. Upload buffer stream to Cloudinary
        const result = await uploadBufferToCloudinary(file, folder);
        if (result.public_id) {
          uploadedAssets.push({ publicId: result.public_id, url: result.secure_url || "" });
        }
        const rawResourceType = result.resource_type || "auto";
        const isAudio = (file.mimetype || "").startsWith("audio/") || [".mp3", ".wav", ".m4a", ".flac", ".aac", ".ogg", ".wma"].some(ext => (file.originalname || "").toLowerCase().endsWith(ext));
        const isVideo = !isAudio && (rawResourceType === "video" || (file.mimetype || "").startsWith("video/"));
        const resourceType = isAudio ? "audio" : (isVideo ? "video" : "image");
        
        // 3. Generate Cloudinary video poster URL using transformation
        let thumbnailUrl = "";
        if (isVideo && result.secure_url) {
          try {
            if (result.secure_url.includes("/video/upload/")) {
              const urlParts = result.secure_url.split("/video/upload/");
              if (urlParts.length === 2) {
                const baseUrl = urlParts[0];
                const pathPart = urlParts[1];
                const pathWithoutVersion = pathPart.replace(/^v\d+\//, "");
                const publicId = pathWithoutVersion.replace(/\.[^.]+$/, "");
                thumbnailUrl = `${baseUrl}/video/upload/so_auto,w_800,h_600,c_fill/${publicId}.jpg`;
              } else {
                thumbnailUrl = result.secure_url.replace(/\.[^.]+$/, ".jpg");
              }
            } else {
              thumbnailUrl = result.secure_url.replace(/\.[^.]+$/, ".jpg");
            }
          } catch (err) {
            console.error("Error generating Cloudinary thumbnail URL:", err);
            thumbnailUrl = result.secure_url.replace(/\.[^.]+$/, ".jpg");
          }
        }
        
        // 4. Determine capturedAt and sourceMediaId
        let googleItem = null;
        if (source.includes("Google Photos") && file.originalname) {
          googleItem = googleMetadataList.find((m) => m.filename === file.originalname);
        }
        
        const capturedAt =
          exifData.capturedAt ||
          googleItem?.creationTime ||
          new Date().toISOString();

        // Track WHERE capturedAt came from and how much to trust it as
        // an absolute instant - see server/utils/exif.js's comment on
        // why a naive EXIF reading must not be presented as if it were
        // as precise as a real UTC instant (Google's creationTime and
        // the upload-time fallback both ARE real instants, unlike EXIF).
        let capturedAtSource = "upload_time";
        let capturedAtPrecision = "utc_instant";
        let timezoneKnown = true;
        if (exifData.capturedAt) {
          capturedAtSource = exifData.capturedAtSource;
          capturedAtPrecision = exifData.capturedAtPrecision;
          timezoneKnown = exifData.timezoneKnown;
        } else if (googleItem?.creationTime) {
          capturedAtSource = "google_photos_creationtime";
        }

        const importedAt = new Date().toISOString();
        
        return {
          id: `media-${Date.now()}-${idx}-${Math.round(Math.random() * 1e6)}`,
          url: result.secure_url,
          thumbnailUrl,
          publicId: result.public_id,
          caption: file.originalname,
          originalname: file.originalname,
          source,
          sourceMediaId: googleItem?.sourceMediaId || googleItem?.id || undefined,
          timestamp: capturedAt,
          capturedAt,
          capturedAtSource,
          capturedAtPrecision,
          timezoneKnown,
          importedAt,
          mimeType: file.mimetype,
          resourceType,
          locationSource: exifData.locationSource || "unknown",
          locationName: "",
          gps: exifData.gps || undefined,
          cameraMake: exifData.cameraMake || undefined,
          cameraModel: exifData.cameraModel || undefined,
        };
      };

      // Batch upload files (3 concurrent streams max) to prevent Cloudinary connection saturation
      const uploadBatch = async (files, sourcePrefix) => {
        const items = [];
        const chunkSize = 3;
        for (let i = 0; i < files.length; i += chunkSize) {
          const chunk = files.slice(i, i + chunkSize);
          const chunkItems = await Promise.all(
            chunk.map((f, idx) => uploadAndBuildItem(f, i + idx, sourcePrefix))
          );
          items.push(...chunkItems);
        }
        return items;
      };

      const deviceMediaItems = await uploadBatch(deviceFiles, "Device Upload");
      const googleMediaItems = await uploadBatch(
        googleFiles,
        isPrivate ? "Private Google Photos" : "Google Photos"
      );

      const allMediaItems = [...deviceMediaItems, ...googleMediaItems];

      if (allMediaItems.length === 0) {
        return res.status(400).json({ message: "No media files were uploaded" });
      }

      let parsedTags = [];
      if (tags) {
        try {
          parsedTags = JSON.parse(tags);
        } catch {
          parsedTags = [];
        }
      }

      const sources = [];
      if (deviceMediaItems.length > 0) {
        sources.push({ name: "Device Upload", count: deviceMediaItems.length });
      }
      if (googleMediaItems.length > 0) {
        sources.push({
          name: isPrivate ? "Private Google Photos" : "Google Photos",
          count: googleMediaItems.length,
        });
      }

      // Group timeline events dynamically by capturedAt timestamps and GPS
      const generatedTimeline = buildTimelineEvents(allMediaItems);
      const coverMedia = selectBestCoverMedia({ media: allMediaItems, timeline: generatedTimeline });
      const mediaCount = allMediaItems.length;

      // Determine dateFormatted from earliest capturedAt date
      const validDates = allMediaItems
        .map((m) => new Date(m.capturedAt))
        .filter((d) => !isNaN(d.getTime()))
        .sort((a, b) => a - b);
      
      const dateFormatted =
        validDates.length > 0
          ? validDates[0].toLocaleDateString("en-US", {
              year: "numeric",
              month: "short",
              day: "numeric",
            })
          : "Recently Added";

      let memory;
      try {
        memory = await Memory.create({
          userId,
          requestId: requestId || undefined,
          memSpaceId,
          title: album.trim(),
          description: description?.trim() || `Imported album "${album.trim()}"`,
          coverImage: coverMedia?.url || allMediaItems[0].url,
          coverMimeType: coverMedia?.mimeType || coverMedia?.resourceType || allMediaItems[0]?.mimeType || "",
          location: "", // Never default to "Google Photos"
          dateFormatted,
          status: "Creating",
          mediaCount,
          media: allMediaItems,
          sources,
          tags: parsedTags,
          timeline: generatedTimeline,
        });
      } catch (err) {
        if (err.code === 11000 && requestId) {
          const winner = await Memory.findOne({ userId, requestId });
          if (winner) {
            return res.status(200).json(winner);
          }
        }
        throw err;
      }

      // Directly dispatch Celery task to RabbitMQ queue 'celery'
      console.log(`Triggered Celery of memory "${memory.album}"`);
      memory.status = "Processing";
      memory.processingError = undefined;
      memory.pipelineProgress = {
        stage: "processing",
        stageProgress: 10,
        overallProgress: 20,
        message: "Upload complete. Processing pipeline dispatched.",
        updatedAt: new Date(),
      };
      await memory.save();

      triggerCeleryTask("process_album", [memory._id.toString()]).catch(async (err) => {
        console.warn("[AI Pipeline] Direct RabbitMQ trigger failed:", err.message || err);
        try {
          memory.processingError = `AI trigger queued/waiting: ${err.message}`;
          await memory.save();
        } catch (saveErr) {
          console.error("Failed to update status on trigger issue:", saveErr);
        }
      });

      // Dispatch video metadata tasks for any video items in the upload
      triggerVideoMetadataTasks(memory, allMediaItems);

      const documentRecords = await createDocumentRecords(memory, allMediaItems, userId);
      await Promise.all(documentRecords.map(async (document) => {
        try { await triggerDocumentPipeline(document._id); }
        catch (error) { console.warn(`[Document Pipeline] Trigger deferred for ${document._id}:`, error.message); }
      }));

      // Associate memory with matching Place document if location is set
      if (memory.location && memory.location.trim()) {
        const locEscaped = memory.location.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        await Place.updateMany(
          { userId, name: new RegExp(`^${locEscaped}$`, "i") },
          { $addToSet: { memoryIds: memory._id.toString() } }
        ).catch((pErr) => console.warn(`[Place Association] Failed for memory ${memory._id}:`, pErr.message));
      }

      return res.status(201).json(memory);
    } catch (error) {
      await cleanupUploadedAssets(uploadedAssets);
      console.error("Memory upload failed:", error);
      res.status(400).json({ message: error.message });
    }
  }
);

// @desc    Add media to an existing memory
// @route   POST /api/memories/:id/media
// @access  Private
router.post(
  "/:id/media",
  protect,
  upload.array("media", 200),
  async (req, res) => {
    const userId = req.user._id.toString();
    const { id } = req.params;

    const uploadedAssets = [];
    try {
      const memory = await Memory.findOne({ _id: id, userId });
      if (!memory) {
        return res.status(404).json({ message: "Memory not found" });
      }

      const files = req.files || [];
      if (files.length === 0) {
        return res.status(400).json({ message: "No media files were uploaded" });
      }

      const folder = `memoryweaver/${getAlbumUrlPath(userId, memory.title || "memory")}`;
      const uploadAndBuildItem = async (file, idx) => {
        const exifData = await extractMediaMetadata(file.buffer, file.mimetype, file.originalname);
        const result = await uploadBufferToCloudinary(file, folder);
        if (result.public_id) {
          uploadedAssets.push({ publicId: result.public_id, url: result.secure_url || "" });
        }
        const resourceType = result.resource_type || "auto";
        const isVideo = resourceType === "video" || (file.mimetype || "").startsWith("video/");
        
        let thumbnailUrl = "";
        if (isVideo && result.secure_url) {
          try {
            if (result.secure_url.includes("/video/upload/")) {
              const urlParts = result.secure_url.split("/video/upload/");
              if (urlParts.length === 2) {
                const baseUrl = urlParts[0];
                const pathPart = urlParts[1];
                const pathWithoutVersion = pathPart.replace(/^v\d+\//, "");
                const publicId = pathWithoutVersion.replace(/\.[^.]+$/, "");
                thumbnailUrl = `${baseUrl}/video/upload/so_auto,w_800,h_600,c_fill/${publicId}.jpg`;
              } else {
                thumbnailUrl = result.secure_url.replace(/\.[^.]+$/, ".jpg");
              }
            } else {
              thumbnailUrl = result.secure_url.replace(/\.[^.]+$/, ".jpg");
            }
          } catch (err) {
            console.error("Error generating Cloudinary thumbnail URL:", err);
            thumbnailUrl = result.secure_url.replace(/\.[^.]+$/, ".jpg");
          }
        }
        
        const capturedAt = exifData.capturedAt || new Date().toISOString();
        const capturedAtSource = exifData.capturedAt ? exifData.capturedAtSource : "upload_time";
        const capturedAtPrecision = exifData.capturedAt ? exifData.capturedAtPrecision : "utc_instant";
        const timezoneKnown = exifData.capturedAt ? exifData.timezoneKnown : true;
        const importedAt = new Date().toISOString();

        return {
          id: `media-${Date.now()}-${idx}-${Math.round(Math.random() * 1e6)}`,
          url: result.secure_url,
          thumbnailUrl,
          publicId: result.public_id,
          caption: file.originalname,
          originalname: file.originalname,
          source: "Memory Detail Upload",
          timestamp: capturedAt,
          capturedAt,
          capturedAtSource,
          capturedAtPrecision,
          timezoneKnown,
          importedAt,
          mimeType: file.mimetype,
          resourceType,
          locationSource: exifData.locationSource || "unknown",
          locationName: "",
          gps: exifData.gps || undefined,
          cameraMake: exifData.cameraMake || undefined,
          cameraModel: exifData.cameraModel || undefined,
        };
      };

      const uploadedMedia = await Promise.all(files.map((file, idx) => uploadAndBuildItem(file, idx)));
      const existingMedia = getMediaItems(memory);
      const nextMedia = [...existingMedia, ...uploadedMedia];

      memory.media = nextMedia;
      // Re-cluster timeline with newly added media items
      memory.timeline = buildTimelineEvents(nextMedia);
      memory.mediaCount = countUniqueMediaItems({ media: nextMedia, timeline: memory.timeline });

      const coverMedia = selectBestCoverMedia({ media: nextMedia, timeline: memory.timeline });
      memory.coverImage = coverMedia?.url || memory.coverImage || "";
      memory.coverMimeType = coverMedia?.mimeType || coverMedia?.resourceType || memory.coverMimeType || "";

      await memory.save();

      // Directly dispatch Celery task to RabbitMQ queue 'celery'
      console.log(`Triggered Celery of memory "${memory.album}"`);
      memory.status = "Processing";
      memory.processingError = undefined;
      memory.pipelineProgress = {
        stage: "processing",
        stageProgress: 10,
        overallProgress: 20,
        message: "Media upload complete. Processing pipeline dispatched.",
        updatedAt: new Date(),
      };
      await memory.save();

      triggerCeleryTask("process_album", [memory._id.toString()]).catch((err) => {
        console.warn("[AI Pipeline] Direct RabbitMQ trigger on added media failed:", err.message);
      });

      // Dispatch video metadata tasks for any video items just added
      triggerVideoMetadataTasks(memory, uploadedMedia);

      const documentRecords = await createDocumentRecords(memory, uploadedMedia, userId);
      await Promise.all(documentRecords.map(async (document) => {
        try { await triggerDocumentPipeline(document._id); }
        catch (error) { console.warn(`[Document Pipeline] Trigger deferred for ${document._id}:`, error.message); }
      }));

      return res.json(memory);
    } catch (error) {
      await cleanupUploadedAssets(uploadedAssets);
      console.error("Memory media upload failed:", error);
      return res.status(400).json({ message: error.message });
    }
  }
);

// @desc    Get rich AI metadata for a memory (captions, objects, faces, OCR)
// @route   GET /api/memories/:id/ai-metadata
// @access  Private (owner or non-restricted friend)
router.get("/:id/ai-metadata", protect, async (req, res) => {
  const requesterId = req.user._id.toString();
  const { id } = req.params;

  try {
    const memory = await Memory.findById(id);
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    if (memory.userId !== requesterId) {
      const friends = await areFriends(memory.userId, requesterId);
      if (!friends || memory.restrictedUsers.includes(requesterId)) {
        return res.status(403).json({ message: "Not authorized to view AI metadata for this memory" });
      }
    }

    const metadataList = await ImageMetadata.find({ memoryId: id });
    const byImageId = {};
    for (const item of metadataList) {
      byImageId[item.imageId] = item;
    }

    return res.json({
      memoryId: id,
      count: metadataList.length,
      metadata: metadataList,
      byImageId,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Update a memory
// @route   PUT /api/memories/:id
// @access  Private
router.put("/:id", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    const existingMemory = await Memory.findOne({ _id: id, userId });
    if (!existingMemory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    const memory = await Memory.findOneAndUpdate(
      { _id: id, userId },
      req.body,
      { new: true, runValidators: true }
    );

    // If peopleIds changed, reconcile Person.sharedMemories
    if (Array.isArray(req.body.peopleIds)) {
      const oldPeople = new Set((existingMemory.peopleIds || []).map(String));
      const newPeople = new Set(req.body.peopleIds.map(String));

      const added = [...newPeople].filter((p) => !oldPeople.has(p));
      const removed = [...oldPeople].filter((p) => !newPeople.has(p));

      if (added.length > 0) {
        await Person.updateMany(
          {
            userId,
            $or: [
              { key: { $in: added } },
              { _id: { $in: added.filter((p) => p.match(/^[0-9a-fA-F]{24}$/)) } },
            ],
          },
          { $addToSet: { sharedMemories: id } }
        );
      }
      if (removed.length > 0) {
        await Person.updateMany(
          {
            userId,
            $or: [
              { key: { $in: removed } },
              { _id: { $in: removed.filter((p) => p.match(/^[0-9a-fA-F]{24}$/)) } },
            ],
          },
          { $pull: { sharedMemories: id } }
        );
      }
    }

    // If location changed, synchronize Place.memoryIds
    if (req.body.location !== undefined && req.body.location !== existingMemory.location) {
      if (existingMemory.location && existingMemory.location.trim()) {
        const oldLoc = existingMemory.location.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        await Place.updateMany(
          { userId, name: new RegExp(`^${oldLoc}$`, "i") },
          { $pull: { memoryIds: id } }
        ).catch(() => {});
      }
      if (memory.location && memory.location.trim()) {
        const newLoc = memory.location.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        await Place.updateMany(
          { userId, name: new RegExp(`^${newLoc}$`, "i") },
          { $addToSet: { memoryIds: id } }
        ).catch(() => {});
      }
    }

    // Trigger Neo4j graph resync if title, location, people, or date changed
    if (req.body.title || req.body.location || req.body.peopleIds || req.body.dateFormatted) {
      triggerCeleryTask("sync_memory_graph", [id, userId, memory.memSpaceId]).catch((err) => {
        console.warn(`[Graph Sync] Failed to enqueue resync after memory update for ${id}:`, err.message);
      });
    }

    return res.json(memory);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});



// @desc    Mark a memory as viewed (for "Recently Added" badge)
// @route   PATCH /api/memories/:id/viewed
// @access  Private
router.patch("/:id/viewed", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    const memory = await Memory.findOne({ _id: id, userId });
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    // Update viewedAt to current time
    memory.viewedAt = new Date();
    await memory.save();

    return res.json({ viewedAt: memory.viewedAt });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Delete a single media item from a memory
// @route   DELETE /api/memories/:id/media/:mediaId
// @access  Private
router.delete("/:id/media/:mediaId", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id, mediaId } = req.params;

  try {
    const memory = await Memory.findById(id);
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    if (memory.userId.toString() !== userId) {
      return res.status(403).json({ message: "Not authorized to modify this memory" });
    }

    let removedMedia = null;

    if (Array.isArray(memory.timeline)) {
      for (const entry of memory.timeline) {
        if (Array.isArray(entry.media)) {
          const idx = entry.media.findIndex((m) => m.id === mediaId);
          if (idx !== -1) {
            removedMedia = entry.media[idx];
            entry.media.splice(idx, 1);
            break;
          }
        }
      }
    }

    if (Array.isArray(memory.media)) {
      const flatIdx = memory.media.findIndex((m) => m.id === mediaId);
      if (flatIdx !== -1) {
        removedMedia = removedMedia || memory.media[flatIdx];
        memory.media.splice(flatIdx, 1);
      }
    }

    if (!removedMedia) {
      return res.status(404).json({ message: "Media item not found" });
    }

    memory.mediaCount = countUniqueMediaItems(memory);

    const coverMedia = selectBestCoverMedia(memory);
    memory.coverImage = coverMedia?.url || "";
    memory.coverMimeType = coverMedia?.mimeType || coverMedia?.resourceType || "";

    await memory.save();

    // Clean up from Cloudinary
    const pId = extractCloudinaryPublicId(removedMedia);
    if (pId) {
      await deleteFromCloudinary(pId, removedMedia.url);
    }

    // Clean up ImageMetadata record for this single image
    await ImageMetadata.deleteMany({ memoryId: id, imageId: mediaId });

    // Clean up Event mediaIds references to this deleted media item
    await Event.updateMany(
      { memoryId: id, userId, mediaIds: mediaId },
      { $pull: { mediaIds: mediaId } }
    );

    // Clean up FaceCluster occurrences for this media item
    await FaceCluster.updateMany(
      { userId, mediaIds: mediaId },
      {
        $pull: {
          mediaIds: mediaId,
          occurrences: { imageId: mediaId },
        },
      }
    );

    // Clean up Document record and Milvus vectors if this was a document
    try {
      const docToDelete = await Document.findOneAndDelete({ memoryId: id, mediaId, userId });
      if (docToDelete) {
        await deleteDocumentVectors(docToDelete._id);
      }
    } catch (docErr) {
      console.warn(`[Document Cleanup] Failed to cleanup document for media ${mediaId}:`, docErr.message);
    }

    // Fire-and-forget Neo4j cleanup for this media item (audit case 1 -
    // previously nothing triggered this at all, so a deleted photo's
    // Media/ObjectDetection nodes and edges were permanently stale).
    // Never blocks or fails the response - Neo4j stays off the
    // user-facing delete path, same as the upload path.
    triggerCeleryTask("delete_media_graph", [mediaId, memory.userId.toString(), memory.memSpaceId]).catch((err) => {
      console.warn(`[Graph Cleanup] Failed to enqueue media deletion cleanup for ${mediaId}:`, err.message);
    });

    return res.json({ message: "Media deleted", memory });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Delete a memory (and its media files from Cloudinary and Atlas DB)
// @route   DELETE /api/memories/:id
// @access  Private
router.delete("/:id", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { id } = req.params;

  try {
    const memory = await Memory.findById(id);
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    // Verify ownership (compare as string to handle both String and ObjectId in Atlas)
    if (memory.userId.toString() !== userId) {
      return res.status(403).json({ message: "Not authorized to delete this memory" });
    }

    // Collect all media items from timeline, flat media array, and cover image
    const mediaItems = [];

    if (Array.isArray(memory.timeline)) {
      for (const t of memory.timeline) {
        if (Array.isArray(t.media)) {
          mediaItems.push(...t.media);
        }
      }
    }

    if (Array.isArray(memory.media)) {
      mediaItems.push(...memory.media);
    }

    if (memory.coverImage) {
      mediaItems.push({ url: memory.coverImage });
    }

    // 1. Delete Memory document from Atlas MongoDB
    await Memory.findByIdAndDelete(id);

    // Clean up associated Document records and Milvus vectors
    try {
      const docsToDelete = await Document.find({ memoryId: id, userId }).select("_id").lean();
      if (docsToDelete.length > 0) {
        await Document.deleteMany({ memoryId: id, userId });
        for (const doc of docsToDelete) {
          await deleteDocumentVectors(doc._id);
        }
      }
    } catch (docErr) {
      console.warn(`[Document Cleanup] Failed to cleanup documents for memory ${id}:`, docErr.message);
    }

    // 2. Delete associated documents from Atlas MongoDB collections
    await ImageMetadata.deleteMany({ memoryId: id });

    // Clean up Person.sharedMemories references to this memory
    await Person.updateMany(
      { userId, sharedMemories: id },
      { $pull: { sharedMemories: id } }
    );

    // Clean up FaceCluster references to this memory and its media
    const deletedMediaIds = mediaItems.map((m) => m.id).filter(Boolean);
    await FaceCluster.updateMany(
      { userId, memoryIds: id },
      {
        $pull: {
          memoryIds: id,
          occurrences: { memoryId: id },
          ...(deletedMediaIds.length > 0 ? { mediaIds: { $in: deletedMediaIds } } : {}),
        },
      }
    );

    // Clean up Knowledge Graph nodes & relationships in Neo4j
    try {
      const triggerUrl = process.env.PYTHON_TRIGGER_URL || "http://127.0.0.1:6001";
      const serviceKey = process.env.SERVICE_API_KEY;
      await fetch(`${triggerUrl}/delete/album`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(serviceKey ? { "X-Service-Key": serviceKey } : {}),
        },
        body: JSON.stringify({ memoryId: id, userId }),
      });
    } catch (kgErr) {
      console.warn(`[Knowledge Graph Cleanup] Failed for memory ${id}:`, kgErr.message);
    }
    await UniquePics.deleteMany({ userId, memSpaceId: memory.memSpaceId, albumName: memory.title });

    // Delete the Event documents that belonged to this Memory (audit
    // case 2 - these were previously left behind forever, referencing a
    // memoryId that no longer resolves to anything). A plain, fast
    // Mongo-only operation, so it's done synchronously here alongside
    // the other Mongo cleanup above, not deferred to the async Neo4j job.
    await Event.deleteMany({ memoryId: id, userId });

    // Clean up Place.memoryIds references to this memory
    await Place.updateMany(
      { userId, memoryIds: id },
      { $pull: { memoryIds: id } }
    );

    // 3. Delete files from Cloudinary
    const processedPublicIds = new Set();

    for (const item of mediaItems) {
      const pId = extractCloudinaryPublicId(item);
      const urlStr = typeof item === "string" ? item : item?.url || "";
      if (pId && !processedPublicIds.has(pId)) {
        processedPublicIds.add(pId);
        await deleteFromCloudinary(pId, urlStr);
      }
    }

    // 4. Remove the now-empty Cloudinary folder for this album
    const folder = `memoryweaver/${getAlbumUrlPath(userId, memory.title)}`;
    await deleteCloudinaryFolder(folder);

    // Fire-and-forget Neo4j cleanup for this Memory's whole subgraph
    // (audit case 2 - previously nothing triggered this at all, so a
    // deleted Memory's entire Event/Media/ObjectDetection subgraph was
    // permanently stale). Never blocks or fails the response.
    triggerCeleryTask("delete_memory_graph", [id, memory.userId.toString(), memory.memSpaceId]).catch((err) => {
      console.warn(`[Graph Cleanup] Failed to enqueue memory deletion cleanup for ${id}:`, err.message);
    });

    return res.json({ message: "Memory and associated media deleted successfully" });
  } catch (error) {
    console.error("Failed to delete memory:", error);
    res.status(500).json({ message: error.message });
  }
});

export default router;
