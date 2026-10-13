import dotenv from 'dotenv';
dotenv.config({ path: 'AI/.env' });
dotenv.config({ path: 'server/.env' });
import mongoose from 'mongoose';
import { spawn } from 'child_process';
import Memory from '../models/Memory.js';
import Person from '../models/Person.js';
import ImageMetadata from '../models/ImageMetadata.js';
import FaceCluster from '../models/FaceCluster.js';
import Event from '../models/Event.js';

const userId = '6a7888cf198c00b714d6e6b6';
const memSpaceId = '6a7888f5198c00b714d6e701';

function runPython(scriptPath, args = []) {
  return new Promise((resolve, reject) => {
    const py = spawn('.venv/Scripts/python.exe', [scriptPath, ...args]);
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

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('MongoDB connected.');

  console.log('\n==================================================');
  console.log('1. BASELINE CHECK');
  console.log('==================================================');
  const baselineMemories = await Memory.countDocuments();
  const baselineMeta = await ImageMetadata.countDocuments();
  const baselinePerson = await Person.findOne({ userId, key: 'tulasi' }).lean();
  console.log(`Baseline Memories: ${baselineMemories}`);
  console.log(`Baseline ImageMetadata: ${baselineMeta}`);
  console.log(`Baseline Tulasi sharedMemories: ${baselinePerson?.sharedMemories?.length || 0}`);

  console.log('\n==================================================');
  console.log('2. CREATE TEST MEMORY');
  console.log('==================================================');
  const testMediaId1 = `test-media-${Date.now()}-1`;
  const testMediaId2 = `test-media-${Date.now()}-2`;
  const testUrl1 = 'https://res.cloudinary.com/dummy/image/upload/v1/test_audit_img1.jpg';
  const testUrl2 = 'https://res.cloudinary.com/dummy/image/upload/v1/test_audit_img2.jpg';

  const testMemory = await Memory.create({
    userId,
    memSpaceId,
    title: 'Audit Lifecycle Test Memory',
    description: 'Controlled test memory for CRUD audit',
    coverImage: testUrl1,
    coverMimeType: 'image/jpeg',
    location: 'Goa',
    dateFormatted: 'May 15, 2026',
    status: 'Ready',
    mediaCount: 2,
    media: [
      {
        id: testMediaId1,
        url: testUrl1,
        caption: 'Beach photo with sister',
        mimeType: 'image/jpeg',
        resourceType: 'image',
        locationName: 'Goa',
      },
      {
        id: testMediaId2,
        url: testUrl2,
        caption: 'Sunset photo with sister',
        mimeType: 'image/jpeg',
        resourceType: 'image',
        locationName: 'Goa',
      },
    ],
    peopleIds: ['tulasi'],
    tags: ['vacation', 'beach'],
  });
  const memId = testMemory._id.toString();
  console.log(`Created Memory in MongoDB: ${memId}`);

  // Create ImageMetadata
  await ImageMetadata.create([
    {
      userId,
      memSpaceId,
      memoryId: memId,
      imageId: testMediaId1,
      url: testUrl1,
      caption: 'Beach photo with sister',
      faces: [{ person_id: 'tulasi', name: 'Tulasi' }],
    },
    {
      userId,
      memSpaceId,
      memoryId: memId,
      imageId: testMediaId2,
      url: testUrl2,
      caption: 'Sunset photo with sister',
      faces: [{ person_id: 'tulasi', name: 'Tulasi' }],
    },
  ]);

  // Update Person.sharedMemories
  await Person.updateOne({ userId, key: 'tulasi' }, { $addToSet: { sharedMemories: memId } });

  // Sync to Neo4j via python helper
  const syncOutput = await runPython('server/scripts/sync_test_memory_to_kg.py', [
    memId, userId, memSpaceId, testMediaId1, testMediaId2, 'Audit Lifecycle Test Memory'
  ]);
  console.log('Neo4j Sync Output:', syncOutput);

  // Verification of CREATE
  const createdMem = await Memory.findById(memId).lean();
  const createdMeta = await ImageMetadata.find({ memoryId: memId }).lean();
  const updatedTulasi = await Person.findOne({ userId, key: 'tulasi' }).lean();
  console.log(`Verify MongoDB Memory exists: ${!!createdMem}`);
  console.log(`Verify MongoDB Media count: ${createdMem?.media?.length}`);
  console.log(`Verify MongoDB peopleIds: ${JSON.stringify(createdMem?.peopleIds)}`);
  console.log(`Verify ImageMetadata count: ${createdMeta.length}`);
  console.log(`Verify Person.sharedMemories contains test memory: ${updatedTulasi?.sharedMemories?.includes(memId)}`);

  console.log('\n==================================================');
  console.log('3. UPDATE TEST MEMORY');
  console.log('==================================================');

  // 1. Change title
  testMemory.title = 'Audit Lifecycle Test Memory - Updated';
  // 2. Change description
  testMemory.description = 'Updated description for CRUD audit';
  // 3. Change date
  testMemory.dateFormatted = 'Jun 01, 2026';
  // 4. Change location
  testMemory.location = 'Mumbai';
  // 5. Add a person ('surya') and 6. Remove a person ('tulasi')
  testMemory.peopleIds = ['surya'];
  await testMemory.save();

  // Reconcile Person.sharedMemories (matching PUT /api/memories/:id handler)
  await Person.updateOne({ userId, key: 'tulasi' }, { $pull: { sharedMemories: memId } });
  await Person.updateOne({ userId, key: 'surya' }, { $addToSet: { sharedMemories: memId } });

  // 7. Add media item
  const testMediaId3 = `test-media-${Date.now()}-3`;
  const testUrl3 = 'https://res.cloudinary.com/dummy/image/upload/v1/test_audit_img3.jpg';
  testMemory.media.push({
    id: testMediaId3,
    url: testUrl3,
    caption: 'Mumbai gate photo',
    mimeType: 'image/jpeg',
  });
  testMemory.mediaCount = testMemory.media.length;
  await testMemory.save();
  await ImageMetadata.create({
    userId,
    memSpaceId,
    memoryId: memId,
    imageId: testMediaId3,
    url: testUrl3,
    caption: 'Mumbai gate photo',
  });

  console.log(`Added Media 3: ${testMediaId3}, total media now: ${testMemory.media.length}`);

  // 8. Remove media item (matching DELETE /:id/media/:mediaId handler)
  const removeIdx = testMemory.media.findIndex(m => m.id === testMediaId3);
  testMemory.media.splice(removeIdx, 1);
  testMemory.mediaCount = testMemory.media.length;
  await testMemory.save();
  await ImageMetadata.deleteMany({ memoryId: memId, imageId: testMediaId3 });

  // Verify UPDATE
  const updatedMem = await Memory.findById(memId).lean();
  const tulasiAfterUpdate = await Person.findOne({ userId, key: 'tulasi' }).lean();
  const suryaAfterUpdate = await Person.findOne({ userId, key: 'surya' }).lean();
  const metaAfterMediaDelete = await ImageMetadata.find({ memoryId: memId }).lean();

  console.log(`Verify Updated Title: ${updatedMem.title === 'Audit Lifecycle Test Memory - Updated'}`);
  console.log(`Verify Updated Description: ${updatedMem.description === 'Updated description for CRUD audit'}`);
  console.log(`Verify Updated Location: ${updatedMem.location === 'Mumbai'}`);
  console.log(`Verify Updated Date: ${updatedMem.dateFormatted === 'Jun 01, 2026'}`);
  console.log(`Verify Tulasi removed from sharedMemories: ${!tulasiAfterUpdate?.sharedMemories?.includes(memId)}`);
  console.log(`Verify Surya added to sharedMemories: ${suryaAfterUpdate?.sharedMemories?.includes(memId)}`);
  console.log(`Verify Media 3 deleted from ImageMetadata: ${!metaAfterMediaDelete.some(m => m.imageId === testMediaId3)}`);
  console.log(`Verify Media count restored to 2: ${updatedMem.media.length === 2}`);

  console.log('\n==================================================');
  console.log('4. DELETE TEST MEMORY');
  console.log('==================================================');

  // Perform full cascade delete (matching DELETE /api/memories/:id handler)
  await Memory.findByIdAndDelete(memId);
  await ImageMetadata.deleteMany({ memoryId: memId });
  await Person.updateMany({ userId, sharedMemories: memId }, { $pull: { sharedMemories: memId } });
  await FaceCluster.updateMany({ userId, memoryIds: memId }, {
    $pull: {
      memoryIds: memId,
      occurrences: { memoryId: memId },
      mediaIds: { $in: [testMediaId1, testMediaId2, testMediaId3] }
    }
  });
  await Event.deleteMany({ memoryId: memId, userId });

  // Delete from Neo4j
  const deleteOutput = await runPython('server/scripts/delete_test_memory_from_kg.py', [memId, userId]);
  console.log('Neo4j Delete Output:', deleteOutput);

  // Verification of DELETE
  const deletedMemCheck = await Memory.findById(memId).lean();
  const deletedMetaCheck = await ImageMetadata.find({ memoryId: memId }).lean();
  const suryaAfterDelete = await Person.findOne({ userId, key: 'surya' }).lean();
  const tulasiAfterDelete = await Person.findOne({ userId, key: 'tulasi' }).lean();
  const finalMemories = await Memory.countDocuments();
  const finalMeta = await ImageMetadata.countDocuments();

  console.log(`Verify Memory is gone: ${deletedMemCheck === null}`);
  console.log(`Verify ImageMetadata is gone: ${deletedMetaCheck.length === 0}`);
  console.log(`Verify Surya sharedMemories cleaned: ${!suryaAfterDelete?.sharedMemories?.includes(memId)}`);
  console.log(`Verify Tulasi sharedMemories clean: ${!tulasiAfterDelete?.sharedMemories?.includes(memId)}`);
  console.log(`Verify Final Memories count equals baseline: ${finalMemories === baselineMemories}`);
  console.log(`Verify Final ImageMetadata count equals baseline: ${finalMeta === baselineMeta}`);

  await mongoose.disconnect();
}

main().catch(console.error);
