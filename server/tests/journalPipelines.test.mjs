import assert from 'assert/strict';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
dotenv.config({ path: 'server/.env' });
dotenv.config({ path: 'AI/.env' });

import { resolveTargetContext } from '../services/targetResolver.js';
import { TargetMode, CandidateCategory } from '../services/targetContext.js';
import { scoreCandidates } from '../services/relevanceScorer.js';
import { selectTargetContext } from '../services/targetContextSelector.js';
import Journal from '../models/Journal.js';

const mockUser = {
  _id: '6a7888cf198c00b714d6e6b6',
  name: 'Ramakrishna',
  email: 'ramakrishna118g@gmail.com',
};

const mockPeople = [
  {
    _id: '6ab78c1fe67f6bb8da285434',
    key: 'tulasi',
    name: 'Tulasi',
    relation: 'sister',
    userId: '6a7888cf198c00b714d6e6b6',
  },
  {
    _id: '6ab78c1fe67f6bb8da285435',
    key: 'surya',
    name: 'Surya',
    relation: 'brother',
    userId: '6a7888cf198c00b714d6e6b6',
  },
];

async function runJournalPipelineTests() {
  console.log('====================================================');
  console.log('JOURNAL PIPELINE INTEGRATION & REGRESSION SUITE');
  console.log('====================================================\n');

  let passed = 0;
  let total = 0;

  async function test(name, fn) {
    total++;
    try {
      await fn();
      console.log(`[PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`[FAIL] ${name}: ${err.message}`);
      throw err;
    }
  }

  // 1. Person -> Journal Target Resolution
  await test('Task 1: Person query resolution ("Create a journal about my sister" -> Sister)', async () => {
    const res = await resolveTargetContext({
      query: 'Create a journal about my sister',
      userId: mockUser._id,
      currentUser: mockUser,
      knownPeople: mockPeople,
    });
    assert.equal(res.resolved, true, 'Target must be resolved');
    assert.equal(res.mode, TargetMode.PERSON, 'Mode must be person');
    assert.equal(res.targets.length, 1, 'Single person target');
    assert.equal(res.targets[0].relation, 'sister');
    assert.equal(res.targets[0].name, 'Tulasi');
  });

  // 2. Person -> Candidate Scoring & Categorization
  await test('Task 1: Person candidate scoring and association', async () => {
    const targetContext = await resolveTargetContext({
      query: 'Create a journal about my sister',
      userId: mockUser._id,
      currentUser: mockUser,
      knownPeople: mockPeople,
    });

    const candidates = [
      {
        id: 'M1',
        title: 'Sister Birthday Celebration',
        peopleIds: [mockPeople[0]._id],
        score: 0.85,
        matchType: 'entity_match',
      },
      {
        id: 'M2',
        title: 'Random Tech Conference',
        peopleIds: [],
        score: 0.8,
        matchType: 'text_keyword',
      },
    ];

    const scored = scoreCandidates(candidates, { targetContext });
    assert.ok(scored[0].score > scored[1].score, 'Person candidate must outrank unrelated memory');
    assert.equal(scored[0].category, CandidateCategory.DIRECT_PRIMARY);
  });

  // 3. Relationship -> Journal Target Resolution
  await test('Task 2: Relationship query resolution ("Create a journal of memories with my sister" -> Me + Sister)', async () => {
    const res = await resolveTargetContext({
      query: 'Create a journal of memories with my sister',
      userId: mockUser._id,
      currentUser: mockUser,
      knownPeople: mockPeople,
    });
    assert.equal(res.resolved, true, 'Target must be resolved');
    assert.equal(res.mode, TargetMode.RELATIONSHIP, 'Mode must be relationship');
    assert.equal(res.targets.length, 2, 'Must have 2 participants');
    assert.equal(res.targets[0].isSelf, true, 'First participant is Self');
    assert.equal(res.targets[1].relation, 'sister', 'Second participant is Sister');
  });

  // 4. Relationship -> Co-Presence Prioritization
  await test('Task 2: Co-presence candidate elevated above solo candidate', async () => {
    const targetContext = await resolveTargetContext({
      query: 'Create a journal of memories with my sister',
      userId: mockUser._id,
      currentUser: mockUser,
      knownPeople: mockPeople,
    });

    const candidates = [
      {
        id: 'M_SHARED',
        title: 'Goa Trip with Sister and Me',
        peopleIds: [mockUser._id, mockPeople[0]._id],
        bothInSameMedia: true,
        score: 0.75,
        matchType: 'entity_match',
      },
      {
        id: 'M_SOLO',
        title: 'Sister Solo Portrait',
        peopleIds: [mockPeople[0]._id],
        bothInSameMedia: false,
        score: 0.88,
        matchType: 'entity_match',
      },
    ];

    const scored = scoreCandidates(candidates, { targetContext });
    assert.equal(scored[0].id, 'M_SHARED', 'Co-presence candidate must rank #1');
    assert.equal(scored[0].category, CandidateCategory.DIRECT_SHARED);
    assert.ok(scored[0].score > scored[1].score, 'Shared score must receive relationship bonus');
  });

  // 5. Context Selection & MMR Deduplication
  await test('Context Selector maintain diversity and deduplicate redundant events', async () => {
    const targetContext = await resolveTargetContext({
      query: 'Create a journal of memories with my sister',
      userId: mockUser._id,
      currentUser: mockUser,
      knownPeople: mockPeople,
    });

    const candidates = [
      { id: 'M1', memoryId: 'EV1', mediaId: 'MED1', score: 0.95 },
      { id: 'M2', memoryId: 'EV1', mediaId: 'MED2', score: 0.94 },
      { id: 'M3', memoryId: 'EV1', mediaId: 'MED3', score: 0.93 },
      { id: 'M4', memoryId: 'EV2', mediaId: 'MED4', score: 0.82 },
      { id: 'M5', memoryId: 'EV3', mediaId: 'MED5', score: 0.80 },
    ];

    const selected = selectTargetContext(candidates, { targetContext, limit: 3, maxPerEvent: 1 });
    assert.equal(selected.length, 3, 'Selected exactly 3 memories');
    const memoryIds = selected.map((s) => s.memoryId);
    assert.ok(memoryIds.includes('EV1'), 'Must include top event EV1');
    assert.ok(memoryIds.includes('EV2'), 'Must include diverse second event EV2');
    assert.ok(memoryIds.includes('EV3'), 'Must include diverse third event EV3');
  });

  // 6. Journal Persistence & Contract Safety
  await test('Journal model persistence and memory traceability contract', async () => {
    let mongoConnected = false;
    try {
      if (process.env.MONGODB_URI) {
        await mongoose.connect(process.env.MONGODB_URI);
        mongoConnected = true;

        const testJournal = await Journal.create({
          userId: mockUser._id,
          memSpaceId: '6a7888f5198c00b714d6e701',
          title: '[VERIFY_TEMP] Test Sister Journal',
          description: 'Automated verification check',
          type: 'video',
          status: 'ready',
          memoryIds: [mockPeople[0]._id],
          output: {
            duration: 30,
            style: 'nostalgic',
            url: 'http://localhost:5000/api/video-journals/stream/test.mp4',
          },
        });

        assert.ok(testJournal._id, 'Journal persisted with ObjectId');
        assert.equal(testJournal.status, 'ready');
        assert.equal(testJournal.memoryIds.length, 1);

        // Clean up
        await Journal.deleteOne({ _id: testJournal._id });
      }
    } finally {
      if (mongoConnected) {
        await mongoose.disconnect();
      }
    }
  });

  console.log('\n====================================================');
  console.log(`TOTAL JOURNAL PIPELINE TESTS: ${total} | PASSED: ${passed} | FAILED: 0`);
  console.log('====================================================');
}

runJournalPipelineTests().catch((err) => {
  console.error('[FATAL ERROR]:', err);
  process.exit(1);
});
