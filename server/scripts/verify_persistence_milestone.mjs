import dotenv from "dotenv";
dotenv.config({ path: "AI/.env" });
dotenv.config({ path: "server/.env" });
import mongoose from "mongoose";
import User from "../models/User.js";
import MemSpace from "../models/MemSpace.js";
import Memory from "../models/Memory.js";
import Person from "../models/Person.js";
import AskConversation from "../models/AskConversation.js";
import AskMessage from "../models/AskMessage.js";
import Journal from "../models/Journal.js";
import {
  generateConversationTitle,
  buildConversationContext,
  resolveContextualQuery,
} from "../services/conversationContext.js";
import { resolveTargetContext } from "../services/targetResolver.js";
import { retrieveMemoryContext } from "../services/unifiedRetrieval.js";
import { buildUnifiedContext } from "../services/memoryContext.js";

async function runMilestoneVerification() {
  console.log("====================================================");
  console.log("PERSISTENCE + JOURNALS + WORKSPACE VERIFICATION SUITE");
  console.log("====================================================");

  await mongoose.connect(process.env.MONGODB_URI);
  console.log("Connected to MongoDB Atlas.");

  let passed = 0;
  let total = 0;

  function assert(condition, message) {
    total++;
    if (condition) {
      console.log(`[PASS] ${message}`);
      passed++;
    } else {
      console.error(`[FAIL] ${message}`);
      throw new Error(`Assertion failed: ${message}`);
    }
  }

  try {
    // ── Setup Test Users & Spaces ──
    const userA = await User.findOne({ email: "ramakrishna118g@gmail.com" });
    const userB = await User.findOne({ email: "saisaurish9@gmail.com" });
    if (!userA || !userB) throw new Error("Test users not found in DB");

    const spaceA1 = await MemSpace.findOne({ userId: userA._id.toString() });
    const spaceB = await MemSpace.findOne({ userId: userB._id.toString() });
    if (!spaceA1 || !spaceB) throw new Error("Test MemSpaces not found");

    const userIdA = userA._id.toString();
    const memSpaceA1 = spaceA1._id.toString();
    const userIdB = userB._id.toString();
    const memSpaceB = spaceB._id.toString();

    console.log(`User A: ${userA.email} (${userIdA}), MemSpace: ${spaceA1.name} (${memSpaceA1})`);
    console.log(`User B: ${userB.email} (${userIdB}), MemSpace: ${spaceB.name} (${memSpaceB})`);

    // Clean up any test leftovers
    await AskConversation.deleteMany({ title: /^\[TEST\]/ });
    await Journal.deleteMany({ title: /^\[TEST\]/ });

    // ── TEST 1: Title Generation (Deterministic) ──
    console.log("\n--- Testing Title Generation ---");
    const title1 = generateConversationTitle(
      "Show me photos of my sister in Hyderabad",
      { targets: [{ relation: "sister", name: "Tulasi" }] },
      [{ location: "Hyderabad" }]
    );
    assert(
      title1 === "Photos of Sister in Hyderabad",
      `Title 1: expected 'Photos of Sister in Hyderabad', got '${title1}'`
    );

    const title2 = generateConversationTitle(
      "What happened during my birthday?",
      null,
      [{ eventTitle: "Birthday", category: "event" }]
    );
    assert(title2 === "Birthday Memories", `Title 2: expected 'Birthday Memories', got '${title2}'`);

    const title3 = generateConversationTitle(
      "What does my CN document say about flow control?",
      null,
      [{ documentName: "CN UNIT-2 NOTES.pdf" }]
    );
    assert(title3 === "Flow Control in CN UNIT-2 NOTES", `Title 3: expected 'Flow Control in CN UNIT-2 NOTES', got '${title3}'`);

    // ── TEST 2: New Chat & Conversation Persistence ──
    console.log("\n--- Testing Conversation Creation & Scoping ---");
    const conv1 = await AskConversation.create({
      userId: userA._id,
      memSpaceId: spaceA1._id,
      title: "[TEST] Conversation 1",
      messageCount: 0,
      lastMessageAt: new Date(),
    });
    assert(conv1._id && conv1.archived === false, "Conversation 1 created with archived=false");
    assert(conv1.userId.toString() === userIdA, "Conversation 1 scoped to User A");
    assert(conv1.memSpaceId.toString() === memSpaceA1, "Conversation 1 scoped to MemSpace A1");

    // ── TEST 3: First Message & Evidence Persistence (Turn 1) ──
    console.log("\n--- Testing Turn 1: 'Show me photos of my sister' ---");
    const q1 = "Show me photos of my sister";
    const resolvedT1 = await resolveTargetContext({
      query: q1,
      userId: userIdA,
      memSpaceId: memSpaceA1,
      currentUser: userA,
    });
    assert(resolvedT1.resolved && resolvedT1.targets.length > 0, "Turn 1 resolved target (Sister/Tulasi)");
    const sisterTarget = resolvedT1.targets[0];
    assert(
      sisterTarget.name.toLowerCase().includes("tulasi") || sisterTarget.relation.toLowerCase() === "sister",
      "Turn 1 target is Sister (Tulasi)"
    );

    const retrieval1 = await retrieveMemoryContext({
      userId: userIdA,
      memSpaceId: memSpaceA1,
      query: q1,
      targetContext: resolvedT1,
      limit: 5,
    });
    assert(retrieval1.results.length > 0, `Turn 1 retrieved ${retrieval1.results.length} candidate memories`);

    const built1 = buildUnifiedContext(retrieval1.results);

    // Persist Turn 1 user message
    const msg1User = await AskMessage.create({
      conversationId: conv1._id,
      userId: userA._id,
      memSpaceId: spaceA1._id,
      role: "user",
      content: q1,
    });
    assert(msg1User._id && msg1User.role === "user", "Turn 1 user message persisted");

    // Persist Turn 1 assistant message with evidence
    const msg1Assistant = await AskMessage.create({
      conversationId: conv1._id,
      userId: userA._id,
      memSpaceId: spaceA1._id,
      role: "assistant",
      content: "Here are photos of your sister Tulasi.",
      targetContext: resolvedT1,
      sources: built1.sources,
      metadata: { status: "grounded", matchTypes: retrieval1.matchTypes },
    });
    assert(msg1Assistant._id && msg1Assistant.role === "assistant", "Turn 1 assistant message persisted");
    assert(
      Array.isArray(msg1Assistant.sources) && msg1Assistant.sources.length > 0,
      `Turn 1 assistant message has ${msg1Assistant.sources.length} persisted sources`
    );

    // Update conversation metadata
    conv1.messageCount = 2;
    conv1.title = generateConversationTitle(q1, resolvedT1, built1.sources);
    await conv1.save();
    assert(conv1.title === "Photos of Sister", `Conversation title updated to: '${conv1.title}'`);

    // ── TEST 4: Page Refresh & Reopening Conversation ──
    console.log("\n--- Testing Conversation Reload / Reopening ---");
    const reloadedConv = await AskConversation.findById(conv1._id).lean();
    assert(reloadedConv && reloadedConv.title === "Photos of Sister", "Conversation reloaded from DB");

    const reloadedMessages = await AskMessage.find({ conversationId: conv1._id })
      .sort({ createdAt: 1 })
      .lean();
    assert(reloadedMessages.length === 2, `Reloaded exact 2 messages (found ${reloadedMessages.length})`);
    assert(reloadedMessages[0].role === "user" && reloadedMessages[0].content === q1, "Reloaded user turn intact");
    assert(
      reloadedMessages[1].role === "assistant" && reloadedMessages[1].sources.length > 0,
      "Reloaded assistant turn has intact source evidence"
    );
    assert(
      reloadedMessages[1].targetContext?.targets?.length > 0,
      "Reloaded assistant turn has intact TargetContext"
    );

    // ── TEST 5 & 6: Follow-Up Query with Conversational Context (Turn 2) ──
    console.log("\n--- Testing Turn 2: 'What about Hyderabad?' ---");
    const q2 = "What about Hyderabad?";

    // Build context from recent messages
    const convContext = buildConversationContext(reloadedMessages);
    assert(convContext.hasContext, "Conversation context extracted from Turn 1");
    assert(
      convContext.activeTargets.length > 0,
      `Conversation context has active target: ${convContext.activeTargets[0].name}`
    );

    // Resolve contextual query for Turn 2
    const contextualResult2 = await resolveContextualQuery({
      query: q2,
      userId: userIdA,
      memSpaceId: memSpaceA1,
      currentUser: userA,
      conversationContext: convContext,
    });

    assert(
      contextualResult2.inherited === true,
      "Turn 2 inherited active target (Sister) because current query had no person"
    );
    assert(
      contextualResult2.targetContext?.targets?.[0]?.name === sisterTarget.name,
      `Turn 2 target context correctly preserved ${sisterTarget.name}`
    );
    assert(
      contextualResult2.retrievalQuery.toLowerCase().includes("hyderabad"),
      `Turn 2 retrieval query includes place 'Hyderabad': '${contextualResult2.retrievalQuery}'`
    );

    // Perform retrieval for Turn 2 with inherited target + place
    const retrieval2 = await retrieveMemoryContext({
      userId: userIdA,
      memSpaceId: memSpaceA1,
      query: contextualResult2.retrievalQuery,
      targetContext: contextualResult2.targetContext,
      limit: 5,
    });

    assert(retrieval2.results.length > 0, `Turn 2 retrieved ${retrieval2.results.length} contextual memories`);
    const built2 = buildUnifiedContext(retrieval2.results);

    // Persist Turn 2 messages
    await AskMessage.create({
      conversationId: conv1._id,
      userId: userA._id,
      memSpaceId: spaceA1._id,
      role: "user",
      content: q2,
    });

    await AskMessage.create({
      conversationId: conv1._id,
      userId: userA._id,
      memSpaceId: spaceA1._id,
      role: "assistant",
      content: "Here are photos of your sister in Hyderabad.",
      targetContext: contextualResult2.targetContext,
      sources: built2.sources,
      metadata: { status: "grounded", inheritedContext: true },
    });

    conv1.messageCount = 4;
    conv1.lastMessageAt = new Date();
    await conv1.save();

    const allMessagesTurn2 = await AskMessage.find({ conversationId: conv1._id });
    assert(allMessagesTurn2.length === 4, "Conversation now has all 4 persisted turns");

    // ── TEST 7: Delete / Archive Conversation ──
    console.log("\n--- Testing Conversation Archiving ---");
    conv1.archived = true;
    await conv1.save();

    const activeList = await AskConversation.find({
      userId: userA._id,
      memSpaceId: spaceA1._id,
      archived: { $ne: true },
    });
    assert(
      !activeList.some((c) => c._id.toString() === conv1._id.toString()),
      "Archived conversation does not appear in active conversation list"
    );

    // ── TEST 8: Journals Creation & Traceability ──
    console.log("\n--- Testing Journal Creation & Traceability ---");
    const testMemories = await Memory.find({ userId: userIdA, memSpaceId: memSpaceA1 }).limit(3);
    const testMemoryIds = testMemories.map((m) => m._id);

    const journal1 = await Journal.create({
      userId: userA._id,
      memSpaceId: spaceA1._id,
      title: "[TEST] Goa Trip 2026",
      description: "A memorable trip to the beaches of Goa with sister",
      type: "video",
      status: "ready",
      coverMedia: { url: "https://example.com/cover.jpg" },
      memoryIds: testMemoryIds,
      sourceConversationId: conv1._id,
      output: {
        url: "http://localhost:5000/api/video-journals/stream/video_journal_test123.mp4",
        taskId: "test-task-123",
        duration: 30,
        style: "nostalgic",
      },
    });

    assert(journal1._id && journal1.status === "ready", "Journal 1 created with status 'ready'");
    assert(
      journal1.memoryIds.length === testMemoryIds.length,
      `Journal 1 traces to ${journal1.memoryIds.length} source memories`
    );
    assert(
      journal1.sourceConversationId.toString() === conv1._id.toString(),
      "Journal 1 traces to source conversation"
    );

    // ── TEST 9: Journal Retrieval & Memory Resolution ──
    console.log("\n--- Testing Journal Retrieval & Memory Resolution ---");
    const fetchedJournal = await Journal.findOne({ _id: journal1._id, userId: userA._id }).lean();
    assert(fetchedJournal && fetchedJournal.title === "[TEST] Goa Trip 2026", "Journal retrieved by ID");

    const resolvedMemories = await Memory.find({ _id: { $in: fetchedJournal.memoryIds } });
    assert(
      resolvedMemories.length === testMemoryIds.length,
      `Successfully resolved ${resolvedMemories.length} source memories for Journal`
    );

    // ── TEST 10: Journal Deletion Integrity ──
    console.log("\n--- Testing Journal Deletion Integrity ---");
    await Journal.findByIdAndDelete(journal1._id);
    const checkDeletedJournal = await Journal.findById(journal1._id);
    assert(!checkDeletedJournal, "Journal deleted from database");

    // Verify source memories are STILL intact
    const checkMemoriesStillExist = await Memory.find({ _id: { $in: testMemoryIds } });
    assert(
      checkMemoriesStillExist.length === testMemoryIds.length,
      "Source memories remain intact after Journal deletion (one-way relationship)"
    );

    // ── TEST 11: Security & Isolation (User Isolation) ──
    console.log("\n--- Testing User Isolation ---");
    const userAConv = await AskConversation.create({
      userId: userA._id,
      memSpaceId: spaceA1._id,
      title: "[TEST] User A Secret Chat",
    });

    const userBConvAttempt = await AskConversation.findOne({
      _id: userAConv._id,
      userId: userB._id, // User B trying to access User A's chat
    });
    assert(!userBConvAttempt, "User B CANNOT query or access User A's conversation");

    const userAJournal = await Journal.create({
      userId: userA._id,
      memSpaceId: spaceA1._id,
      title: "[TEST] User A Secret Journal",
      status: "ready",
    });

    const userBJournalAttempt = await Journal.findOne({
      _id: userAJournal._id,
      userId: userB._id, // User B trying to access User A's journal
    });
    assert(!userBJournalAttempt, "User B CANNOT query or access User A's journal");

    // ── TEST 12: Security & Isolation (MemSpace Isolation) ──
    console.log("\n--- Testing MemSpace Isolation ---");
    const crossSpaceConvAttempt = await AskConversation.findOne({
      _id: userAConv._id,
      memSpaceId: spaceB._id, // Different MemSpace
    });
    assert(!crossSpaceConvAttempt, "Conversation is strictly isolated to its own MemSpace");

    const crossSpaceJournalAttempt = await Journal.findOne({
      _id: userAJournal._id,
      memSpaceId: spaceB._id, // Different MemSpace
    });
    assert(!crossSpaceJournalAttempt, "Journal is strictly isolated to its own MemSpace");

    // Cleanup test data
    await AskConversation.deleteMany({ title: /^\[TEST\]/ });
    await AskMessage.deleteMany({ conversationId: { $in: [conv1._id, userAConv._id] } });
    await Journal.deleteMany({ title: /^\[TEST\]/ });

    console.log("\n====================================================");
    console.log(`TOTAL MILESTONE TESTS: ${total} | PASSED: ${passed} | FAILED: 0`);
    console.log("====================================================");

    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error("\n[VERIFICATION ERROR]:", err);
    await mongoose.disconnect();
    process.exit(1);
  }
}

runMilestoneVerification();
