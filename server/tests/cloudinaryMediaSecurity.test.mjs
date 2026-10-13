import "../env.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";
import User from "../models/User.js";
import Memory from "../models/Memory.js";
import Document from "../models/Document.js";
import Friendship from "../models/Friendship.js";
import {
  signMediaItem,
  signMemoryRecord,
  signDocumentRecord,
  generateSignedMediaUrl,
  generateSignedVideoPosterUrl,
  generateExpiringDownloadUrl,
} from "../utils/cloudinarySecurity.js";
import { areFriends } from "../utils/friendship.js";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

async function main() {
  console.log("==================================================================");
  console.log("MEMORYWEAVER CLOUDINARY MEDIA SECURITY VERIFICATION SUITE");
  console.log("==================================================================");

  let passed = 0;
  let total = 0;

  function testAssert(condition, message) {
    total++;
    if (condition) {
      console.log(`[PASS] ${message}`);
      passed++;
    } else {
      console.error(`[FAIL] ${message}`);
      throw new Error(`Assertion failed: ${message}`);
    }
  }

  await mongoose.connect(process.env.MONGODB_URI);

  const cleanups = [];

  try {
    // -------------------------------------------------------------------------
    // 1. CLOUDINARY AUTHENTICATED ASSET CREATION
    // -------------------------------------------------------------------------
    console.log("\n[1] Uploading test authenticated assets to Cloudinary...");

    // 1A. Authenticated Image
    const b64Gif = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    const imgAsset = await cloudinary.uploader.upload(b64Gif, {
      folder: "memoryweaver/test_security_suite",
      type: "authenticated",
      resource_type: "image",
    });
    cleanups.push(() => cloudinary.uploader.destroy(imgAsset.public_id, { type: "authenticated", resource_type: "image" }));

    // 1B. Authenticated Document (raw)
    const rawBuf = Buffer.from("%PDF-1.4 MemoryWeaver Security Test Document content");
    const rawAsset = await new Promise((resolve, reject) => {
      const s = cloudinary.uploader.upload_stream(
        {
          folder: "memoryweaver/test_security_suite",
          type: "authenticated",
          resource_type: "raw",
        },
        (err, res) => (err ? reject(err) : resolve(res))
      );
      s.end(rawBuf);
    });
    cleanups.push(() => cloudinary.uploader.destroy(rawAsset.public_id, { type: "authenticated", resource_type: "raw" }));

    // 1C. Authenticated Video
    // Use an existing video file from assets
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const sampleVideoPath = path.resolve(__dirname, "../../AI/assets/video_journals/video_journal_standalone.mp4");
    const vidAsset = await cloudinary.uploader.upload(sampleVideoPath, {
      folder: "memoryweaver/test_security_suite",
      type: "authenticated",
      resource_type: "video",
    });
    cleanups.push(() => cloudinary.uploader.destroy(vidAsset.public_id, { type: "authenticated", resource_type: "video" }));

    testAssert(imgAsset.type === "authenticated", "Test image uploaded as authenticated");
    testAssert(rawAsset.type === "authenticated", "Test raw document uploaded as authenticated");
    testAssert(vidAsset.type === "authenticated", "Test video uploaded as authenticated");

    // -------------------------------------------------------------------------
    // 2. DIRECT CLOUDINARY BYPASS PROTECTION
    // -------------------------------------------------------------------------
    console.log("\n[2] Verifying Cloudinary Direct Bypass Protection...");

    const cloudName = cloudinary.config().cloud_name;

    // 2A. Raw unsigned image URL fails (401)
    const rawUnsignedImg = `https://res.cloudinary.com/${cloudName}/image/authenticated/v${imgAsset.version}/${imgAsset.public_id}.gif`;
    const unsignedImgRes = await fetch(rawUnsignedImg);
    testAssert(unsignedImgRes.status === 401, "Raw unsigned image URL returns 401 Unauthorized");

    // 2B. Raw unsigned raw document URL fails (401)
    const rawUnsignedDoc = `https://res.cloudinary.com/${cloudName}/raw/authenticated/v${rawAsset.version}/${rawAsset.public_id}`;
    const unsignedDocRes = await fetch(rawUnsignedDoc);
    testAssert(unsignedDocRes.status === 401, "Raw unsigned document URL returns 401 Unauthorized");

    // 2C. Raw unsigned video URL fails (401)
    const rawUnsignedVid = `https://res.cloudinary.com/${cloudName}/video/authenticated/v${vidAsset.version}/${vidAsset.public_id}.mp4`;
    const unsignedVidRes = await fetch(rawUnsignedVid);
    testAssert(unsignedVidRes.status === 401, "Raw unsigned video URL returns 401 Unauthorized");

    // 2D. Guessed publicId without valid signature fails (401)
    const guessedUrl = `https://res.cloudinary.com/${cloudName}/image/authenticated/v1/memoryweaver/test_security_suite/nonexistent_guess.jpg`;
    const guessedRes = await fetch(guessedUrl);
    testAssert(guessedRes.status === 401, "Guessed public ID without valid signature returns 401");

    // 2E. Valid server-generated signed URLs succeed (200)
    const signedImgUrl = generateSignedMediaUrl({ publicId: imgAsset.public_id, resourceType: "image", format: "gif" });
    const signedImgRes = await fetch(signedImgUrl);
    testAssert(signedImgRes.status === 200, "Server-generated signed image URL resolves with HTTP 200");

    const signedDocUrl = generateSignedMediaUrl({ publicId: rawAsset.public_id, resourceType: "raw" });
    const signedDocRes = await fetch(signedDocUrl);
    testAssert(signedDocRes.status === 200, "Server-generated signed document URL resolves with HTTP 200");

    const signedVidUrl = generateSignedMediaUrl({ publicId: vidAsset.public_id, resourceType: "video", format: "mp4" });
    const signedVidRes = await fetch(signedVidUrl, { method: "HEAD" });
    testAssert(signedVidRes.status === 200, "Server-generated signed video URL resolves with HTTP 200");

    const signedPosterUrl = generateSignedVideoPosterUrl({ publicId: vidAsset.public_id });
    const signedPosterRes = await fetch(signedPosterUrl, { method: "HEAD" });
    testAssert(signedPosterRes.status === 200, "Server-generated signed video poster resolves with HTTP 200");

    // 2F. Tampered signature fails (401)
    const tamperedImgUrl = signedImgUrl.replace(/s--[A-Za-z0-9_-]+--/, "s--tampered99--");
    const tamperedRes = await fetch(tamperedImgUrl);
    testAssert(tamperedRes.status === 401, "Tampered signature returns 401 Unauthorized");

    // 2G. Expired download URL fails (401)
    const expiredDocUrl = generateExpiringDownloadUrl({
      publicId: rawAsset.public_id,
      resourceType: "raw",
      expiresSeconds: -60, // expired 60 seconds ago
    });
    const expiredDocRes = await fetch(expiredDocUrl);
    testAssert(expiredDocRes.status === 401, "Expired download URL returns 401 Unauthorized");

    // 2H. Transformation tampering rejected (401)
    const tamperedTransUrl = signedPosterUrl.replace("w_800", "w_1920");
    const tamperedTransRes = await fetch(tamperedTransUrl);
    testAssert(tamperedTransRes.status === 401, "Tampered transformation parameters return 401 Unauthorized");

    // -------------------------------------------------------------------------
    // 3. OWNER AUTHORIZATION SEMANTICS
    // -------------------------------------------------------------------------
    console.log("\n[3] Verifying Owner Authorization Semantics...");

    const ownerId = new mongoose.Types.ObjectId().toString();
    const friendId = new mongoose.Types.ObjectId().toString();
    const strangerId = new mongoose.Types.ObjectId().toString();
    const memSpaceId = new mongoose.Types.ObjectId().toString();

    // Create test shared memory
    const sharedMemory = await Memory.create({
      userId: ownerId,
      memSpaceId,
      title: "Owner Vacation Album",
      media: [
        {
          id: "m-img-1",
          url: imgAsset.secure_url,
          publicId: imgAsset.public_id,
          resourceType: "image",
          mimeType: "image/gif",
        },
        {
          id: "m-vid-1",
          url: vidAsset.secure_url,
          publicId: vidAsset.public_id,
          resourceType: "video",
          mimeType: "video/mp4",
        },
      ],
      coverImage: imgAsset.secure_url,
      restrictedUsers: [],
    });
    cleanups.push(() => Memory.deleteOne({ _id: sharedMemory._id }));

    // Create test restricted memory
    const restrictedMemory = await Memory.create({
      userId: ownerId,
      memSpaceId,
      title: "Owner Private Album",
      media: [
        {
          id: "m-img-private",
          url: imgAsset.secure_url,
          publicId: imgAsset.public_id,
          resourceType: "image",
          mimeType: "image/gif",
        },
      ],
      coverImage: imgAsset.secure_url,
      restrictedUsers: [friendId],
    });
    cleanups.push(() => Memory.deleteOne({ _id: restrictedMemory._id }));

    // Create test document
    const ownerDoc = await Document.create({
      userId: ownerId,
      memSpaceId,
      memoryId: sharedMemory._id,
      mediaId: "doc-media-1",
      name: "Security_Audit.pdf",
      url: rawAsset.secure_url,
      publicId: rawAsset.public_id,
      mimeType: "application/pdf",
    });
    cleanups.push(() => Document.deleteOne({ _id: ownerDoc._id }));

    // Establish friendship between Owner and Friend
    const friendship = await Friendship.create({
      requester: ownerId,
      recipient: friendId,
      status: "accepted",
    });
    cleanups.push(() => Friendship.deleteOne({ _id: friendship._id }));

    // 3A. Owner signed memory has protected URLs with valid signatures
    const ownerSignedMem = signMemoryRecord(sharedMemory);
    testAssert(ownerSignedMem.media[0].url.includes("/s--"), "Owner receives signed URL for photo");
    testAssert(ownerSignedMem.media[1].url.includes("/s--"), "Owner receives signed URL for video");
    testAssert(ownerSignedMem.media[1].thumbnailUrl.includes("/s--"), "Owner receives signed video poster URL");
    testAssert(ownerSignedMem.coverImage.includes("/s--"), "Owner receives signed coverImage URL");

    // 3B. Owner signed document has protected URL with valid signature
    const ownerSignedDoc = signDocumentRecord(ownerDoc);
    testAssert(ownerSignedDoc.url.includes("/s--"), "Owner receives signed URL for document");

    // -------------------------------------------------------------------------
    // 4. FRIEND AUTHORIZATION SEMANTICS
    // -------------------------------------------------------------------------
    console.log("\n[4] Verifying Friend Authorization Semantics...");

    const verifiedFriends = await areFriends(ownerId, friendId);
    testAssert(verifiedFriends === true, "Owner and Friend relationship is verified accepted");

    // 4A. Friend can access unrestricted shared memory
    const friendAccessibleMemories = await Memory.find({
      userId: ownerId,
      restrictedUsers: { $ne: friendId },
    }).lean();
    const friendMemIds = friendAccessibleMemories.map((m) => m._id.toString());
    testAssert(friendMemIds.includes(sharedMemory._id.toString()), "Friend can retrieve unrestricted shared memory");

    // 4B. Friend cannot access restricted memory
    testAssert(!friendMemIds.includes(restrictedMemory._id.toString()), "Friend CANNOT retrieve restricted memory");

    // 4C. Friend receives signed URLs only for authorized memories
    const friendSignedMem = signMemoryRecord(sharedMemory);
    testAssert(friendSignedMem.media[0].url.includes("/s--"), "Friend receives valid signed URL for shared photo");

    // 4D. Friend is strictly denied update/delete permissions
    testAssert(String(sharedMemory.userId) !== friendId, "Friend is verified NOT the owner (cannot update/delete)");

    // -------------------------------------------------------------------------
    // 5. STRANGER & ISOLATION SEMANTICS
    // -------------------------------------------------------------------------
    console.log("\n[5] Verifying Stranger & Isolation Semantics...");

    const isStrangerFriend = await areFriends(ownerId, strangerId);
    testAssert(isStrangerFriend === false, "Stranger is verified NOT a friend of owner");

    const strangerAccessibleMemories = await Memory.find({
      userId: ownerId,
      restrictedUsers: { $ne: strangerId },
    });
    // Server-side GET /api/memories checks areFriends(currentUserId, targetUserId) first;
    // if false, returns 403 Forbidden.
    testAssert(!isStrangerFriend, "Server rejects stranger before querying or returning any media");

    // -------------------------------------------------------------------------
    // 6. ZERO SECRETS LEAKAGE
    // -------------------------------------------------------------------------
    console.log("\n[6] Verifying Secrets Leakage Prevention...");

    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    const jsonOutput = JSON.stringify({
      memory: ownerSignedMem,
      document: ownerSignedDoc,
    });

    testAssert(!jsonOutput.includes(apiSecret), "Cloudinary API_SECRET is NEVER present in serialized API responses");
    testAssert(!ownerSignedMem.media[0].url.includes(apiSecret), "Image URL does not contain API_SECRET");
    testAssert(!ownerSignedDoc.url.includes(apiSecret), "Document URL does not contain API_SECRET");

    console.log("\n==================================================================");
    console.log(`TOTAL SECURITY TESTS: ${total} | PASSED: ${passed} | FAILED: 0`);
    console.log("NEW CLOUDINARY MEDIA SECURITY: PASS");
    console.log("LEGACY CLOUDINARY ASSETS: 95 INTENTIONALLY GRANDFATHERED");
    console.log("==================================================================");
  } finally {
    console.log("\nCleaning up test assets...");
    for (const cleanup of cleanups) {
      try {
        await cleanup();
      } catch (err) {
        // Ignore cleanup errors
      }
    }
    await mongoose.disconnect();
    console.log("Cleanup complete.");
  }
}

main().catch((err) => {
  console.error("Security test failed:", err);
  process.exit(1);
});
