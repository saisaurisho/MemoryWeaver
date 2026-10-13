import assert from "node:assert/strict";
import { resolveTargetContext } from "../services/targetResolver.js";
import {
  CandidateCategory,
  TargetMode,
  createTargetContext,
  formatRetrievalOutput,
} from "../services/targetContext.js";
import {
  scoreCandidates,
  scorePersonCandidate,
  scoreRelationshipCandidate,
  computeFaceProximity,
  computeFaceProminence,
  normalizeAestheticScore,
} from "../services/relevanceScorer.js";
import { selectTargetContext } from "../services/targetContextSelector.js";
import { UnifiedRetrievalOrchestrator } from "../services/unifiedRetrieval.js";
import { GraphRetrievalProvider } from "../services/providers/graphProvider.js";
import { generateConversationTitle } from "../services/conversationContext.js";

async function runTests() {
  console.log("====================================================");
  console.log("PERSON + RELATIONSHIP RETRIEVAL TEST SUITE");
  console.log("====================================================\n");

  let passed = 0;
  let failed = 0;

  function run(name, fn) {
    try {
      fn();
      console.log(`[PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`[FAIL] ${name}:`, err.message);
      failed++;
    }
  }

  async function runAsync(name, fn) {
    try {
      await fn();
      console.log(`[PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`[FAIL] ${name}:`, err.message);
      failed++;
    }
  }

  const mockUser = {
    _id: "P01",
    name: "Sai",
    displayName: "Sai",
  };

  const mockPeople = [
    { _id: "P02", key: "sarah", name: "Sarah", relation: "sister", sharedMemories: ["M101", "M102"] },
    { _id: "P03", key: "john", name: "John", relation: "friend", sharedMemories: ["M102", "M103"] },
    { _id: "P04", key: "mom", name: "Mary", relation: "mother", sharedMemories: ["M104"] },
  ];

  // ----------------------------------------------------
  // TEST A: Person target ("my sister")
  // ----------------------------------------------------
  await runAsync("TEST A: Person target ('my sister' -> correct Person target)", async () => {
    const res = await resolveTargetContext({
      query: "Show me photos of my sister at the park",
      userId: "P01",
      currentUser: mockUser,
      knownPeople: mockPeople,
    });

    assert.equal(res.resolved, true, "Should resolve successfully");
    assert.equal(res.mode, TargetMode.PERSON, "Mode should be person");
    assert.equal(res.targets.length, 1, "Should identify 1 target");
    assert.equal(res.targets[0].personId, "P02", "Target ID should be P02");
    assert.equal(res.targets[0].relation, "sister", "Target relation should be sister");
    assert.equal(res.targets[0].name, "Sarah", "Target name should be Sarah");
  });

  // ----------------------------------------------------
  // TEST B: Multiple targets ("me and my sister")
  // ----------------------------------------------------
  await runAsync("TEST B: Multiple targets ('me and my sister' -> two targets: self + sister)", async () => {
    const res = await resolveTargetContext({
      query: "Find trips with me and my sister",
      userId: "P01",
      currentUser: mockUser,
      knownPeople: mockPeople,
    });

    assert.equal(res.resolved, true, "Should resolve successfully");
    assert.equal(res.mode, TargetMode.RELATIONSHIP, "Mode should be relationship");
    assert.equal(res.targets.length, 2, "Should resolve 2 targets");

    const selfTarget = res.targets.find((t) => t.isSelf);
    const sisterTarget = res.targets.find((t) => t.relation === "sister");

    assert.ok(selfTarget, "Should contain self target");
    assert.equal(selfTarget.personId, "P01", "Self target ID matches user");
    assert.ok(sisterTarget, "Should contain sister target");
    assert.equal(sisterTarget.personId, "P02", "Sister target ID matches P02");
  });

  // ----------------------------------------------------
  // TEST C: Named people ("Sarah and John")
  // ----------------------------------------------------
  await runAsync("TEST C: Named people ('Sarah and John' -> two Person targets)", async () => {
    const res = await resolveTargetContext({
      query: "Memories of Sarah and John in 2025",
      userId: "P01",
      currentUser: mockUser,
      knownPeople: mockPeople,
    });

    assert.equal(res.resolved, true, "Should resolve successfully");
    assert.equal(res.mode, TargetMode.RELATIONSHIP, "Mode should be relationship");
    assert.equal(res.targets.length, 2, "Should resolve 2 targets");

    const names = res.targets.map((t) => t.name).sort();
    assert.deepEqual(names, ["John", "Sarah"]);
  });

  // ----------------------------------------------------
  // TEST D: Person retrieval (target P02 -> candidate memories associated with P02)
  // ----------------------------------------------------
  run("TEST D: Person retrieval (target P02 -> candidate memories associated with P02)", () => {
    const candidates = [
      { id: "M01", memoryId: "M01", title: "Trip with Sarah", peopleIds: ["P02"], matchedTargetIds: ["P02"] },
      { id: "M02", memoryId: "M02", title: "Solo work day", peopleIds: ["P99"], matchedTargetIds: [] },
      { id: "M03", memoryId: "M03", title: "Sarah birthday", peopleIds: ["P02"], matchedTargetIds: ["P02"] },
    ];

    const targetContext = createTargetContext({
      mode: TargetMode.PERSON,
      targets: [{ personId: "P02", name: "Sarah", relation: "sister" }],
    });

    const scored = scoreCandidates(candidates, { targetContext, query: "Sarah" });

    assert.equal(scored.length, 3);
    assert.ok(scored[0].score > scored[2].score, "P02 memories must rank above unrelated memory");
    assert.equal(scored[0].evidence.targetPresence, 1.0, "Target presence must be 1.0");
    assert.equal(scored[2].evidence.targetPresence, 0.0, "Unrelated memory target presence must be 0.0");
    assert.equal(scored[2].id, "M02", "Unrelated memory should be ranked lowest");
  });

  // ----------------------------------------------------
  // TEST E: Relationship retrieval (P01 + P02 -> shared ranked above unrelated)
  // ----------------------------------------------------
  run("TEST E: Relationship retrieval (P01 + P02 -> shared candidates ranked above unrelated)", () => {
    const targetContext = createTargetContext({
      mode: TargetMode.RELATIONSHIP,
      targets: [
        { personId: "P01", name: "Sai", relation: "self" },
        { personId: "P02", name: "Sarah", relation: "sister" },
      ],
    });

    const candidates = [
      {
        id: "M_unrelated",
        memoryId: "M_unrelated",
        title: "Work conference",
        peopleIds: ["P09"],
        matchedTargetIds: [],
      },
      {
        id: "M_single",
        memoryId: "M_single",
        title: "Solo hike",
        peopleIds: ["P01"],
        matchedTargetIds: ["P01"],
      },
      {
        id: "M_shared",
        memoryId: "M_shared",
        title: "Family beach day",
        peopleIds: ["P01", "P02"],
        matchedTargetIds: ["P01", "P02"],
        bothInSameMedia: true,
      },
    ];

    const scored = scoreCandidates(candidates, { targetContext });

    assert.equal(scored[0].id, "M_shared", "Shared memory must rank first");
    assert.equal(scored[0].category, CandidateCategory.DIRECT_SHARED);
    assert.ok(scored[0].score > scored[1].score, "Shared memory score must exceed single target memory");
    assert.ok(scored[1].score > scored[2].score, "Single target memory must exceed unrelated memory");
  });

  // ----------------------------------------------------
  // TEST F: Relationship evidence (Both people in same image -> coPresence evidence)
  // ----------------------------------------------------
  run("TEST F: Relationship evidence (Both people in same image -> coPresence evidence)", () => {
    const candidate = {
      memoryId: "M_beach",
      mediaId: "IMG_001",
      title: "Beach vacation",
      peopleIds: ["P01", "P02"],
      matchedTargetIds: ["P01", "P02"],
      bothInSameMedia: true,
      boxA: [0.1, 0.2, 0.3, 0.4],
      boxB: [0.2, 0.2, 0.4, 0.4],
      aestheticScore: 8.5,
    };

    const result = scoreRelationshipCandidate(candidate, {
      targets: [
        { personId: "P01", name: "Sai" },
        { personId: "P02", name: "Sarah" },
      ],
    });

    assert.equal(result.category, CandidateCategory.DIRECT_SHARED);
    assert.equal(result.evidence.coPresence, 1.0, "coPresence must be 1.0");
    assert.equal(result.evidence.sharedEvent, 1.0, "sharedEvent must be 1.0");
    assert.ok(typeof result.evidence.faceProximity === "number", "faceProximity must be calculated when boxes exist");
    assert.ok(result.evidence.faceProximity > 0.8, "faceProximity should be high for adjacent faces");
    assert.ok(result.score >= 0.8, "DIRECT_SHARED score should be in top tier");
  });

  // ----------------------------------------------------
  // TEST G: Missing target (Unknown person -> clean empty/failed resolution)
  // ----------------------------------------------------
  await runAsync("TEST G: Missing target (Unknown person -> clean empty resolution)", async () => {
    const res = await resolveTargetContext({
      query: "Show me photos of Alexander the Great in Hawaii",
      userId: "P01",
      currentUser: mockUser,
      knownPeople: mockPeople,
    });

    assert.equal(res.resolved, false, "Should return resolved: false");
    assert.equal(res.mode, null, "Mode should be null");
    assert.equal(res.targets.length, 0, "Targets list should be empty");
    assert.equal(res.personalizationStrength, 0, "Strength should be 0");
  });

  // ----------------------------------------------------
  // TEST H: Existing behavior (Normal Ask query without targetContext -> behaves exactly as before)
  // ----------------------------------------------------
  await runAsync("TEST H: Existing behavior (Normal Ask query without targetContext -> behaves as before)", async () => {
    // Mock providers returning items with different matchTypes
    const mockProviders = [
      {
        name: "MockEntity",
        canHandle: () => true,
        retrieve: async () => [
          { id: "M1", matchType: "entity_match", score: 0.95, snippet: "Entity snippet" },
        ],
      },
      {
        name: "MockMilvus",
        canHandle: () => true,
        retrieve: async () => [
          { id: "D1", matchType: "semantic_vector", score: 0.88, snippet: "Doc snippet" },
        ],
      },
      {
        name: "MockKeyword",
        canHandle: () => true,
        retrieve: async () => [
          { id: "M2", matchType: "text_keyword", score: 0.70, snippet: "Keyword snippet" },
        ],
      },
      new GraphRetrievalProvider(),
    ];

    const orchestrator = new UnifiedRetrievalOrchestrator(mockProviders);

    const result = await orchestrator.retrieve({
      userId: "P01",
      memSpaceId: "SPACE_1",
      query: "vacation sunset",
      // targetContext explicitly omitted
    });

    assert.equal(result.hasContext, true);
    assert.equal(result.results.length, 3);
    // Verified deterministic priorityWeight: entity_match (4) > semantic_vector (3) > text_keyword (1)
    assert.equal(result.results[0].id, "M1", "entity_match must rank highest");
    assert.equal(result.results[1].id, "D1", "semantic_vector must rank second");
    assert.equal(result.results[2].id, "M2", "text_keyword must rank third");
    assert.equal(result.targetContextResult, undefined, "targetContextResult should not be present when targetContext absent");
  });

  // ----------------------------------------------------
  // TEST I: Scoring (Same candidate with stronger relationship evidence -> higher score)
  // ----------------------------------------------------
  run("TEST I: Scoring (Candidate with stronger relationship evidence -> higher score)", () => {
    const targets = [
      { personId: "P01", name: "Sai" },
      { personId: "P02", name: "Sarah" },
    ];

    const candidateWeak = {
      memoryId: "M10",
      title: "Park walk",
      peopleIds: ["P01", "P02"],
      matchedTargetIds: ["P01", "P02"],
      bothInSameMedia: false,
      bothInSameMemory: true,
      relationshipStrength: 0.2,
      aestheticScore: 4.0,
    };

    const candidateStrong = {
      memoryId: "M10",
      title: "Park walk",
      peopleIds: ["P01", "P02"],
      matchedTargetIds: ["P01", "P02"],
      bothInSameMedia: true,
      bothInSameMemory: true,
      relationshipStrength: 0.95,
      boxA: [0.2, 0.2, 0.35, 0.35],
      boxB: [0.4, 0.2, 0.55, 0.35],
      aestheticScore: 9.0,
    };

    const scoredWeak = scoreRelationshipCandidate(candidateWeak, { targets });
    const scoredStrong = scoreRelationshipCandidate(candidateStrong, { targets });

    assert.ok(
      scoredStrong.score > scoredWeak.score,
      `Stronger evidence score (${scoredStrong.score}) must exceed weak evidence score (${scoredWeak.score})`
    );
    assert.equal(scoredStrong.category, CandidateCategory.DIRECT_SHARED);
    assert.equal(scoredWeak.category, CandidateCategory.SHARED_EVENT);
  });

  // ----------------------------------------------------
  // TEST J: Context selection (Many duplicate candidates from one event -> maintains diversity)
  // ----------------------------------------------------
  run("TEST J: Context selection (Many duplicate candidates from one event -> selector maintains diversity)", () => {
    // Generate 15 candidates: 10 from Event 1, 3 from Event 2, 2 from Event 3
    const candidates = [];

    // 10 from Event 1
    for (let i = 1; i <= 10; i++) {
      candidates.push({
        id: `E1_item_${i}`,
        memoryId: "Event_1",
        mediaId: `IMG_E1_${i}`,
        score: 0.95 - i * 0.01,
        category: CandidateCategory.DIRECT_SHARED,
        date: "2025-06-15",
        aestheticScore: 8.0,
      });
    }

    // 3 from Event 2
    for (let i = 1; i <= 3; i++) {
      candidates.push({
        id: `E2_item_${i}`,
        memoryId: "Event_2",
        mediaId: `IMG_E2_${i}`,
        score: 0.88 - i * 0.01,
        category: CandidateCategory.DIRECT_SHARED,
        date: "2024-12-25",
        aestheticScore: 7.5,
      });
    }

    // 2 from Event 3
    for (let i = 1; i <= 2; i++) {
      candidates.push({
        id: `E3_item_${i}`,
        memoryId: "Event_3",
        mediaId: `IMG_E3_${i}`,
        score: 0.82 - i * 0.01,
        category: CandidateCategory.SHARED_EVENT,
        date: "2023-08-10",
        aestheticScore: 7.0,
      });
    }

    const selected = selectTargetContext(candidates, { limit: 6, maxPerEvent: 2 });

    assert.equal(selected.length, 6, "Should select requested limit of 6");

    const eventCounts = {};
    for (const item of selected) {
      eventCounts[item.memoryId] = (eventCounts[item.memoryId] || 0) + 1;
    }

    // Event 1 should be capped at maxPerEvent (2) despite having 10 top-scoring items
    assert.equal(eventCounts["Event_1"], 2, "Event_1 must be capped at maxPerEvent (2)");
    assert.equal(eventCounts["Event_2"], 2, "Event_2 must have items selected");
    assert.equal(eventCounts["Event_3"], 2, "Event_3 must have items selected");

    // All 3 events represented:
    const distinctEvents = Object.keys(eventCounts);
    assert.equal(distinctEvents.length, 3, "Selector must ensure diversity across distinct events");
  });

  // ----------------------------------------------------
  // TEST K: Graph Provider Adapter Contract
  // ----------------------------------------------------
  await runAsync("TEST K: Graph Provider Adapter Contract (Returns clean not_configured status without mocking)", async () => {
    const provider = new GraphRetrievalProvider();
    assert.equal(provider.name, "GraphRetrievalProvider");
    assert.equal(provider.canHandle({ targetContext: { targets: [{ personId: "P01" }] } }), true);
    assert.equal(provider.canHandle({ targetContext: null }), false);

    const res = await provider.retrieve({
      targetContext: { targets: [{ personId: "P01" }] },
      userId: "P01",
      memSpaceId: "SPACE_1",
    });

    assert.equal(res.available, false);
    assert.equal(res.status, "not_configured");
    assert.deepEqual(res.memories, []);
    assert.deepEqual(res.evidence, []);
  });

  // ----------------------------------------------------
  // TEST L: Phase 8 Exact Query Matrix
  // ----------------------------------------------------
  await runAsync("TEST L: Phase 8 Exact Query Matrix (All 7 required benchmark queries)", async () => {
    // 1. "Show me photos of Sarah" -> person mode
    const q1 = await resolveTargetContext({
      query: "Show me photos of Sarah",
      userId: "P01",
      currentUser: mockUser,
      knownPeople: mockPeople,
    });
    assert.equal(q1.resolved, true);
    assert.equal(q1.mode, TargetMode.PERSON);
    assert.equal(q1.targets.length, 1);
    assert.equal(q1.targets[0].name, "Sarah");

    // 2. "Show me photos with my sister" -> relationship mode (self + sister)
    const q2 = await resolveTargetContext({
      query: "Show me photos with my sister",
      userId: "P01",
      currentUser: mockUser,
      knownPeople: mockPeople,
    });
    assert.equal(q2.resolved, true);
    assert.equal(q2.mode, TargetMode.RELATIONSHIP);
    assert.equal(q2.targets.length, 2);
    assert.ok(q2.targets.some((t) => t.isSelf));
    assert.ok(q2.targets.some((t) => t.relation === "sister"));

    // 3. "Show me photos of me and Sarah" -> relationship mode
    const q3 = await resolveTargetContext({
      query: "Show me photos of me and Sarah",
      userId: "P01",
      currentUser: mockUser,
      knownPeople: mockPeople,
    });
    assert.equal(q3.resolved, true);
    assert.equal(q3.mode, TargetMode.RELATIONSHIP);
    assert.equal(q3.targets.length, 2);
    assert.ok(q3.targets.some((t) => t.isSelf));
    assert.ok(q3.targets.some((t) => t.name === "Sarah"));

    // 4. "Show me memories of me and my sister" -> relationship mode
    const q4 = await resolveTargetContext({
      query: "Show me memories of me and my sister",
      userId: "P01",
      currentUser: mockUser,
      knownPeople: mockPeople,
    });
    assert.equal(q4.resolved, true);
    assert.equal(q4.mode, TargetMode.RELATIONSHIP);
    assert.equal(q4.targets.length, 2);
    assert.ok(q4.targets.some((t) => t.isSelf));
    assert.ok(q4.targets.some((t) => t.relation === "sister"));

    // 5. "Show me photos from my birthday" -> NOT relationship mode, clean fallback
    const q5 = await resolveTargetContext({
      query: "Show me photos from my birthday",
      userId: "P01",
      currentUser: mockUser,
      knownPeople: mockPeople,
    });
    assert.equal(q5.resolved, false, "Ordinary query 'my birthday' must not resolve targets");
    assert.equal(q5.mode, null, "Must not enter relationship mode");
    assert.equal(q5.targets.length, 0);

    // 6. "Show me photos from Hyderabad" -> NOT relationship mode, clean fallback
    const q6 = await resolveTargetContext({
      query: "Show me photos from Hyderabad",
      userId: "P01",
      currentUser: mockUser,
      knownPeople: mockPeople,
    });
    assert.equal(q6.resolved, false, "Ordinary query 'Hyderabad' must not resolve targets");
    assert.equal(q6.mode, null, "Must not enter relationship mode");
    assert.equal(q6.targets.length, 0);

    // 7. "Show me photos of an unknown person named XYZ" -> clean empty/failed resolution
    const q7 = await resolveTargetContext({
      query: "Show me photos of an unknown person named XYZ",
      userId: "P01",
      currentUser: mockUser,
      knownPeople: mockPeople,
    });
    assert.equal(q7.resolved, false, "Unknown person query must not resolve targets");
    assert.equal(q7.mode, null, "Must not enter relationship mode");
    assert.equal(q7.targets.length, 0);
  });

  // ----------------------------------------------------
  // TEST M: Phase 10 Frontend Helper & Payload Safety Contract
  // ----------------------------------------------------
  await runAsync("TEST M: Phase 10 Frontend Helper & Payload Safety Contract", async () => {
    const { formatTargetFeedback, annotateMemorySourcesWithCategories, buildAskPayload } = await import("../../src/utils/targetContextHelper.js");

    // 1. formatTargetFeedback: Person mode
    const fbPerson = formatTargetFeedback({ mode: "person", targets: ["Sarah"] });
    assert.equal(fbPerson, "Showing memories with Sarah");

    // 2. formatTargetFeedback: Relationship mode with self
    const fbRelSelf = formatTargetFeedback(
      { mode: "relationship", targets: ["Sai", "Sarah"] },
      "Sai"
    );
    assert.equal(fbRelSelf, "Showing memories of you and Sarah");

    // 3. formatTargetFeedback: Relationship mode without self
    const fbRelOthers = formatTargetFeedback(
      { mode: "relationship", targets: ["Sarah", "John"] },
      "Sai"
    );
    assert.equal(fbRelOthers, "Showing memories of Sarah and John");

    // 4. formatTargetFeedback: Empty / null / malformed inputs
    assert.equal(formatTargetFeedback(null), null);
    assert.equal(formatTargetFeedback({ mode: "person", targets: [] }), null);
    assert.equal(formatTargetFeedback({}), null);

    // 5. annotateMemorySourcesWithCategories: Safely maps categories
    const rawSources = [
      { memoryId: "M101", title: "Trip to Goa", matchType: "entity_match" },
      { memoryId: "M102", title: "Solo hike", matchType: "entity_match" },
    ];
    const targetContextResult = {
      mode: "relationship",
      targets: ["Sai", "Sarah"],
      candidates: [
        { memoryId: "M101", category: CandidateCategory.DIRECT_SHARED, score: 0.94 },
      ],
    };
    const annotated = annotateMemorySourcesWithCategories(rawSources, targetContextResult);
    assert.equal(annotated[0].category, CandidateCategory.DIRECT_SHARED);
    assert.equal(annotated[1].category, undefined);

    // 6. annotateMemorySourcesWithCategories: Empty candidates or null targetContextResult does not crash
    assert.deepEqual(annotateMemorySourcesWithCategories(rawSources, null), rawSources);
    assert.deepEqual(annotateMemorySourcesWithCategories([], targetContextResult), []);
    assert.deepEqual(annotateMemorySourcesWithCategories(null, targetContextResult), null);

    // 7. buildAskPayload: Normal query (no targetContext attached)
    const normalPayload = buildAskPayload({ question: "Show me photos from Hyderabad", memSpaceId: "SPACE_1" });
    assert.equal(normalPayload.question, "Show me photos from Hyderabad");
    assert.equal(normalPayload.targetContext, undefined, "Normal payload must not have targetContext");

    // 8. buildAskPayload: Target-aware query (valid targetContext preserved)
    const targetPayload = buildAskPayload({
      question: "Show me photos of Sarah",
      memSpaceId: "SPACE_1",
      targetContext: { mode: "person", targets: [{ name: "Sarah" }] },
    });
    assert.ok(targetPayload.targetContext, "Target-aware payload preserves targetContext");
    assert.equal(targetPayload.targetContext.mode, "person");

    // 9. buildAskPayload: Empty targetContext (empty targets array) stripped cleanly
    const emptyTargetPayload = buildAskPayload({
      question: "Hello",
      memSpaceId: "SPACE_1",
      targetContext: { mode: "person", targets: [] },
    });
    assert.equal(emptyTargetPayload.targetContext, undefined, "Empty targets array must be stripped");
  });

  // ----------------------------------------------------
  // TEST N: Relationship Journal Query ("Create a journal of memories with my sister")
  // ----------------------------------------------------
  await runAsync("TEST N: Relationship journal query ('Create a journal of memories with my sister' -> Me + Sister)", async () => {
    const res = await resolveTargetContext({
      query: "Create a journal of memories with my sister",
      userId: "P01",
      currentUser: mockUser,
      knownPeople: mockPeople,
    });

    assert.equal(res.resolved, true);
    assert.equal(res.mode, TargetMode.RELATIONSHIP);
    assert.equal(res.targets.length, 2);
    assert.equal(res.targets[0].isSelf, true);
    assert.equal(res.targets[1].relation, "sister");
    assert.equal(res.targets[1].personId, "P02");

    // Retrieval ranking with relationship evidence
    const candidates = [
      {
        id: "M1",
        title: "Beach with Sister",
        peopleIds: ["P01", "P02"],
        bothInSameMedia: true,
        score: 0.8,
        matchType: "entity_match",
      },
      {
        id: "M2",
        title: "Sister Solo",
        peopleIds: ["P02"],
        bothInSameMedia: false,
        score: 0.9,
        matchType: "entity_match",
      },
    ];

    const scored = scoreCandidates(candidates, { targetContext: res });
    assert.ok(scored[0].score > scored[1].score, "Co-presence candidate M1 must rank higher than solo M2");
    assert.equal(scored[0].category, CandidateCategory.DIRECT_SHARED);
  });

  // ----------------------------------------------------
  // TEST O: Data-driven Conversation Title Generation
  // ----------------------------------------------------
  run("TEST O: Data-driven Conversation Title Generation", () => {
    // 1. Person target title
    const tPerson = generateConversationTitle(
      "Show me photos of my sister",
      { mode: TargetMode.PERSON, targets: [{ relation: "sister", name: "Tulasi", isSelf: false }] }
    );
    assert.equal(tPerson, "Photos of Sister");

    // 2. Relationship mode title
    const tRel = generateConversationTitle(
      "Photos with my sister",
      { mode: TargetMode.RELATIONSHIP, targets: [{ isSelf: true, name: "Me" }, { relation: "sister", name: "Tulasi", isSelf: false }] }
    );
    assert.equal(tRel, "Memories with Sister");

    // 3. Relationship journal title
    const tJournal = generateConversationTitle(
      "Create a journal of memories with my sister",
      { mode: TargetMode.RELATIONSHIP, targets: [{ isSelf: true, name: "Me" }, { relation: "sister", name: "Tulasi", isSelf: false }] }
    );
    assert.equal(tJournal, "Memories with Sister");

    // 4. Arbitrary relationship not in a hardcoded list
    const tMentor = generateConversationTitle(
      "Photos of my mentor",
      { mode: TargetMode.PERSON, targets: [{ relation: "mentor", name: "Dr. Smith", isSelf: false }] }
    );
    assert.equal(tMentor, "Photos of Mentor");

    const tRoommate = generateConversationTitle(
      "Memories with my roommate",
      { mode: TargetMode.RELATIONSHIP, targets: [{ isSelf: true, name: "Me" }, { relation: "roommate", name: "Alex", isSelf: false }] }
    );
    assert.equal(tRoommate, "Memories with Roommate");

    const tTwoPeople = generateConversationTitle(
      "Memories with Sarah and John",
      { mode: TargetMode.RELATIONSHIP, targets: [{ name: "Sarah", isSelf: false }, { name: "John", isSelf: false }] }
    );
    assert.equal(tTwoPeople, "Memories with Sarah and John");

    // 5. Arbitrary place not in a hardcoded list (when structured metadata exists)
    const tPlace = generateConversationTitle(
      "Show me memories from Kyoto",
      null,
      [{ location: "Kyoto, Japan", type: "memory" }]
    );
    assert.equal(tPlace, "Kyoto Memories");

    const tTrip = generateConversationTitle(
      "Our Reykjavik trip",
      null,
      [{ location: "Reykjavik", type: "memory" }]
    );
    assert.equal(tTrip, "Reykjavik Trip");

    // 6. Person + arbitrary place from structured metadata
    const tPersonPlace = generateConversationTitle(
      "Show me photos of my mentor in Kyoto",
      { mode: TargetMode.PERSON, targets: [{ relation: "mentor", name: "Dr. Smith", isSelf: false }] },
      [{ location: "Kyoto, Japan" }]
    );
    assert.equal(tPersonPlace, "Photos of Mentor in Kyoto");

    // 7. Place from activePlaces in conversationContext
    const tActivePlace = generateConversationTitle(
      "What happened on our trip?",
      null,
      [],
      { activePlaces: ["Santorini"] }
    );
    assert.equal(tActivePlace, "Santorini Trip");

    // 8. Document title from source metadata
    const tDoc = generateConversationTitle(
      "What does my CN document say about flow control?",
      null,
      [{ type: "document", documentName: "CN UNIT-2 NOTES.pdf" }]
    );
    assert.equal(tDoc, "Flow Control in CN UNIT-2 NOTES");

    const tDocGeneral = generateConversationTitle(
      "Summarize this document",
      null,
      [{ type: "document", documentName: "System Architecture.docx" }]
    );
    assert.equal(tDocGeneral, "System Architecture");

    // 9. Generic fallback when structured context is unavailable
    const tFallback1 = generateConversationTitle("What happened during my birthday?");
    assert.equal(tFallback1, "During My Birthday");

    const tFallback2 = generateConversationTitle("Can you please find my favorite recipes?");
    assert.equal(tFallback2, "My Favorite Recipes");

    const tLong = generateConversationTitle(
      "A very long query with multiple descriptive words that exceeds the maximum conversation title character limit of MemoryWeaver"
    );
    assert.ok(tLong.length <= 45, `Long title should be capped <= 45 chars, got ${tLong.length}`);
    assert.ok(tLong.endsWith("..."), "Long title should end with ellipsis");

    // 10. Empty and whitespace queries
    assert.equal(generateConversationTitle(""), "New Conversation");
    assert.equal(generateConversationTitle("   "), "New Conversation");
    assert.equal(generateConversationTitle(null), "New Conversation");
  });

  // ----------------------------------------------------
  // Summary
  // ----------------------------------------------------
  console.log("\n====================================================");
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log("====================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Test runner threw error:", err);
  process.exit(1);
});
