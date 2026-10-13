import express from "express";
import Memory from "../models/Memory.js";
import UniquePics from "../models/UniquePics.js";
import { protectService } from "../middleware/auth.js";
import ImageMetadata from "../models/ImageMetadata.js";
import Document from "../models/Document.js";
import Event from "../models/Event.js";
import FaceCluster from "../models/FaceCluster.js";
import Person from "../models/Person.js";
import { buildFaceClustersForMemSpace } from "../utils/faceClusters.js";
import { signDocumentRecord, signMediaItem } from "../utils/cloudinarySecurity.js";
const router = express.Router();

router.get("/documents/:id", protectService, async (req, res) => {
  try {
    const document = await Document.findById(req.params.id).lean();
    if (!document) return res.status(404).json({ message: "Document not found" });
    return res.json(signDocumentRecord(document));
  } catch (error) {
    return res.status(400).json({ message: "Invalid document id" });
  }
});

// Document workers can update lifecycle state without exposing worker details
// to the client. Indexing remains a separate future stage.
router.put("/documents/:id/status", protectService, async (req, res) => {
  const { status, errorMessage, extractionStatus, extractedText, pageCount, pages, chunks, normalizationStatus, chunkingStatus, ocrStatus, detectedScanned, ocrPages, embeddingStatus, indexStatus, indexedChunkCount, embeddingDimension } = req.body;
  const allowedStatuses = ["uploaded", "processing", "ready", "failed"];
  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ message: "A valid document status is required" });
  }
  try {
    const update = { status, processingError: errorMessage || undefined };
    if (extractionStatus) update.extractionStatus = extractionStatus;
    if (typeof extractedText === "string") update.extractedText = extractedText;
    if (typeof pageCount === "number") update.pageCount = pageCount;
    if (Array.isArray(pages)) update.pages = pages;
    if (Array.isArray(chunks)) update.chunks = chunks;
    if (normalizationStatus) update.normalizationStatus = normalizationStatus;
    if (chunkingStatus) update.chunkingStatus = chunkingStatus;
    if (ocrStatus) update.ocrStatus = ocrStatus;
    if (typeof detectedScanned === "boolean") update.detectedScanned = detectedScanned;
    if (Array.isArray(ocrPages)) update.ocrPages = ocrPages;
    if (embeddingStatus) update.embeddingStatus = embeddingStatus;
    if (indexStatus) update.indexStatus = indexStatus;
    if (typeof indexedChunkCount === "number") update.indexedChunkCount = indexedChunkCount;
    if (typeof embeddingDimension === "number") update.embeddingDimension = embeddingDimension;
    if (extractionStatus === "complete") update.extractedAt = new Date();
    const document = await Document.findByIdAndUpdate(
      req.params.id,
      update,
      { new: true, runValidators: true }
    );
    if (!document) return res.status(404).json({ message: "Document not found" });
    return res.json(document);
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
});

