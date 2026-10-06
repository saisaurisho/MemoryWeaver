import mongoose from "mongoose";

const AskMessageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AskConversation",
      required: true,
      index: true,
    },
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
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    targetContext: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    sources: [
      {
        type: mongoose.Schema.Types.Mixed,
      },
    ],
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
  }
);

// Compound indexes for fetching ordered messages within a conversation and scoping
AskMessageSchema.index({ conversationId: 1, createdAt: 1 });
AskMessageSchema.index({ userId: 1, memSpaceId: 1 });

const AskMessage = mongoose.models.AskMessage || mongoose.model("AskMessage", AskMessageSchema);

export default AskMessage;
