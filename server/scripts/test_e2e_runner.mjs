import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';
import User from '../models/User.js';
import { retrieveMemoryContext } from '../services/unifiedRetrieval.js';
import { resolveTargetContext } from '../services/targetResolver.js';

async function testQuery(query) {
  console.log(`\n======================================================`);
  console.log(`TEST QUERY: "${query}"`);
  console.log(`======================================================`);

  const userId = '6a7888cf198c00b714d6e6b6';
  const memSpaceId = '6a7888f5198c00b714d6e701';

  const user = await User.findById(userId).lean();

  const targetContext = await resolveTargetContext({
    query,
    userId,
    memSpaceId,
    currentUser: user,
  });

  console.log('TargetContext resolved:', Boolean(targetContext?.resolved));
  if (targetContext?.resolved) {
    console.log('Mode:', targetContext.mode);
    console.log('Targets:', targetContext.targets.map(t => `${t.name} (${t.relation})`));
  }

  const start = Date.now();
  const res = await retrieveMemoryContext({
    userId,
    memSpaceId,
    query,
    targetContext: targetContext?.resolved ? targetContext : undefined,
    limit: 5,
  });
  const elapsed = Date.now() - start;

  console.log(`Latency: ${elapsed}ms | Results: ${res.results.length}`);
  res.results.forEach((r, idx) => {
    console.log(`  [Rank ${idx + 1}] ID: ${r.id} | Score: ${r.score} | Match: ${r.matchType} | Cat: ${r.category || 'N/A'}`);
    console.log(`      Title: "${r.memoryTitle}"`);
    if (r.evidence) {
      console.log(`      Evidence: relStrength=${r.evidence.relationshipStrength ?? 'N/A'}, coPres=${r.evidence.coPresence ?? 'N/A'}, graphPres=${r.evidence.graphPresence ?? 'N/A'}`);
    }
  });

  return { query, count: res.results.length, targetContext };
}

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('MongoDB connected.');

  // Run all benchmark queries required by Phase 12:
  // 1. "Show me photos of Sarah" (or Tulasi in real data)
  await testQuery("Show me photos of Sarah");
  await testQuery("Show me photos of Tulasi");

  // 2. "Show me photos with my sister"
  await testQuery("Show me photos with my sister");

  // 3. "Show me memories of me and Sarah" (or Tulasi)
  await testQuery("Show me memories of me and Sarah");
  await testQuery("Show me memories of me and Tulasi");

  // 4. "Show me memories of me and my sister"
  await testQuery("Show me memories of me and my sister");

  // 5. "Show me photos from Hyderabad"
  await testQuery("Show me photos from Hyderabad");

  // 6. "Show me photos of an unknown person XYZ"
  await testQuery("Show me photos of an unknown person XYZ");

  await mongoose.disconnect();
  console.log('\nAll queries completed successfully!');
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
