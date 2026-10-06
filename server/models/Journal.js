import mongoose from "mongoose";

const JournalSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    memSpaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MemSpace",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1000,
    },
    type: {
      type: String,
      enum: ["video", "story", "album"],
      default: "video",
    },
    status: {
      type: String,
      enum: ["draft", "generating", "ready", "failed"],
      default: "draft",
      index: true,
    },
    coverMedia: {
      url: { type: String, default: null },
      thumbnail: { type: String, default: null },
      memoryId: { type: mongoose.Schema.Types.ObjectId, ref: "Memory", default: null },
    },
    memoryIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Memory",
      },
    ],
    eventIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Event",
      },
    ],
    peopleIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Person",
      },
    ],
    placeIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Place",
      },
    ],
    sourceConversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AskConversation",
      default: null,
    },
    output: {
      url: { type: String, default: null },
      taskId: { type: String, default: null },
      duration: { type: Number, default: null },
      fileSize: { type: Number, default: null },
      format: { type: String, default: "mp4" },
      style: { type: String, default: "nostalgic" },
      aspectRatio: { type: String, default: "16:9" },
      metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for fast lookup and user + space security
JournalSchema.index({ userId: 1, memSpaceId: 1, createdAt: -1 });
JournalSchema.index({ userId: 1, memSpaceId: 1 });
JournalSchema.index({ "output.taskId": 1 });

const Journal = mongoose.models.Journal || mongoose.model("Journal", JournalSchema);

export default Journal;
