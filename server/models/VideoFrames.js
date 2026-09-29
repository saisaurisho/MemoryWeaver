/**
 * VideoFrames — album-level index of video frame processing results.
 *
 * One document per video (per media item inside a Memory album).
 * Stores lightweight summary + pointers (frameMetadataIds) to the
 * individual per-frame FrameMetadata documents.
 */

import mongoose from "mongoose";

const { Schema } = mongoose;

const videoFramesSchema = new Schema(
  {
    // --- Source identifiers ---
    albumId: {
      type: Schema.Types.ObjectId,
      ref: "Memory",
      required: true,
      index: true,
    },
    albumTitle: { type: String, default: "" },

    /** The media item's id string (from Memory.media[].id) */
    videoId: { type: String, required: true, index: true },

    /** Cloudinary / server URL of the video file */
    videoUrl: { type: String, required: true },

    userId: { type: String, required: true, index: true },
    memSpaceId: {
      type: Schema.Types.ObjectId,
      ref: "MemSpace",
      required: true,
      index: true,
    },

    // --- Video-level metadata ---
    fps: { type: Number, default: null },
    durationSeconds: { type: Number, default: null },
    resolution: { type: String, default: "" },
    totalFrames: { type: Number, default: 0 },
    sampledFrameCount: { type: Number, default: 0 },
    keyframeCount: { type: Number, default: 0 },

    /** Array of ObjectIds referencing FrameMetadata documents */
    frameMetadataIds: [
      {
        type: Schema.Types.ObjectId,
        ref: "FrameMetadata",
      },
    ],

    /** Aggregated video-level summary fields */
    representativeCaption: { type: String, default: "" },
    audioTranscript: { type: String, default: "" },
    audioLanguage: { type: String, default: "en" },
    audioEvents: { type: Schema.Types.Mixed, default: [] },
    speakerTurns: { type: Schema.Types.Mixed, default: [] },
    aggregatedObjects: { type: Schema.Types.Mixed, default: [] },
    trackedPersons: { type: Schema.Types.Mixed, default: [] },
    spatialMovements: { type: Schema.Types.Mixed, default: [] },
    spatialRelationships: { type: Schema.Types.Mixed, default: [] },
    avgAestheticScore: { type: Number, default: null },

    // --- Processing state ---
    processingStatus: {
      type: String,
      enum: ["queued", "processing", "completed", "failed"],
      default: "queued",
      index: true,
    },
    errorMessage: { type: String, default: null },
    processedAt: { type: Date, default: null },
  },
  {
    timestamps: true, // createdAt + updatedAt
    collection: "videoframes",
  }
);

// Compound unique index: one VideoFrames doc per video per album
videoFramesSchema.index({ albumId: 1, videoId: 1 }, { unique: true });
videoFramesSchema.index({ userId: 1, memSpaceId: 1 });

const VideoFrames = mongoose.model("VideoFrames", videoFramesSchema);
export default VideoFrames;
