import mongoose from "mongoose";

const ImageMetadataSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    memSpaceId: { type: String, index: true },
    memoryId: { type: String, required: true },
    imageId: { type: String, required: true },
    url: { type: String },
    capturedAt: { type: String, required: false },
    caption: mongoose.Schema.Types.Mixed,
    clip: mongoose.Schema.Types.Mixed,
    objects: mongoose.Schema.Types.Mixed,
    faces: mongoose.Schema.Types.Mixed,
    emotions: mongoose.Schema.Types.Mixed,
    ocr: mongoose.Schema.Types.Mixed,
    aesthetic: mongoose.Schema.Types.Mixed,
  },
  { timestamps: true }
);

ImageMetadataSchema.index({ memoryId: 1, imageId: 1 }, { unique: true });
ImageMetadataSchema.index({ userId: 1, memSpaceId: 1 });
ImageMetadataSchema.index({ memSpaceId: 1, capturedAt: -1 });

const ImageMetadata = mongoose.model("ImageMetadata", ImageMetadataSchema);
export default ImageMetadata;