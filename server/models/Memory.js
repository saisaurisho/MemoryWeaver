import mongoose from "mongoose";

const MediaItemSchema = new mongoose.Schema({
  id: String,
  url: String,
  caption: String,
  source: String,
  timestamp: String,
});

const TimelineEventSchema = new mongoose.Schema({
  title: String,
  time: String,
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
      default: "personal",
    },
    title: {
      type: String,
      required: [true, "Title is required"],
    },
    subtitle: String,
    description: String,
    coverImage: String,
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
    isFavorite: {
      type: Boolean,
      default: false,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

const Memory = mongoose.model("Memory", MemorySchema);
export default Memory;
