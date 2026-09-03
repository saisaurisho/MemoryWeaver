import dotenv from "dotenv";
import mongoose from "mongoose";
import Memory from "../models/Memory.js";
import Document from "../models/Document.js";
import { getMediaKind } from "../utils/media.js";

dotenv.config();

const uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/memoryweaver";

const run = async () => {
  await mongoose.connect(uri);
  const memories = await Memory.find({}).lean();
  const operations = [];
  for (const memory of memories) {
    for (const media of memory.media || []) {
      if (getMediaKind(media) !== "document" || !media.id) continue;
      operations.push({
        updateOne: {
          filter: { memoryId: memory._id, mediaId: media.id },
          update: { $setOnInsert: {
            userId: memory.userId,
            memSpaceId: memory.memSpaceId,
            memoryId: memory._id,
            mediaId: media.id,
            name: media.originalname || media.caption || "Document",
            mimeType: media.mimeType,
            size: media.size,
            url: media.url,
            publicId: media.publicId,
            source: media.source === "Google Drive" ? "google_drive" : "local",
            externalFileId: media.sourceMediaId,
            status: "uploaded",
          } },
          upsert: true,
        },
      });
    }
  }
  if (operations.length > 0) await Document.bulkWrite(operations, { ordered: false });
  console.log(`Backfilled ${operations.length} document records.`);
};

run().catch((error) => { console.error("Document backfill failed:", error); process.exitCode = 1; }).finally(() => mongoose.connection.close());
