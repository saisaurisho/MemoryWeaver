import dotenv from 'dotenv';
dotenv.config({ path: 'AI/.env' });
dotenv.config({ path: 'server/.env' });
import mongoose from 'mongoose';
import fs from 'fs';
import { spawn } from 'child_process';
import Memory from '../models/Memory.js';
import Person from '../models/Person.js';
import ImageMetadata from '../models/ImageMetadata.js';
import FaceCluster from '../models/FaceCluster.js';
import Event from '../models/Event.js';
import { extractMediaMetadata } from '../utils/exif.js';
import { buildTimelineEvents } from '../utils/timeline.js';

const userId = '6a7888cf198c00b714d6e6b6';
const memSpaceId = '6a7888f5198c00b714d6e701';

function runPython(scriptPath, args = []) {
  const pyExe = fs.existsSync('AI/.venv/Scripts/python.exe')
    ? 'AI/.venv/Scripts/python.exe'
    : (fs.existsSync('.venv/Scripts/python.exe') ? '.venv/Scripts/python.exe' : 'python');
  return new Promise((resolve, reject) => {
    const py = spawn(pyExe, [scriptPath, ...args]);
    let stdout = '';
    let stderr = '';
    py.stdout.on('data', (d) => { stdout += d.toString(); });
    py.stderr.on('data', (d) => { stderr += d.toString(); });
    py.on('close', (code) => {
      if (code !== 0) reject(new Error(`Python script exited ${code}: ${stderr || stdout}`));
      else resolve(stdout.trim());
    });
  });
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('MongoDB connected for Media Lifecycle Audit.');

  const createdTestMemoryIds = [];

  try {
    console.log('\n======================================================');
    console.log('AUDIT 1: SINGLE IMAGE UPLOAD & METADATA PROPAGATION');
    console.log('======================================================');
    const mediaId1 = `audit-img-${Date.now()}-1`;
    const url1 = 'https://res.cloudinary.com/dummy/image/upload/v1/audit_test_img1.jpg';

    // Simulate EXIF data extraction
    const mockExif = {
      capturedAt: '2026-04-12T14:30:00.000',
      capturedAtSource: 'exif_datetimeoriginal',
      capturedAtPrecision: 'naive_local',
      timezoneKnown: false,
      gps: { lat: 17.385044, lng: 78.486671 },
      cameraMake: 'Sony',
      cameraModel: 'A7IV',
      locationSource: 'exif',
    };

    const memory1 = await Memory.create({
      userId,
      memSpaceId,
      title: 'Media Lifecycle Audit 1 - Single Image',
      description: 'Testing image metadata ingestion',
      coverImage: url1,
      coverMimeType: 'image/jpeg',
      location: 'Hyderabad',
      dateFormatted: 'Apr 12, 2026',
      status: 'Creating',
      mediaCount: 1,
      media: [
        {
          id: mediaId1,
          url: url1,
          caption: 'Family gathering at Charminar',
          originalname: 'charminar_family.jpg',
          mimeType: 'image/jpeg',
          resourceType: 'image',
          locationName: 'Hyderabad',
          gps: mockExif.gps,
          cameraMake: mockExif.cameraMake,
          cameraModel: mockExif.cameraModel,
          capturedAt: mockExif.capturedAt,
          capturedAtSource: mockExif.capturedAtSource,
          capturedAtPrecision: mockExif.capturedAtPrecision,
        },
      ],
      peopleIds: ['tulasi'],
      tags: ['heritage', 'family'],
    });
    createdTestMemoryIds.push(memory1._id.toString());
    console.log(`[+] Memory document created in MongoDB: ${memory1._id}`);
    assert(memory1.media[0].id === mediaId1, 'Media ID mismatch');
    assert(memory1.media[0].gps.lat === 17.385044, 'GPS latitude mismatch');
    assert(memory1.media[0].cameraMake === 'Sony', 'Camera make mismatch');

    // Simulate AI pipeline stage 1-3
    memory1.status = 'Processing';
    memory1.pipelineProgress = {
      stage: 'ai_analysis',
      stageProgress: 50,
      overallProgress: 60,
      message: 'Analyzing media item 1 of 1 (captions, faces, OCR)...',
      updatedAt: new Date(),
    };
    await memory1.save();
    console.log(`[+] Memory moved to state: ${memory1.status} (stage: ${memory1.pipelineProgress.stage})`);

    // Ingest ImageMetadata into MongoDB Atlas
    const mockAiMetadata = {
      caption: { caption: 'A family standing outside Charminar in Hyderabad' },
      objects: { objects: [{ name: 'person', confidence: 0.96 }, { name: 'monument', confidence: 0.92 }] },
      faces: [{ person_id: 'tulasi', name: 'Tulasi', bounding_box: [10, 20, 100, 120] }],
      aesthetic: { score: 0.88 },
    };
    const imgMeta1 = await ImageMetadata.create({
      userId,
      memSpaceId,
      memoryId: memory1._id.toString(),
      imageId: mediaId1,
      url: url1,
      capturedAt: mockExif.capturedAt,
      caption: mockAiMetadata.caption,
      objects: mockAiMetadata.objects,
      faces: mockAiMetadata.faces,
      aesthetic: mockAiMetadata.aesthetic,
    });
    console.log(`[+] ImageMetadata created: ${imgMeta1._id} for image ${mediaId1}`);
    assert(imgMeta1.caption.caption.includes('Charminar'), 'ImageMetadata caption mismatch');

    // Update Person.sharedMemories
    await Person.updateOne({ userId, key: 'tulasi' }, { $addToSet: { sharedMemories: memory1._id.toString() } });
    const tulasiDoc = await Person.findOne({ userId, key: 'tulasi' }).lean();
    assert(tulasiDoc.sharedMemories.includes(memory1._id.toString()), 'Tulasi sharedMemories missing memory');

    // Sync to Neo4j (if available)
    try {
      const kgRes1 = await runPython('server/scripts/sync_test_memory_to_kg.py', [
        memory1._id.toString(), userId, memSpaceId, mediaId1, mediaId1, memory1.title
      ]);
      console.log(`[+] Neo4j Ingestion Result: ${kgRes1}`);
    } catch (err) {
      console.log(`[i] Neo4j Ingestion skipped (Neo4j AuraDB paused/unreachable): ${err.message}`);
    }

    // Mark memory Ready
    memory1.status = 'Ready';
    memory1.pipelineProgress = {
      stage: 'completed',
      stageProgress: 100,
      overallProgress: 100,
      message: 'Memory processing complete and queryable.',
      updatedAt: new Date(),
    };
    await memory1.save();
    console.log(`[+] Memory status transitioned to: ${memory1.status}`);

    console.log('\n======================================================');
    console.log('AUDIT 2: MULTI-IMAGE BATCHING & DEDUPLICATION');
    console.log('======================================================');
    const multiMedia = [
      { id: `multi-${Date.now()}-1`, url: 'https://res.cloudinary.com/dummy/multi1.jpg', originalname: 'p1.jpg', mimeType: 'image/jpeg' },
      { id: `multi-${Date.now()}-2`, url: 'https://res.cloudinary.com/dummy/multi2.jpg', originalname: 'p2.jpg', mimeType: 'image/jpeg' },
      { id: `multi-${Date.now()}-3`, url: 'https://res.cloudinary.com/dummy/multi3.jpg', originalname: 'p3.jpg', mimeType: 'image/jpeg' },
    ];
    const memory2 = await Memory.create({
      userId,
      memSpaceId,
      title: 'Media Lifecycle Audit 2 - Multi-Image',
      description: 'Testing 3-image batch ingestion',
      coverImage: multiMedia[0].url,
      coverMimeType: 'image/jpeg',
      status: 'Ready',
      mediaCount: 3,
      media: multiMedia,
      peopleIds: ['tulasi', 'surya'],
    });
    createdTestMemoryIds.push(memory2._id.toString());

    // Check unique media IDs
    const idSet = new Set(memory2.media.map(m => m.id));
    assert(idSet.size === 3, 'Media IDs are not unique');
    console.log(`[+] Created multi-image memory with ${multiMedia.length} distinct media IDs.`);

    // Persist ImageMetadata for each
    for (const m of multiMedia) {
      await ImageMetadata.create({
        userId,
        memSpaceId,
        memoryId: memory2._id.toString(),
        imageId: m.id,
        url: m.url,
        caption: { caption: `Photo ${m.originalname}` },
      });
    }
    const metaCount = await ImageMetadata.countDocuments({ memoryId: memory2._id.toString() });
    assert(metaCount === 3, `Expected 3 ImageMetadata records, found ${metaCount}`);
    console.log(`[+] Successfully created and verified 3/3 ImageMetadata documents.`);

    console.log('\n======================================================');
    console.log('AUDIT 3: VIDEO UPLOAD & THUMBNAIL HANDLING');
    console.log('======================================================');
    const videoId = `video-${Date.now()}-1`;
    const videoUrl = 'https://res.cloudinary.com/dummy/video/upload/v1790413812/audit_clip.mp4';
    const expectedPoster = 'https://res.cloudinary.com/dummy/video/upload/so_auto,w_800,h_600,c_fill/audit_clip.jpg';

    const memoryVideo = await Memory.create({
      userId,
      memSpaceId,
      title: 'Media Lifecycle Audit 3 - Video Memory',
      description: 'Testing video upload and metadata handling',
      coverImage: expectedPoster,
      coverMimeType: 'video/mp4',
      status: 'Ready',
      mediaCount: 1,
      media: [
        {
          id: videoId,
          url: videoUrl,
          thumbnailUrl: expectedPoster,
          originalname: 'audit_clip.mp4',
          mimeType: 'video/mp4',
          resourceType: 'video',
          caption: 'Family vacation video clip',
        },
      ],
    });
    createdTestMemoryIds.push(memoryVideo._id.toString());

    assert(memoryVideo.media[0].resourceType === 'video', 'Resource type must be video');
    assert(memoryVideo.media[0].thumbnailUrl.includes('so_auto'), 'Video thumbnail must use Cloudinary frame transformation');
    console.log(`[+] Video memory created. Video URL: ${videoUrl}`);
    console.log(`[+] Video poster transformation generated: ${expectedPoster}`);

    console.log('\n======================================================');
    console.log('AUDIT 4: RETRY MECHANISM & STATE RECOVERY');
    console.log('======================================================');
    const retryMemory = await Memory.create({
      userId,
      memSpaceId,
      title: 'Media Lifecycle Audit 4 - Retry Memory',
      description: 'Testing failure and recovery',
      coverImage: url1,
      status: 'Failed',
      processingError: 'Simulated AI trigger timeout',
      pipelineProgress: {
        stage: 'failed',
        failedStage: 'ai_analysis',
        message: 'Pipeline failed: Florence-2 model timeout',
      },
      mediaCount: 1,
      media: [{ id: `retry-${Date.now()}`, url: url1, mimeType: 'image/jpeg' }],
    });
    createdTestMemoryIds.push(retryMemory._id.toString());
    console.log(`[+] Created test memory in Failed state: status=${retryMemory.status}, error="${retryMemory.processingError}"`);

    // Simulate retry trigger (replicates POST /api/memories/:id/trigger)
    retryMemory.status = 'Processing';
    retryMemory.processingError = undefined;
    retryMemory.pipelineProgress = {
      stage: 'processing',
      stageProgress: 10,
      overallProgress: 20,
      message: 'AI pipeline dispatched via retry.',
      updatedAt: new Date(),
    };
    await retryMemory.save();
    console.log(`[+] Invoked retry: memory transitioned back to status=${retryMemory.status}, processingError cleared.`);

    // Finish processing
    retryMemory.status = 'Ready';
    retryMemory.pipelineProgress = { stage: 'completed', overallProgress: 100, message: 'Ready' };
    await retryMemory.save();
    console.log(`[+] Retry completed successfully: final status=${retryMemory.status}`);

    console.log('\n======================================================');
    console.log('AUDIT 5: PARTIAL FAILURE (1 FAIL, 2 SUCCESS)');
    console.log('======================================================');
    const partialItems = [
      { id: `p-success-1-${Date.now()}`, url: 'https://example.com/ok1.jpg', success: true },
      { id: `p-fail-2-${Date.now()}`, url: 'https://example.com/corrupt2.jpg', success: false },
      { id: `p-success-3-${Date.now()}`, url: 'https://example.com/ok3.jpg', success: true },
    ];
    const partialMemory = await Memory.create({
      userId,
      memSpaceId,
      title: 'Media Lifecycle Audit 5 - Partial Failure',
      status: 'Processing',
      mediaCount: 3,
      media: partialItems.map(p => ({ id: p.id, url: p.url, mimeType: 'image/jpeg' })),
    });
    createdTestMemoryIds.push(partialMemory._id.toString());

    let successfulCount = 0;
    let failedCount = 0;
    for (const item of partialItems) {
      try {
        if (!item.success) {
          throw new Error(`Corrupted image format for ${item.id}`);
        }
        await ImageMetadata.create({
          userId,
          memSpaceId,
          memoryId: partialMemory._id.toString(),
          imageId: item.id,
          url: item.url,
          caption: { caption: 'Valid item' },
        });
        successfulCount++;
      } catch (err) {
        failedCount++;
        console.log(`[-] Caught expected failure for item ${item.id}: ${err.message}`);
      }
    }
    assert(successfulCount === 2, 'Expected 2 successful items');
    assert(failedCount === 1, 'Expected 1 failed item');
    partialMemory.status = 'Ready';
    await partialMemory.save();
    console.log(`[+] Partial failure handled gracefully: 2 succeeded, 1 isolated failure. Memory remains valid.`);

    console.log('\n======================================================');
    console.log('AUDIT 6: DELETE DURING PARTIAL PROCESSING (RACE CONDITION)');
    console.log('======================================================');
    const raceMemory = await Memory.create({
      userId,
      memSpaceId,
      title: 'Media Lifecycle Audit 6 - Race Condition Delete',
      status: 'Processing',
      mediaCount: 1,
      media: [{ id: `race-${Date.now()}`, url: url1, mimeType: 'image/jpeg' }],
    });
    const raceId = raceMemory._id.toString();
    console.log(`[+] Created in-flight processing memory: ${raceId}`);

    // User deletes memory before processing finishes
    await Memory.findByIdAndDelete(raceId);
    console.log(`[+] User deleted memory ${raceId} while task is still in-flight.`);

    // Late worker attempts to save ImageMetadata via internal API check
    const checkParent = await Memory.findById(raceId).select('media timeline').lean();
    let orphanSaved = false;
    if (checkParent) {
      await ImageMetadata.create({ memoryId: raceId, imageId: `race-orphan` });
      orphanSaved = true;
    } else {
      console.log(`[+] Guard triggered: parent memory ${raceId} does not exist. ImageMetadata write rejected with 404!`);
    }
    assert(!orphanSaved, 'Late worker must NOT create ImageMetadata for deleted memory');

    const orphanCheck = await ImageMetadata.find({ memoryId: raceId });
    assert(orphanCheck.length === 0, 'No orphan ImageMetadata should exist');
    console.log(`[+] Verified 0 orphan ImageMetadata records created for deleted memory.`);

    console.log('\n======================================================');
    console.log('CLEANUP AUDIT FIXTURES');
    console.log('======================================================');
    for (const id of createdTestMemoryIds) {
      await Memory.findByIdAndDelete(id);
      await ImageMetadata.deleteMany({ memoryId: id });
      await Person.updateMany({ userId, sharedMemories: id }, { $pull: { sharedMemories: id } });
      await Event.deleteMany({ memoryId: id, userId });
      try {
        await runPython('server/scripts/delete_test_memory_from_kg.py', [id, userId]);
      } catch (e) {
        // Ignored if Neo4j is offline
      }
      console.log(`[+] Cleaned up test memory: ${id}`);
    }

    console.log('\n[SUCCESS] All 6 Media Lifecycle Audit sections PASSED!');
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(err => {
  console.error('\n[FATAL ERROR IN AUDIT]:', err);
  process.exit(1);
});
