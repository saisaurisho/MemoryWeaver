import mongoose from "mongoose";

const DocumentPageSchema = new mongoose.Schema({
  pageNumber: { type: Number, required: true },
  text: { type: String, required: true },
  origin: { type: String, enum: ["embedded", "ocr"], default: "embedded" },
}, { _id: false });

const DocumentChunkSchema = new mongoose.Schema({
  chunkIndex: { type: Number, required: true },
  pageStart: { type: Number, required: true },
  pageEnd: { type: Number, required: true },
  text: { type: String, required: true },
  characterCount: Number,
}, { _id: false });

// This is deliberately separate from extraction/pages/chunks.  Those fields are
// the AI representation of a document; preview is a derived, human-facing PDF.
const DocumentPreviewSchema = new mongoose.Schema({
  status: { type: String, enum: ["ready", "failed"], default: undefined },
  format: { type: String, enum: ["pdf"], default: undefined },
  path: String,
  generatedAt: Date,
  sourceVersion: String,
  error: String,
}, { _id: false });

const DocumentSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    memSpaceId: { type: String, required: true, index: true },
    memoryId: { type: mongoose.Schema.Types.ObjectId, ref: "Memory", required: true, index: true },
    mediaId: { type: String, required: true },
    name: { type: String, required: true },
    mimeType: String,
    size: Number,
    url: String,
    publicId: String,
    source: { type: String, enum: ["local", "google_drive"], default: "local" },
    externalFileId: String,
    status: { type: String, enum: ["uploaded", "processing", "ready", "failed"], default: "uploaded" },
    processingError: String,
    extractionStatus: { type: String, enum: ["pending", "processing", "complete", "failed"], default: "pending" },
    extractedText: String,
    pageCount: Number,
    extractedAt: Date,
    pages: [DocumentPageSchema],
    chunks: [DocumentChunkSchema],
    normalizationStatus: { type: String, enum: ["pending", "processing", "complete", "failed"], default: "pending" },
    chunkingStatus: { type: String, enum: ["pending", "processing", "complete", "failed"], default: "pending" },
    ocrStatus: { type: String, enum: ["not_needed", "pending", "processing", "complete", "failed"], default: "pending" },
    detectedScanned: Boolean,
    ocrPages: [Number],
    embeddingStatus: { type: String, enum: ["pending", "processing", "complete", "failed"], default: "pending" },
    indexStatus: { type: String, enum: ["pending", "processing", "complete", "failed"], default: "pending" },
    indexedChunkCount: Number,
    embeddingDimension: Number,
    preview: DocumentPreviewSchema,
  },
  { timestamps: true }
);

DocumentSchema.index({ memoryId: 1, mediaId: 1 }, { unique: true });
DocumentSchema.index({ userId: 1, memSpaceId: 1, createdAt: -1 });
DocumentSchema.index({ memSpaceId: 1, status: 1 });
DocumentSchema.index({ userId: 1, status: 1 });

const Document = mongoose.model("Document", DocumentSchema);
export default Document;
