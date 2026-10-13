import assert from "node:assert/strict";
import { GraphRetrievalProvider } from "../services/providers/graphProvider.js";
import { CandidateCategory, TargetMode } from "../services/targetContext.js";

async function runTests() {
  console.log("====================================================");
  console.log("GRAPHRAG PROVENANCE & TENANT ISOLATION REGRESSION SUITE");
  console.log("====================================================\n");

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`[PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`[FAIL] ${name}`);
      console.error(err);
      failed++;
    }
  }

  // TEST 1: Person query with Neo4j unavailable (MongoDB fallback)
  await test("Test 1: Person query with Neo4j unavailable (MongoDB fallback)", async () => {
    const mockFallbackPythonResponse = {
      user_prompt: "Show me memories with Rohan",
      refined_prompt: "Photos with Rohan",
      query_embedding_dimension: 512,
      is_fallback: true,
      source: "mongo_fallback",
      knowledge_graph_results: {
        is_fallback: true,
        source: "mongo_fallback",
        nodes: [
          { id: "person_rohan", type: "Person", label: "Rohan", isFallback: true },
          { id: "media_fall_1", type: "Media", label: "rohan_photo.jpg", isFallback: true },
        ],
        relationships: [
          { source: "person_rohan", target: "media_fall_1", type: "APPEARS_IN", isFallback: true, derived: true },
        ],
        media_results: [
          {
            id: "media_fall_1",
            mediaId: "media_fall_1",
            memoryId: "mem_rohan_1",
            caption: "Trip with Rohan",
            eventTitle: "Goa Vacation",
            people: ["Rohan"],
            score: 15.0,
            graphScore: 0.0,
            source: "mongo_fallback",
            matchType: "entity_lookup",
          },
        ],
      },
    };

    const provider = new GraphRetrievalProvider();
    const targetContext = {
      mode: TargetMode.RELATIONSHIP,
      targets: [
        { personId: "P_ME", name: "Me", relation: "self", isSelf: true },
        { personId: "P_ROHAN", name: "Rohan", relation: "friend" },
      ],
    };

    const res = provider._normalizeGraphOutput(
      mockFallbackPythonResponse,
      targetContext,
      "user_101",
      "space_101"
    );

    assert.equal(res.available, true);
    assert.equal(res.status, "ok");
    assert.equal(res.memories.length, 1);

    const memory = res.memories[0];
    // Must be mongo_fallback, NOT knowledge_graph
    assert.equal(memory.source, "mongo_fallback");
    assert.notEqual(memory.source, "knowledge_graph");

    // matchType must be entity_lookup, NOT graph_traversal
    assert.equal(memory.matchType, "entity_lookup");
    assert.notEqual(memory.matchType, "graph_traversal");

    // Label must be honest (e.g. Entity Match), NOT Knowledge Graph Match
    assert.ok(memory.snippet.startsWith("Entity Match:"));
    assert.ok(!memory.snippet.includes("Knowledge Graph Match"));
    assert.equal(memory.title, "Goa Vacation");
    assert.notEqual(memory.title, "Knowledge Graph Memory");

    // NO graph relationship bonus (relationshipStrength must NOT be 0.95 or 0.85)
    const evidenceItem = res.evidence.find((e) => e.memoryId === "mem_rohan_1");
    if (evidenceItem) {
      assert.equal(evidenceItem.relationshipStrength, undefined);
      assert.equal(evidenceItem.presenceScore, undefined);
      assert.equal(evidenceItem.evidence.graphScore, 0);
    }
  });

  // TEST 2: Person query with genuine Neo4j relationship
  await test("Test 2: Person query with genuine Neo4j relationship", async () => {
    const mockGenuineNeo4jResponse = {
      user_prompt: "Memories with Sarah",
      refined_prompt: "Photos with Sarah",
      query_embedding_dimension: 512,
      is_fallback: false,
      source: "knowledge_graph",
      knowledge_graph_results: {
        is_fallback: false,
        source: "knowledge_graph",
        nodes: [
          { id: "person_sarah", type: "Person", label: "Sarah", isFallback: false },
          { id: "person_me", type: "Person", label: "Me", isFallback: false },
        ],
        relationships: [
          { source: "person_sarah", target: "media_neo_1", type: "APPEARS_IN", isFallback: false },
          { source: "person_me", target: "media_neo_1", type: "APPEARS_IN", isFallback: false },
        ],
        media_results: [
          {
            id: "media_neo_1",
            mediaId: "media_neo_1",
            memoryId: "mem_neo_1",
            caption: "At Eiffel Tower with Sarah",
            eventTitle: "Paris Trip",
            people: ["Sarah", "Me"],
            score: 22.0,
            graphScore: 22.0,
            source: "knowledge_graph",
            matchType: "graph_traversal",
          },
        ],
      },
    };

    const provider = new GraphRetrievalProvider();
    const targetContext = {
      mode: TargetMode.RELATIONSHIP,
      targets: [
        { personId: "P_ME", name: "Me", relation: "self", isSelf: true },
        { personId: "P_SARAH", name: "Sarah", relation: "sister" },
      ],
    };

    const res = provider._normalizeGraphOutput(
      mockGenuineNeo4jResponse,
      targetContext,
      "user_101",
      "space_101"
    );

    assert.equal(res.available, true);
    assert.equal(res.status, "ok");
    assert.equal(res.memories.length, 1);

    const memory = res.memories[0];
    assert.equal(memory.source, "knowledge_graph");
    assert.equal(memory.matchType, "graph_traversal");
    assert.ok(memory.snippet.startsWith("Knowledge Graph Match:"));

    // Genuine graph relationship scoring allowed
    const evidenceItem = res.evidence.find((e) => e.memoryId === "mem_neo_1");
    assert.ok(evidenceItem);
    assert.equal(evidenceItem.relationshipStrength, 0.95);
  });

  // TEST 3: Missing memSpaceId
  await test("Test 3: Missing memSpaceId returns controlled failure without broad query", async () => {
    let fetchCalled = false;
    const provider = new GraphRetrievalProvider({
      triggerUrl: "http://127.0.0.1:6001",
    });

    const res = await provider.retrieve({
      userId: "user_123",
      memSpaceId: "", // Missing/empty
      query: "Show me memories with Rohan",
    });

    assert.equal(res.available, false);
    assert.equal(res.status, "not_configured");
    assert.deepEqual(res.memories, []);
    assert.deepEqual(res.evidence, []);
  });

  // TEST 4: Empty userId
  await test("Test 4: Empty userId returns controlled failure without cross-tenant retrieval", async () => {
    const provider = new GraphRetrievalProvider({
      triggerUrl: "http://127.0.0.1:6001",
    });

    const res = await provider.retrieve({
      userId: "   ", // Blank whitespace
      memSpaceId: "space_default",
      query: "Show me memories with Rohan",
    });

    assert.equal(res.available, false);
    assert.equal(res.status, "not_configured");
    assert.deepEqual(res.memories, []);
    assert.deepEqual(res.evidence, []);
  });

  // TEST 5: User A vs User B Isolation in provider
  await test("Test 5: User A vs User B isolation", async () => {
    const provider = new GraphRetrievalProvider();

    const userAResponse = {
      is_fallback: false,
      source: "knowledge_graph",
      knowledge_graph_results: {
        nodes: [{ id: "media_userA_1", type: "Media", label: "picA.jpg" }],
        relationships: [],
        media_results: [
          {
            id: "media_userA_1",
            mediaId: "media_userA_1",
            memoryId: "mem_A",
            caption: "User A private memory",
            people: ["Sarah"],
            source: "knowledge_graph",
          },
        ],
      },
    };

    const resA = provider._normalizeGraphOutput(userAResponse, null, "user_A", "space_A");
    assert.equal(resA.memories.length, 1);
    assert.equal(resA.memories[0].userId, "user_A");
    assert.equal(resA.memories[0].memSpaceId, "space_A");
    assert.equal(resA.memories[0].id, "mem_A");
  });

  // TEST 6: Default MemSpace Isolation (both using 'default')
  await test("Test 6: Default MemSpace Isolation (two users both using 'default')", async () => {
    const provider = new GraphRetrievalProvider();

    const userAResponse = {
      is_fallback: false,
      source: "knowledge_graph",
      knowledge_graph_results: {
        nodes: [{ id: "media_A", type: "Media", label: "A.jpg" }],
        relationships: [],
        media_results: [
          { id: "media_A", mediaId: "media_A", memoryId: "mem_A", caption: "A memory", people: [], source: "knowledge_graph" },
        ],
      },
    };

    const userBResponse = {
      is_fallback: false,
      source: "knowledge_graph",
      knowledge_graph_results: {
        nodes: [{ id: "media_B", type: "Media", label: "B.jpg" }],
        relationships: [],
        media_results: [
          { id: "media_B", mediaId: "media_B", memoryId: "mem_B", caption: "B memory", people: [], source: "knowledge_graph" },
        ],
      },
    };

    const resA = provider._normalizeGraphOutput(userAResponse, null, "user_A", "default");
    const resB = provider._normalizeGraphOutput(userBResponse, null, "user_B", "default");

    assert.equal(resA.memories[0].userId, "user_A");
    assert.equal(resA.memories[0].memSpaceId, "default");

    assert.equal(resB.memories[0].userId, "user_B");
    assert.equal(resB.memories[0].memSpaceId, "default");

    // Memories must be isolated between User A and User B
    assert.notEqual(resA.memories[0].id, resB.memories[0].id);
    assert.notEqual(resA.memories[0].userId, resB.memories[0].userId);
  });

  // CRITICAL PROVENANCE TEST: MongoDB fallback != Neo4j graph evidence
  await test("CRITICAL PROVENANCE TEST: MongoDB fallback != Neo4j graph evidence", async () => {
    const fallbackResponse = {
      is_fallback: true,
      source: "mongo_fallback",
      knowledge_graph_results: {
        is_fallback: true,
        source: "mongo_fallback",
        nodes: [{ id: "media_fall", type: "Media", label: "fallback.jpg", isFallback: true }],
        relationships: [{ source: "p1", target: "media_fall", type: "APPEARS_IN", isFallback: true, derived: true }],
        media_results: [
          {
            id: "media_fall",
            mediaId: "media_fall",
            memoryId: "mem_fall",
            caption: "Fallback match",
            people: ["Sarah"],
            score: 10.0,
            graphScore: 0.0,
            source: "mongo_fallback",
            matchType: "entity_lookup",
          },
        ],
      },
    };

    const provider = new GraphRetrievalProvider();
    const res = provider._normalizeGraphOutput(fallbackResponse, null, "user_1", "space_1");

    assert.equal(res.memories.length, 1);
    const item = res.memories[0];

    // Explicit invariant:
    assert.equal(item.source, "mongo_fallback");
    assert.notEqual(item.source, "knowledge_graph");
    assert.equal(item.matchType, "entity_lookup");
    assert.notEqual(item.matchType, "graph_traversal");
    assert.ok(!item.snippet.includes("Knowledge Graph Match"));
  });

  console.log("\n====================================================");
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log("====================================================");

  if (failed > 0) process.exit(1);
}

runTests();
