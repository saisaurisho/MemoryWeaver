import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';
import FaceCluster from '../models/FaceCluster.js';
import { scorePersonCandidate, scoreRelationshipCandidate } from '../services/relevanceScorer.js';

async function testAblationDemo() {
  await mongoose.connect(process.env.MONGODB_URI);
  const userId = '6a7888cf198c00b714d6e6b6';

  // Load FaceClusters for Me and Tulasi
  const clustersMe = await FaceCluster.find({ userId, personName: 'Me' }).lean();
  const clustersTulasi = await FaceCluster.find({ userId, personName: 'Tulasi' }).lean();

  const meMedia = new Set();
  for (const c of clustersMe) {
    for (const occ of c.occurrences || []) meMedia.add(occ.imageId);
  }
  const tulasiMedia = new Set();
  for (const c of clustersTulasi) {
    for (const occ of c.occurrences || []) tulasiMedia.add(occ.imageId);
  }

  console.log('Media with Me:', meMedia.size);
  console.log('Media with Tulasi:', tulasiMedia.size);

  const sharedMedia = [...meMedia].filter(id => tulasiMedia.has(id));
  const soloTulasiMedia = [...tulasiMedia].filter(id => !meMedia.has(id));
  const soloMeMedia = [...meMedia].filter(id => !tulasiMedia.has(id));

  console.log('Shared (co-present) media count:', sharedMedia.length);
  console.log('Solo Tulasi media count:', soloTulasiMedia.length);
  console.log('Solo Me media count:', soloMeMedia.length);

  const targets = [
    { personId: '6abc20460eb3016a2ba5f4d3', name: 'Me', relation: 'self', isSelf: true, key: 'me' },
    { personId: '6abc20000eb3016a2ba5f4a7', name: 'Tulasi', relation: 'sister', isSelf: false, key: 'tulasi' }
  ];

  // Pick candidates: 2 co-present, 2 solo Tulasi, 1 solo Me
  const testItems = [
    { id: sharedMedia[0], type: 'CO_PRESENT', bothInSameMedia: true, bothInSameMemory: true, peopleIds: ['me', 'tulasi'], matchedTargetIds: ['6abc20460eb3016a2ba5f4d3', '6abc20000eb3016a2ba5f4a7'], personNames: ['Me', 'Tulasi'] },
    { id: sharedMedia[1], type: 'CO_PRESENT', bothInSameMedia: true, bothInSameMemory: true, peopleIds: ['me', 'tulasi'], matchedTargetIds: ['6abc20460eb3016a2ba5f4d3', '6abc20000eb3016a2ba5f4a7'], personNames: ['Me', 'Tulasi'] },
    { id: soloTulasiMedia[0], type: 'SOLO_TULASI', bothInSameMedia: false, bothInSameMemory: true, peopleIds: ['tulasi'], matchedTargetIds: ['6abc20000eb3016a2ba5f4a7'], personNames: ['Tulasi'] },
    { id: soloTulasiMedia[1], type: 'SOLO_TULASI', bothInSameMedia: false, bothInSameMemory: true, peopleIds: ['tulasi'], matchedTargetIds: ['6abc20000eb3016a2ba5f4a7'], personNames: ['Tulasi'] },
    ...(soloMeMedia.length ? [{ id: soloMeMedia[0], type: 'SOLO_ME', bothInSameMedia: false, bothInSameMemory: true, peopleIds: ['me'], matchedTargetIds: ['6abc20460eb3016a2ba5f4d3'], personNames: ['Me'] }] : [])
  ];

  console.log('\n--- Scoring Candidate Comparison ---');
  for (const item of testItems) {
    const resJoint = scoreRelationshipCandidate(item, { targets, query: 'Show me photos of me and my sister' });
    const resA = scorePersonCandidate(item, { target: targets[0], query: 'Show me photos of me and my sister' });
    const resB = scorePersonCandidate(item, { target: targets[1], query: 'Show me photos of me and my sister' });
    const scoreAdditive = Number(((resA.score + resB.score) / 2).toFixed(3));
    console.log(`${item.id} [${item.type}]`);
    console.log(`  Proposed Joint: score = ${resJoint.score} | category = ${resJoint.category}`);
    console.log(`  Naive Additive: score = ${scoreAdditive} (A: ${resA.score}, B: ${resB.score})`);
  }

  await mongoose.disconnect();
}
testAblationDemo();
