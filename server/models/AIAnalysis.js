import mongoose from "mongoose";

const AIAnalysisSchema = new mongoose.Schema(
  {
    // This is the custom media ID generated
    // when the file is uploaded.
    mediaId: {
      type: String,
      required: true,
      index: true,
    },

    image: {
    type: mongoose.Schema.Types.Mixed,
    default: null,
    },

    clip: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    objects: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    faces: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    emotions: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    ocr: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    aesthetic: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    status: {
      type: String,

      enum: [
        "processing",
        "completed",
        "failed",
      ],

      default: "processing",
    },

    error: {
      type: String,
      default: null,
    },
  },

  {
    timestamps: true,
  }
);

export default mongoose.model(
  "AIAnalysis",
  AIAnalysisSchema
);