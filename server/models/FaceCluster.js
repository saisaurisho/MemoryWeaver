import mongoose from "mongoose";

const FaceOccurrenceSchema = new mongoose.Schema(
  {
    memoryId: {
      type: String,
      required: true,
    },
    imageId: {
      type: String,
      required: true,
    },
    faceIndex: {
      type: Number,
      required: true,
    },
    url: {
      type: String,
      default: "",
    },
    thumbnailUrl: {
      type: String,
      default: "",
    },
    boundingBox: {
      type: [Number],
      default: [],
    },
    personId: {
      type: String,
      default: "",
    },
    age: {
      type: Number,
      default: null,
    },
    gender: {
      type: String,
      default: "",
    },
    orientation: {
      type: Number,
      default: null,
    },
    isFrontal: {
      type: Boolean,
      default: false,
    },
    pose: {
      type: [Number],
      default: [],
    },
  },
  { _id: false }
);

const FaceClusterSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
    },
    memSpaceId: {
      type: String,
      required: true,
    },
    clusterId: {
      type: String,
      required: true,
    },
    personId: {
      type: String,
      default: "",
    },
    personName: {
      type: String,
      default: "",
    },
    relationship: {
      type: String,
      default: "",
    },
    notes: {
      type: String,
      default: "",
    },
    faceCount: {
      type: Number,
      default: 0,
    },
    memoryCount: {
      type: Number,
      default: 0,
    },
    memoryIds: [
      {
        type: String,
      },
    ],
    mediaIds: [
      {
        type: String,
      },
    ],
    centroid: {
      type: [Number],
      default: [],
    },
    representativeFace: {
      memoryId: String,
      imageId: String,
      faceIndex: Number,
      url: String,
      thumbnailUrl: String,
      boundingBox: [Number],
      orientation: Number,
      isFrontal: Boolean,
      pose: [Number],
      personId: String,
      age: Number,
      gender: String,
    },
    occurrences: {
      type: [FaceOccurrenceSchema],
      default: [],
    },
    isIgnored: {
      type: Boolean,
      default: false,
    },
    ignoredAt: {
      type: Date,
      default: null,
    },
    identifiedAt: {
      type: Date,
      default: null,
    },
    lastIndexedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

FaceClusterSchema.index({ userId: 1, memSpaceId: 1, clusterId: 1 }, { unique: true });
FaceClusterSchema.index({ userId: 1, memSpaceId: 1, personId: 1 });
FaceClusterSchema.index({ userId: 1, memSpaceId: 1, isIgnored: 1 });

const FaceCluster = mongoose.model("FaceCluster", FaceClusterSchema);

export default FaceCluster;
