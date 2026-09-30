import "../env.js";
import mongoose from "mongoose";
import ImageMetadata from "../models/ImageMetadata.js";
import Memory from "../models/Memory.js";

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/memoryweaver";

// Parse CLI flags
const args = process.argv.slice(2);
const isDryRun = args.includes("--dry-run");

let limit = null;
const limitArgIdx = args.findIndex((arg) => arg === "--limit" || arg.startsWith("--limit="));
if (limitArgIdx !== -1) {
  if (args[limitArgIdx].startsWith("--limit=")) {
    limit = parseInt(args[limitArgIdx].split("=")[1], 10);
  } else if (args[limitArgIdx + 1]) {
    limit = parseInt(args[limitArgIdx + 1], 10);
  }
}
if (limit !== null && (isNaN(limit) || limit <= 0)) {
  console.error("Invalid --limit value provided. Must be a positive integer.");
  process.exit(1);
}

async function run() {
  console.log("==================================================");
  console.log("  ImageMetadata capturedAt Backfill Migration     ");
  console.log(`  Mode: ${isDryRun ? "DRY RUN (no database writes)" : "LIVE EXECUTION (writing to MongoDB)"}`);
  if (limit) console.log(`  Limit: ${limit} documents`);
  console.log("==================================================");

  let scanned = 0;
  let backfilled = 0;
  let skippedAlreadyPopulated = 0;
  let skippedMemoryMissing = 0;
  let skippedMediaMissing = 0;
  let skippedTimestampMissing = 0;
  let failed = 0;

  try {
    console.log("Connecting to MongoDB...");
    await mongoose.connect(MONGODB_URI);
    console.log("Connected to MongoDB successfully.\n");

    // Build cursor
    let query = ImageMetadata.find({}).sort({ _id: 1 });
    if (limit) {
      query = query.limit(limit);
    }

    const cursor = query.cursor();
    const memoryCache = new Map();

    for (let doc = await cursor.next(); doc != null; doc = await cursor.next()) {
      scanned++;

      try {
        // 1. Check if already populated with a non-empty string
        if (doc.capturedAt && typeof doc.capturedAt === "string" && doc.capturedAt.trim().length > 0) {
          skippedAlreadyPopulated++;
          continue;
        }

        // 2. Fetch parent memory
        const memoryIdStr = doc.memoryId ? doc.memoryId.toString() : null;
        if (!memoryIdStr) {
          skippedMemoryMissing++;
          continue;
        }

        let memory = memoryCache.get(memoryIdStr);
        if (memory === undefined) {
          try {
            memory = await Memory.findById(memoryIdStr).select("media timeline").lean();
            memoryCache.set(memoryIdStr, memory || null);
          } catch {
            memory = null;
            memoryCache.set(memoryIdStr, null);
          }
        }

        if (!memory) {
          skippedMemoryMissing++;
          continue;
        }

        // 3. Match media item by ID or URL
        const allMedia = [
          ...(Array.isArray(memory.media) ? memory.media : []),
          ...(Array.isArray(memory.timeline) ? memory.timeline.flatMap((t) => t.media || []) : []),
        ];

        const match = allMedia.find((m) => {
          if (m.id && m.id === doc.imageId) return true;
          if (m._id && m._id.toString() === doc.imageId) return true;
          return false;
        }) || (doc.url ? allMedia.find((m) => m.url && m.url === doc.url) : null);

        if (!match) {
          skippedMediaMissing++;
          continue;
        }

        // 4. Resolve capturedAt or timestamp
        let resolvedTime = null;
        if (typeof match.capturedAt === "string" && match.capturedAt.trim().length > 0) {
          resolvedTime = match.capturedAt.trim();
        } else if (typeof match.timestamp === "string" && match.timestamp.trim().length > 0) {
          resolvedTime = match.timestamp.trim();
        }

        if (!resolvedTime) {
          skippedTimestampMissing++;
          continue;
        }

        // 5. Update ImageMetadata
        if (!isDryRun) {
          await ImageMetadata.updateOne(
            { _id: doc._id },
            { $set: { capturedAt: resolvedTime } }
          );
        }

        backfilled++;
      } catch (docErr) {
        console.error(`[Error] Document ID ${doc._id}: ${docErr.message}`);
        failed++;
      }
    }

    console.log("\n==================================================");
    console.log("  Migration Summary");
    console.log("==================================================");
    console.log(`  Scanned:                   ${scanned}`);
    console.log(`  Backfilled:                ${backfilled}`);
    console.log(`  Skipped: already populated: ${skippedAlreadyPopulated}`);
    console.log(`  Skipped: Memory missing:   ${skippedMemoryMissing}`);
    console.log(`  Skipped: media missing:    ${skippedMediaMissing}`);
    console.log(`  Skipped: timestamp missing: ${skippedTimestampMissing}`);
    console.log(`  Failed:                    ${failed}`);
    console.log("==================================================");

  } catch (err) {
    console.error("Migration fatal error:", err);
    process.exitCode = 1;
  } finally {
    try {
      await mongoose.disconnect();
      console.log("MongoDB connection closed.");
    } catch {
      // Ignore disconnect errors
    }
  }
}

run();
