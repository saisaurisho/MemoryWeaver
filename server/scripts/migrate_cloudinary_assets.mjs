/**
 * MEMORYWEAVER CLOUDINARY ASSET MIGRATION TOOL
 *
 * POLICY NOTE:
 * Existing 95 legacy Cloudinary assets are intentionally grandfathered and
 * preserved as public assets by explicit product design. Live migration (--apply)
 * is intentionally deferred to avoid mutating deployed production references.
 *
 * All NEW user uploads strictly use Cloudinary type: 'authenticated' and are
 * protected by MemoryWeaver authorization + signed capability URLs.
 *
 * This tool is kept for dry-run inspection, inventorying, and optional future maintenance.
 */

import "../env.js";
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";
import Memory from "../models/Memory.js";
import Document from "../models/Document.js";
import { isCloudinaryUrl, parseCloudinaryMetadata } from "../utils/cloudinarySecurity.js";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

async function run() {
  const args = process.argv.slice(2);
  const isApply = args.includes("--apply");
  const isRevert = args.includes("--revert");
  const isDryRun = !isApply && !isRevert;

  console.log("==================================================================");
  console.log("MEMORYWEAVER CLOUDINARY ASSET MIGRATION TOOL");
  console.log(`MODE: ${isDryRun ? "DRY-RUN (No changes applied)" : isRevert ? "REVERT (authenticated -> upload)" : "APPLY (upload -> authenticated)"}`);
  console.log("==================================================================");

  await mongoose.connect(process.env.MONGODB_URI);

  const memories = await Memory.find().lean();
  const documents = await Document.find().lean();

  const assetMap = new Map();

  // 1. Gather all Memory media items
  for (const m of memories) {
    const memUserId = String(m.userId);
    const memId = String(m._id);

    const items = [...(m.media || [])];
    (m.timeline || []).forEach((e) => {
      if (Array.isArray(e.media)) items.push(...e.media);
    });

    for (const item of items) {
      const url = item.url || "";
      if (!isCloudinaryUrl(url)) continue;

      const meta = parseCloudinaryMetadata(url);
      const publicId = item.publicId || meta?.publicId;
      if (!publicId) continue;

      let resourceType = item.resourceType || meta?.resourceType;
      if (!resourceType || resourceType === "auto") {
        if (item.mimeType?.startsWith("video/") || /\.(mp4|mov|webm|mkv)$/i.test(url)) {
          resourceType = "video";
        } else if (item.mimeType?.startsWith("image/") || /\.(jpg|jpeg|png|webp|gif|heic)$/i.test(url)) {
          resourceType = "image";
        } else {
          resourceType = "raw";
        }
      }

      const existing = assetMap.get(publicId) || {
        publicId,
        resourceType,
        deliveryType: url.includes("/authenticated/") ? "authenticated" : "upload",
        userIds: new Set(),
        memories: new Set(),
        documents: new Set(),
        sampleUrl: url,
      };

      existing.userIds.add(memUserId);
      existing.memories.add(memId);
      assetMap.set(publicId, existing);
    }

    if (m.coverImage && isCloudinaryUrl(m.coverImage)) {
      const meta = parseCloudinaryMetadata(m.coverImage);
      const publicId = meta?.publicId;
      if (publicId && !assetMap.has(publicId)) {
        assetMap.set(publicId, {
          publicId,
          resourceType: meta.resourceType || "image",
          deliveryType: m.coverImage.includes("/authenticated/") ? "authenticated" : "upload",
          userIds: new Set([memUserId]),
          memories: new Set([memId]),
          documents: new Set(),
          sampleUrl: m.coverImage,
        });
      }
    }
  }

  // 2. Gather all Document items
  for (const d of documents) {
    const docUserId = String(d.userId);
    const docId = String(d._id);
    const url = d.url || "";
    if (!isCloudinaryUrl(url)) continue;

    const meta = parseCloudinaryMetadata(url);
    const publicId = d.publicId || meta?.publicId;
    if (!publicId) continue;

    const existing = assetMap.get(publicId) || {
      publicId,
      resourceType: "raw",
      deliveryType: url.includes("/authenticated/") ? "authenticated" : "upload",
      userIds: new Set(),
      memories: new Set(),
      documents: new Set(),
      sampleUrl: url,
    };

    existing.userIds.add(docUserId);
    existing.documents.add(docId);
    assetMap.set(publicId, existing);
  }

  const assets = Array.from(assetMap.values());

  // Classification summary
  const summary = {
    total: assets.length,
    byResourceType: { image: 0, video: 0, raw: 0 },
    byDeliveryType: { upload: 0, authenticated: 0 },
    associatedWithMemory: 0,
    associatedWithDocument: 0,
  };

  assets.forEach((a) => {
    summary.byResourceType[a.resourceType] = (summary.byResourceType[a.resourceType] || 0) + 1;
    summary.byDeliveryType[a.deliveryType] = (summary.byDeliveryType[a.deliveryType] || 0) + 1;
    if (a.memories.size > 0) summary.associatedWithMemory++;
    if (a.documents.size > 0) summary.associatedWithDocument++;
  });

  console.log("\n--- ASSET CLASSIFICATION SUMMARY ---");
  console.log(`Total Protected Cloudinary Assets: ${summary.total}`);
  console.log(`By Resource Type: Images: ${summary.byResourceType.image}, Videos: ${summary.byResourceType.video}, Documents (raw): ${summary.byResourceType.raw}`);
  console.log(`Current Delivery Type: Upload (Public): ${summary.byDeliveryType.upload}, Authenticated (Protected): ${summary.byDeliveryType.authenticated}`);
  console.log(`Referenced By: Memories: ${summary.associatedWithMemory}, Documents: ${summary.associatedWithDocument}`);
  console.log("------------------------------------\n");

  if (isDryRun) {
    console.log("DRY-RUN COMPLETE. No assets were modified.");
    console.log("To apply migration to authenticated delivery type, run with: node server/scripts/migrate_cloudinary_assets.mjs --apply");
    await mongoose.disconnect();
    return;
  }

  let successCount = 0;
  let errorCount = 0;

  const fromType = isRevert ? "authenticated" : "upload";
  const toType = isRevert ? "upload" : "authenticated";

  for (const a of assets) {
    if (a.deliveryType === toType) {
      console.log(`[SKIP] Asset already ${toType}: ${a.publicId}`);
      continue;
    }

    try {
      console.log(`[MIGRATE] ${a.publicId} (${a.resourceType}) ${fromType} -> ${toType}...`);
      await cloudinary.uploader.rename(a.publicId, a.publicId, {
        from_type: fromType,
        to_type: toType,
        resource_type: a.resourceType,
      });

      // Update references in MongoDB
      const oldSub = `/${fromType}/`;
      const newSub = `/${toType}/`;

      await Memory.updateMany(
        { "media.publicId": a.publicId },
        { $set: { "media.$[elem].url": a.sampleUrl.replace(oldSub, newSub) } },
        { arrayFilters: [{ "elem.publicId": a.publicId }] }
      );

      await Document.updateMany(
        { publicId: a.publicId },
        { $set: { url: a.sampleUrl.replace(oldSub, newSub) } }
      );

      successCount++;
    } catch (err) {
      errorCount++;
      console.error(`[ERROR] Failed to migrate ${a.publicId}:`, err.message);
    }
  }

  console.log("\n==================================================================");
  console.log(`MIGRATION SUMMARY: Success: ${successCount} | Failed: ${errorCount}`);
  console.log("==================================================================");

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("Migration script failed:", err);
  process.exit(1);
});
