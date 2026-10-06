import mongoose from "mongoose";

const MediaItemSchema = new mongoose.Schema({
  id: String,
  url: String,
  thumbnailUrl: String, // Store preview/poster URL for videos
  publicId: String,
  caption: String,
  source: String,
  sourceMediaId: String, // Upstream ID (e.g. Google Photos media ID)
  timestamp: String,
  capturedAt: String, // ISO timestamp of actual capture (from EXIF / creationTime)
  capturedAtSource: String, // "exif_datetimeoriginal" | "exif_createdate" | "exif_modifydate" | "google_photos_creationtime" | "upload_time"
  capturedAtPrecision: String, // "naive_local" (EXIF, no timezone) | "utc_instant" (a real absolute instant)
  timezoneKnown: { type: Boolean, default: true }, // false for naive_local EXIF readings
  importedAt: String, // ISO timestamp of ingestion into MemoryWeaver
  eventId: { type: String, default: null }, // denormalized pointer into the Event collection -
    // Event.mediaIds is authoritative, this is kept in sync by the
    // event-detection sync step only (see server/routes/internal.js's
    // /memories/:id/events/sync route) - never written directly by clients
  mimeType: String, // Store MIME type for media-aware rendering
  size: Number, // Original uploaded file size, when provided
  documentId: String, // Linked Document record for document media
  resourceType: String, // Store Cloudinary resource type (image, video, raw)
  locationSource: {
    type: String,
    enum: ["exif", "video_metadata", "event_context", "user_confirmed", "unknown"],
    default: "unknown",
  },
  locationName: String,
  gps: {
    lat: Number,
    lng: Number,
  },
  cameraMake: String,
  cameraModel: String,
});

const TimelineEventSchema = new mongoose.Schema({
  title: String,
  time: String,
  day: String,
  date: String,
  addedAt: String,
  location: String,
  description: String,
  media: [MediaItemSchema],
});

const MemorySourceSchema = new mongoose.Schema({
  name: String,
  count: Number,
});

const MemorySchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
    },
    memSpaceId: {
      type: String,
      required: true,
    },
    title: {
      type: String,
      required: [true, "Title is required"],
    },
    subtitle: String,
    description: String,
    coverImage: String,
    coverMimeType: String,
    location: String,
    dateFormatted: String,
    mediaCount: {
      type: Number,
      default: 0,
    },
    // NEW: flat list of every uploaded photo/video for this memory
    // (separate from timeline[].media, which is for grouped timeline events)
    media: [MediaItemSchema],
    aiSummary: String,
    sources: [MemorySourceSchema],
    timeline: [TimelineEventSchema],
    peopleIds: [String],
    tags: [String],
    restrictedUsers: {
      type: [String],
      default: [],
    },
    isFavorite: {
      type: Boolean,
      default: false,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ["Creating", "Processing", "GeneratingPreviews", "BuildingTimeline", "Ready", "Failed"],
    },
    processingError: String,
    pipelineProgress: {
      stage: {
        type: String,
        enum: ["uploading", "processing", "ai_analysis", "memory_creation", "rag_indexing", "completed", "failed"],
      },
      stageProgress: { type: Number, default: 0 },
      overallProgress: { type: Number, default: 0 },
      message: { type: String, default: "" },
      failedStage: { type: String },
      updatedAt: { type: Date, default: Date.now },
    },
    // Idempotency key: the client generates one UUID per "import attempt"
    // and resends the SAME value on retries/double-submits. The unique+sparse
    // index below means a second insert with the same (requestId) will throw
    // a duplicate-key error instead of silently creating a second document.
    // sparse: true so documents created without a requestId (e.g. via the
    // plain POST /api/memories route) don't collide on a shared `null` value.
    requestId: {
      type: String,
      index: true,
      unique: true,
      sparse: true,
    },
    // Track when the owner last viewed this memory (for "Recently Added" badge)
    viewedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

MemorySchema.index({ userId: 1, memSpaceId: 1, createdAt: -1 });
MemorySchema.index({ memSpaceId: 1, status: 1 });

const Memory = mongoose.model("Memory", MemorySchema);
export default Memory;
