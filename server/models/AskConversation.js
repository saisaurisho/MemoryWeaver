import mongoose from "mongoose";

const AskConversationSchema = new mongoose.Schema(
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
      trim: true,
      default: "New Conversation",
      maxlength: 120,
    },
    messageCount: {
      type: Number,
      default: 0,
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
    },
    archived: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for user + memspace scoping and fast sorting
AskConversationSchema.index({ userId: 1, memSpaceId: 1, updatedAt: -1 });
AskConversationSchema.index({ userId: 1, memSpaceId: 1, archived: 1, updatedAt: -1 });
AskConversationSchema.index({ userId: 1, memSpaceId: 1 });

const AskConversation = mongoose.models.AskConversation || mongoose.model("AskConversation", AskConversationSchema);

export default AskConversation;