// @desc    Get {id, url, resourceType, mimeType, caption} for every media item in a memory — service-to-service only
// @route   GET /api/internal/memories/:id/media-list
// @access  Service key required
router.get("/memories/:id/media-list", protectService, async (req, res) => {
  const { id } = req.params;

  try {
    const memory = await Memory.findById(id);
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    // Canonical source of uploaded media is memory.media
    const allMedia = Array.isArray(memory.media) && memory.media.length > 0
      ? memory.media
      : (memory.timeline?.flatMap((t) => t.media || []) || []);

    const mediaList = allMedia
      .filter((m) => m.url)
      .map((m, idx) => {
        const signed = signMediaItem(m);
        return {
          id: m.id || m._id?.toString() || `media-${Date.now()}-${idx}`,
          url: signed.url,
          thumbnailUrl: signed.thumbnailUrl || m.thumbnailUrl || "",
          resourceType: m.resourceType || (m.mimeType?.startsWith("video/") ? "video" : "image"),
          mimeType: m.mimeType || "",
          caption: m.caption || "",
          capturedAt: m.capturedAt || m.timestamp || "",
        };
      });

    return res.json({
      albumName: memory.title,
      userId: memory.userId,
      memSpaceId: memory.memSpaceId,
      images: mediaList, // Keep property name 'images' for backwards-compatibility with mongo_client.py
      media: mediaList,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Save/update the deduplicated best-image selection for an album
// @route   POST /api/internal/uniquepics
// @access  Service key required
router.post("/uniquepics", protectService, async (req, res) => {
  const { userId, memSpaceId, albumName, images } = req.body;

  if (!userId || !albumName || !Array.isArray(images)) {
    return res.status(400).json({
      message: "userId, albumName, and images[] are required",
    });
  }

  try {
    const result = await UniquePics.findOneAndUpdate(
      { userId, albumName },
      { userId, memSpaceId, albumName, images },
      { new: true, upsert: true, runValidators: true }
    );

    return res.status(200).json(result);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});



// @desc    Save per-image metadata from Stage 2 of the AI pipeline
// @route   POST /api/internal/image-metadata
// @access  Service key required
router.post("/image-metadata", protectService, async (req, res) => {
  const { userId, memSpaceId, memoryId, imageId, url, capturedAt, metadata } = req.body;

  if (!userId || !memoryId || !imageId || !metadata) {
    return res.status(400).json({
      message: "userId, memoryId, imageId, and metadata are required",
    });
  }

  try {
    // Resolve capturedAt:
    // 1. req.body.capturedAt
    // 2. matching Memory.media[].capturedAt
    // 3. matching Memory.media[].timestamp
    // 4. undefined
    let resolvedCapturedAt = (typeof capturedAt === "string" && capturedAt.trim()) ? capturedAt.trim() : undefined;

    const parentMemory = await Memory.findById(memoryId).select("media timeline").lean();
    if (!parentMemory) {
      return res.status(404).json({ message: "Parent memory not found; metadata not saved" });
    }

    if (!resolvedCapturedAt) {
      const allMedia = [
        ...(Array.isArray(parentMemory.media) ? parentMemory.media : []),
        ...(Array.isArray(parentMemory.timeline) ? parentMemory.timeline.flatMap((t) => t.media || []) : []),
      ];

      const match = allMedia.find((m) => {
        if (m.id && m.id === imageId) return true;
        if (m._id && m._id.toString() === imageId) return true;
        return false;
      }) || (url ? allMedia.find((m) => m.url && m.url === url) : null);

      if (match) {
        if (typeof match.capturedAt === "string" && match.capturedAt.trim()) {
          resolvedCapturedAt = match.capturedAt.trim();
        } else if (typeof match.timestamp === "string" && match.timestamp.trim()) {
          resolvedCapturedAt = match.timestamp.trim();
        }
      }
    }

    const update = {
      userId,
      memoryId,
      imageId,
      url,
      caption: metadata.caption,
      clip: metadata.clip,
      objects: metadata.objects,
      faces: metadata.faces,
      emotions: metadata.emotions,
      ocr: metadata.ocr,
      aesthetic: metadata.aesthetic,
    };
    if (memSpaceId) update.memSpaceId = memSpaceId;
    if (resolvedCapturedAt) {
      update.capturedAt = resolvedCapturedAt;
    }

    const result = await ImageMetadata.findOneAndUpdate(
      { memoryId, imageId },
      update,
      { new: true, upsert: true, runValidators: true }
    );

    return res.status(200).json(result);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// @desc    Update memory status and processing error (service-to-service)
// @route   PUT /api/internal/memories/:id/status
// @access  Service key required
router.put("/memories/:id/status", protectService, async (req, res) => {
  const { id } = req.params;
  const { status, errorMessage, coverImage, pipelineProgress } = req.body;

  if (!status) {
    return res.status(400).json({ message: "status is required" });
  }

  try {
    const updateData = {
      status,
      processingError: errorMessage !== undefined ? errorMessage : undefined,
    };
    if (coverImage) {
      updateData.coverImage = coverImage;
    }
    if (pipelineProgress && typeof pipelineProgress === "object") {
      updateData.pipelineProgress = {
        ...pipelineProgress,
        updatedAt: new Date(),
      };
    }

    const memory = await Memory.findByIdAndUpdate(
      id,
      updateData,
      { new: true }
    );
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }
    return res.json(memory);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Get list of existing processed image IDs for a memory
// @route   GET /api/internal/memories/:id/processed-image-ids
// @access  Service key required
router.get("/memories/:id/processed-image-ids", protectService, async (req, res) => {
  const { id } = req.params;
  try {
    const existingDocs = await ImageMetadata.find({ memoryId: id }).select("imageId");
    const imageIds = existingDocs.map((doc) => doc.imageId);
    return res.json({ memoryId: id, processedImageIds: imageIds });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Refresh face clusters for a MemSpace (wraps the existing
//          live clustering implementation - see server/utils/faceClusters.js).
//          Called by the graph-sync Celery task so it reads fresh
//          FaceCluster/Person data instead of waiting for a user to open
//          the People tab. Deliberately does NOT reimplement clustering.
// @route   POST /api/internal/memspaces/:memSpaceId/refresh-face-clusters
// @access  Service key required
router.post("/memspaces/:memSpaceId/refresh-face-clusters", protectService, async (req, res) => {
  const { memSpaceId } = req.params;
  const { userId } = req.body;

  if (!userId) {
    return res.status(400).json({ message: "userId is required" });
  }

  try {
    const clusters = await buildFaceClustersForMemSpace({ userId, memSpaceId });
    return res.json({ clusterCount: clusters.length });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

// @desc    Canonical, joined read-time context AI/kg/event_detection.py
//          needs for one Memory: the Memory itself, every media item
//          (Memory.media[] EXIF/GPS/camera fields joined with
//          ImageMetadata's AI fields by memoryId+imageId), each item's
//          resolved person_keys (from FaceCluster, scoped to this
//          MemSpace), and any already-existing Event docs for this
//          Memory (for stable-ID reconciliation). This is the ONE new
//          canonical read-time shape from the architecture proposal -
//          not a new persisted collection, just this join.
// @route   GET /api/internal/memories/:id/event-detection-context
// @access  Service key required
router.get("/memories/:id/event-detection-context", protectService, async (req, res) => {
  const { id } = req.params;

  try {
    const memory = await Memory.findById(id).lean();
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }

    const { userId, memSpaceId } = memory;

    const [imageMetadataDocs, faceClusters, people, existingEvents] = await Promise.all([
      ImageMetadata.find({ memoryId: id }).lean(),
      FaceCluster.find({ userId, memSpaceId, personId: { $ne: "" } }).lean(),
      Person.find({ userId, memSpaceId }).lean(),
      Event.find({ userId, memSpaceId, memoryId: id }).lean(),
    ]);

    const metadataByImageId = new Map(imageMetadataDocs.map((doc) => [doc.imageId, doc]));

    // personKeysByMediaId: which identified Person.key(s) appear in each
    // media item, derived from FaceCluster.occurrences (the live,
    // authoritative source of face->person identity - NOT
    // ImageMetadata.faces[].person_id, which this app never writes to).
    const personKeysByMediaId = new Map();
    for (const cluster of faceClusters) {
      for (const occurrence of cluster.occurrences || []) {
        if (occurrence.memoryId !== id || !cluster.personId) continue;
        const set = personKeysByMediaId.get(occurrence.imageId) || new Set();
        set.add(cluster.personId);
        personKeysByMediaId.set(occurrence.imageId, set);
      }
    }

    const media = (memory.media || [])
      .filter((m) => m.url)
      .map((m) => {
        const ai = metadataByImageId.get(m.id) || {};
        return {
          media_id: m.id,
          file_name: m.originalname || "",
          url: m.url || "",
          media_type: m.resourceType === "video" ? "Video" : "Image",
          file_size: m.size ?? null,
          captured_at: m.capturedAt || m.timestamp || null,
          captured_at_source: m.capturedAtSource || null,
          captured_at_precision: m.capturedAtPrecision || null,
          imported_at: m.importedAt || null,
          latitude: m.gps?.lat ?? null,
          longitude: m.gps?.lng ?? null,
          location_name: m.locationName || "",
          location_source: m.locationSource || "",
          camera_make: m.cameraMake || null,
          camera_model: m.cameraModel || null,
          caption: ai.caption?.caption || "",
          objects: (ai.objects?.objects || []).map((o) => ({
            name: o.name, confidence: o.confidence, bbox: o.bbox,
          })),
          visual_embedding: ai.clip?.embedding || null,
          caption_embedding: ai.clip?.textEmbedding || null,
          aesthetic_score: ai.aesthetic?.score ?? null,
          person_keys: Array.from(personKeysByMediaId.get(m.id) || []),
        };
      });

    return res.json({
      memoryId: id,
      userId,
      memSpaceId,
      title: memory.title,
      media,
      people: people.map((p) => ({ key: p.key, name: p.name, relation: p.relation })),
      existingEvents: existingEvents.map((e) => ({
        _id: e._id.toString(),
        media_ids: e.mediaIds || [],
        manually_pinned_media_ids: e.manuallyPinnedMediaIds || [],
        created_at: e.createdAt,
      })),
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

// @desc    Persist the resolved Event set for one Memory (output of
//          AI/kg/event_detection.py's generate_candidate_events() +
//          reconcile_events()): upserts each Event (creates new ones for
//          _id: null, updates existing ones by _id), writes
//          Memory.media[].eventId pointers (Event.mediaIds is
//          authoritative; this is the synchronized denormalized
//          pointer), and marks orphanedEventIds as orphaned rather than
//          deleting them. Returns the events with their final _ids so
//          the caller can sync Neo4j with matching identities.
// @route   POST /api/internal/memories/:id/events/sync
// @access  Service key required
router.post("/memories/:id/events/sync", protectService, async (req, res) => {
  const { id } = req.params;
  const { events, orphanedEventIds } = req.body;

  if (!Array.isArray(events)) {
    return res.status(400).json({ message: "events[] is required" });
  }

  try {
    const memory = await Memory.findById(id);
    if (!memory) {
      return res.status(404).json({ message: "Memory not found" });
    }
    const { userId, memSpaceId } = memory;

    const finalEvents = [];
    const eventIdByMediaId = new Map();
    // Every event id that is no longer valid for this Memory as of this
    // sync - merge-absorbed ids (hard-deleted below) plus orphaned ids
    // (soft-flagged below) - returned to the caller so the Neo4j sync
    // step can DETACH DELETE their Event nodes too instead of leaving
    // ghosts (this is what audit cases 6/7 were missing).
    const removedEventIds = [];

    for (const event of events) {
      const update = {
        userId,
        memSpaceId,
        memoryId: id,
        title: event.title || "Untitled event",
        dateStart: event.date_start,
        dateEnd: event.date_end,
        location: event.location || "",
        mediaIds: event.media_ids || [],
        peopleKeys: event.person_keys || [],
        objectConceptNames: event.object_concept_names || [],
        centroid: {
          visualEmbedding: event.centroid?.visual_embedding || undefined,
          captionEmbedding: event.centroid?.caption_embedding || undefined,
        },
        algorithmVersion: event.algorithm_version || "v1",
        confidence: event.confidence ?? null,
        orphaned: false,
      };

      let doc;
      if (event._id) {
        doc = await Event.findByIdAndUpdate(event._id, update, { new: true, upsert: true, runValidators: true });
        // A merge (event.merged_from) folds other Events' media into this
        // one; the absorbed Event ids are cleaned up rather than left as
        // duplicate/stale documents.
        if (Array.isArray(event.merged_from) && event.merged_from.length > 0) {
          await Event.deleteMany({ _id: { $in: event.merged_from }, userId, memSpaceId });
          removedEventIds.push(...event.merged_from);
        }
      } else {
        doc = await Event.create(update);
      }

      finalEvents.push({
        _id: doc._id.toString(),
        media_ids: doc.mediaIds,
        title: doc.title,
        date_start: doc.dateStart,
        date_end: doc.dateEnd,
        location: doc.location,
        latitude: event.latitude ?? null,
        longitude: event.longitude ?? null,
        person_keys: doc.peopleKeys,
        object_concept_names: doc.objectConceptNames,
        algorithm_version: doc.algorithmVersion,
        confidence: doc.confidence,
      });

      for (const mediaId of doc.mediaIds) {
        eventIdByMediaId.set(mediaId, doc._id.toString());
      }
    }

    if (Array.isArray(orphanedEventIds) && orphanedEventIds.length > 0) {
      await Event.updateMany(
        { _id: { $in: orphanedEventIds }, userId, memSpaceId },
        { orphaned: true }
      );
      // Orphaned is a soft flag in Mongo (kept for admin review, never
      // deleted here) but the corresponding Neo4j Event node is no
      // longer valid and should be pruned - see graph_sync.sync_memory_graph's
      // removed_event_ids parameter.
      removedEventIds.push(...orphanedEventIds);
    }

    // Synchronize the denormalized Memory.media[].eventId pointer -
    // Event.mediaIds (just written above) remains the source of truth.
    let mutated = false;
    for (const item of memory.media || []) {
      const newEventId = eventIdByMediaId.get(item.id) || null;
      if (item.eventId !== newEventId) {
        item.eventId = newEventId;
        mutated = true;
      }
    }
    if (mutated) {
      await memory.save();
    }

    return res.json({ events: finalEvents, removedEventIds });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
});

export default router;
