import assert from "node:assert/strict";
import { GraphRetrievalProvider } from "../services/providers/graphProvider.js";
import { UnifiedRetrievalOrchestrator } from "../services/unifiedRetrieval.js";
import { scoreCandidates } from "../services/relevanceScorer.js";
import { CandidateCategory, TargetMode } from "../services/targetContext.js";

async function runTests() {
  console.log("====================================================");
  console.log("GRAPH PROVIDER & CANDIDATE FUSION TEST SUITE");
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

  // 1. GraphRAG success (Mocking fetch / custom retriever)
  await test("1. GraphRAG success: normalizes Python /retrieve/rag response", async () => {
    const mockPythonResponse = {
      user_prompt: "Show me memories of me and my sister",
      refined_prompt: "Photos of user and sister",
      query_embedding_dimension: 512,
      knowledge_graph_results: {
        nodes: [
          { id: "person_tulasi", type: "Person", label: "Tulasi" },
          { id: "person_me", type: "Person", label: "Me" },
          { id: "event_diwali", type: "Event", label: "Diwali 2024" },
        ],
        relationships: [
          { source: "person_tulasi", target: "media_101", type: "APPEARS_IN" },
          { source: "person_me", target: "media_101", type: "APPEARS_IN" },
          { source: "media_101", target: "event_diwali", type: "PART_OF" },
        ],
        media_results: [
          {
            id: "media_101",
            mediaId: "media_101",
            memoryId: "mem_201",
            caption: "Diwali celebration with sister",
            eventTitle: "Diwali 2024",
            people: ["Tulasi", "Me", "sister", "me"],
            graphScore: 18.0,
          },
        ],
      },
    };

    // Inject custom retriever simulating successful fetch to /retrieve/rag
    const provider = new GraphRetrievalProvider({
      customGraphRetriever: async () => {
        return provider._normalizeGraphOutput(
          mockPythonResponse,
          {
            mode: "relationship",
            targets: [
              { personId: "P_ME", name: "Me", relation: "self", isSelf: true },
              { personId: "P_SIS", name: "Tulasi", relation: "sister" },
            ],
          },
          "user_1",
          "space_1"
        );
      },
    });

    const res = await provider.retrieve({
      targetContext: {
        mode: "relationship",
        targets: [
          { personId: "P_ME", name: "Me", relation: "self", isSelf: true },
          { personId: "P_SIS", name: "Tulasi", relation: "sister" },
        ],
      },
      userId: "user_1",
      memSpaceId: "space_1",
      query: "Show me memories of me and my sister",
    });

    assert.equal(res.available, true);
    assert.equal(res.status, "ok");
    assert.equal(res.memories.length, 1);
    assert.equal(res.memories[0].memoryId, "mem_201");
    assert.equal(res.memories[0].bothInSameMedia, true);
    assert.equal(res.evidence.length, 1);
    assert.equal(res.evidence[0].memoryId, "mem_201");
    assert.equal(res.evidence[0].relationshipStrength, 0.95);
  });

  // 2. GraphRAG unavailable (graceful fallback without fabrication)
  await test("2. GraphRAG unavailable: returns clean unavailable status without throwing", async () => {
    const provider = new GraphRetrievalProvider({
      triggerUrl: "http://127.0.0.1:59999", // Unreachable port
      timeoutMs: 500,
    });

    const res = await provider.retrieve({
      targetContext: { targets: [{ personId: "P01", name: "Sarah" }] },
      userId: "user_1",
      memSpaceId: "space_1",
      query: "Show me photos of Sarah",
    });

    assert.equal(res.available, false);
    assert.equal(res.status, "unavailable");
    assert.deepEqual(res.memories, []);
    assert.deepEqual(res.evidence, []);
  });

  // 3. GraphRAG timeout (handled safely)
  await test("3. GraphRAG timeout: returns clean unavailable status", async () => {
    const provider = new GraphRetrievalProvider({
      triggerUrl: "http://10.255.255.1:6001", // Non-routable IP to force timeout
      timeoutMs: 50,
    });

    const res = await provider.retrieve({
      targetContext: { targets: [{ personId: "P01" }] },
      userId: "user_1",
      memSpaceId: "space_1",
      query: "Timeout test query",
    });

    assert.equal(res.available, false);
    assert.equal(res.status, "unavailable");
    assert.deepEqual(res.evidence, []);
  });

  // 4. Malformed GraphRAG response
  await test("4. Malformed GraphRAG response: returns clean malformed status", async () => {
    const provider = new GraphRetrievalProvider({
      customGraphRetriever: async () => {
        return provider._getUnconfiguredResult("malformed", "Invalid response structure");
      },
    });

    const res = await provider.retrieve({
      targetContext: { targets: [{ personId: "P01" }] },
      userId: "user_1",
      memSpaceId: "space_1",
      query: "Malformed test",
    });

    assert.equal(res.available, false);
    assert.equal(res.status, "malformed");
    assert.deepEqual(res.evidence, []);
  });

  // 5. Empty GraphRAG result
  await test("5. Empty GraphRAG result: returns available: true, status: ok/empty with empty arrays", async () => {
    const provider = new GraphRetrievalProvider();
    const normalized = provider._normalizeGraphOutput(
      {
        knowledge_graph_results: { nodes: [], relationships: [], media_results: [] },
      },
      { targets: [{ personId: "P01" }] },
      "user_1",
      "space_1"
    );

    assert.equal(normalized.available, true);
    assert.equal(normalized.status, "ok");
    assert.deepEqual(normalized.memories, []);
    assert.deepEqual(normalized.evidence, []);
  });

  // 6. Graph candidate normalization
  await test("6. Graph candidate normalization: correctly maps attributes and matchType", async () => {
    const provider = new GraphRetrievalProvider();
    const raw = {
      knowledge_graph_results: {
        nodes: [{ id: "n1", type: "Person", label: "Sarah" }],
        relationships: [],
        media_results: [
          {
            id: "m1",
            mediaId: "m1",
            memoryId: "mem1",
            caption: "Trip to Paris",
            location: "Paris",
            eventTitle: "Paris Vacation",
            tags: ["eiffel", "vacation"],
            people: ["Sarah"],
            graphScore: 10.0,
          },
        ],
      },
    };

    const targetContext = { mode: "person", targets: [{ personId: "P_SARAH", name: "Sarah" }] };
    const normalized = provider._normalizeGraphOutput(raw, targetContext, "user_1", "space_1");

    assert.equal(normalized.memories.length, 1);
    const cand = normalized.memories[0];
    assert.equal(cand.id, "mem1");
    assert.equal(cand.memoryId, "mem1");
    assert.equal(cand.location, "Paris");
    assert.equal(cand.matchType, "graph_traversal");
    assert.equal(normalized.evidence[0].presenceScore, 1.0);
  });

  // 7. Graph + Mongo candidate fusion & 8. Duplicate memory suppression
  await test("7 & 8. Candidate fusion & duplicate memory suppression", async () => {
    // Mock Mongo candidate provider returning mem1 and mem2
    const mockMongoProvider = {
      name: "EntityRetrievalProvider",
      canHandle: () => true,
      retrieve: async () => [
        {
          id: "mem_1",
          memoryId: "mem_1",
          title: "Mongo Memory 1",
          score: 0.85,
          matchType: "entity_match",
          matchedTargetIds: ["P01"],
          peopleIds: ["P01"],
        },
        {
          id: "mem_2",
          memoryId: "mem_2",
          title: "Mongo Memory 2",
          score: 0.80,
          matchType: "entity_match",
          matchedTargetIds: ["P01"],
          peopleIds: ["P01"],
        },
      ],
    };

    // Mock Graph provider returning mem_1 (duplicate of Mongo) and mem_3 (unique from Graph)
    const mockGraphProvider = {
      name: "GraphRetrievalProvider",
      canHandle: () => true,
      retrieve: async () => ({
        available: true,
        status: "ok",
        memories: [
          {
            id: "mem_1",
            memoryId: "mem_1",
            title: "Graph Enriched Memory 1",
            bothInSameMedia: true,
            tags: ["graph_tag"],
            matchType: "graph_traversal",
          },
          {
            id: "mem_3",
            memoryId: "mem_3",
            title: "Graph Unique Memory 3",
            bothInSameMedia: false,
            bothInSameMemory: true,
            matchType: "graph_traversal",
          },
        ],
        evidence: [
          { memoryId: "mem_1", relationshipStrength: 0.95 },
          { memoryId: "mem_3", relationshipStrength: 0.85 },
        ],
      }),
    };

    const orchestrator = new UnifiedRetrievalOrchestrator([
      mockMongoProvider,
      mockGraphProvider,
    ]);

    const targetContext = {
      mode: TargetMode.RELATIONSHIP,
      targets: [
        { personId: "P01", name: "Me", relation: "self" },
        { personId: "P02", name: "Sarah", relation: "sister" },
      ],
    };

    const res = await orchestrator.retrieve({
      userId: "u1",
      memSpaceId: "s1",
      query: "Show me memories of me and Sarah",
      targetContext,
      limit: 10,
    });

    // Exactly 3 unique memories: mem_1, mem_2, mem_3. No duplicates!
    const memoryIds = res.results.map((r) => r.memoryId);
    assert.equal(new Set(memoryIds).size, 3);
    assert.deepEqual(memoryIds.sort(), ["mem_1", "mem_2", "mem_3"]);

    // mem_1 should have merged bothInSameMedia from graph
    const mem1 = res.results.find((r) => r.memoryId === "mem_1");
    assert.equal(mem1.category, CandidateCategory.DIRECT_SHARED);
  });

  // 9. Relationship evidence reaching scorer
  await test("9. Relationship evidence reaching scorer: graph relationship evidence elevates ranking", async () => {
    const candidates = [
      {
        id: "mem_individual",
        memoryId: "mem_individual",
        title: "Individual photo",
        matchedTargetIds: ["P01"],
        peopleIds: ["P01"],
        bothInSameMedia: false,
        bothInSameMemory: false,
      },
      {
        id: "mem_graph_shared",
        memoryId: "mem_graph_shared",
        title: "Shared photo in graph",
        matchedTargetIds: ["P01", "P02"],
        peopleIds: ["P01", "P02"],
        bothInSameMedia: true,
        bothInSameMemory: true,
      },
    ];

    const graphData = {
      evidence: [
        { memoryId: "mem_graph_shared", relationshipStrength: 0.95 },
        { memoryId: "mem_individual", relationshipStrength: 0.30 },
      ],
    };

    const targetContext = {
      mode: TargetMode.RELATIONSHIP,
      targets: [
        { personId: "P01", name: "Me", relation: "self" },
        { personId: "P02", name: "Sister", relation: "sister" },
      ],
    };

    const scored = scoreCandidates(candidates, {
      targetContext,
      query: "Show me memories of me and my sister",
      graphData,
    });

    assert.equal(scored[0].memoryId, "mem_graph_shared");
    assert.equal(scored[0].evidence.relationshipStrength, 0.95);
    assert.equal(scored[0].evidence.coPresence, 1.0);
    assert.ok(scored[0].score > scored[1].score);
  });

  // 10. Normal Ask behavior remaining intact without targetContext
  await test("10. Normal Ask behavior remaining intact: normal query ignores graph without targetContext", async () => {
    const mockImageProvider = {
      name: "ImageRetrievalProvider",
      canHandle: () => true,
      retrieve: async () => [
        { id: "img_hyd", memoryId: "mem_hyd", title: "Charminar", matchType: "semantic_vector", score: 0.88 },
      ],
    };

    const provider = new GraphRetrievalProvider();
    // Without targetContext, canHandle is false
    assert.equal(provider.canHandle({ query: "Show me photos from Hyderabad" }), false);

    const orchestrator = new UnifiedRetrievalOrchestrator([mockImageProvider, provider]);
    const res = await orchestrator.retrieve({
      userId: "u1",
      memSpaceId: "s1",
      query: "Show me photos from Hyderabad",
      targetContext: null,
    });

    assert.equal(res.results.length, 1);
    assert.equal(res.results[0].id, "img_hyd");
    assert.equal(res.results[0].matchType, "semantic_vector");
    assert.equal(res.targetContextResult, undefined);
  });

  console.log("\n====================================================");
  console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log("====================================================");

  if (failed > 0) process.exit(1);
}

runTests();
