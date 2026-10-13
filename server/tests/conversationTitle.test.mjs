import assert from "node:assert/strict";
import { generateConversationTitle } from "../services/conversationContext.js";
import { TargetMode } from "../services/targetContext.js";

async function runTests() {
  console.log("====================================================");
  console.log("DATA-DRIVEN CONVERSATION TITLE TEST SUITE");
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

  // 1. Person target title
  run("1. Person target title from resolved targetContext", () => {
    const title = generateConversationTitle(
      "Show me photos of my sister",
      { mode: TargetMode.PERSON, targets: [{ relation: "sister", name: "Tulasi", isSelf: false }] }
    );
    assert.equal(title, "Photos of Sister");
  });

  // 2. Relationship mode title
  run("2. Relationship mode title using targetContext.mode", () => {
    const title = generateConversationTitle(
      "Photos with my sister",
      { mode: TargetMode.RELATIONSHIP, targets: [{ isSelf: true, name: "Me" }, { relation: "sister", name: "Tulasi", isSelf: false }] }
    );
    assert.equal(title, "Memories with Sister");

    const journalTitle = generateConversationTitle(
      "Create a journal of memories with my sister",
      { mode: TargetMode.RELATIONSHIP, targets: [{ isSelf: true, name: "Me" }, { relation: "sister", name: "Tulasi", isSelf: false }] }
    );
    assert.equal(journalTitle, "Memories with Sister");
  });

  // 3. Arbitrary relationship not in any hardcoded list
  run("3. Arbitrary relationship not in a hardcoded list", () => {
    const mentorTitle = generateConversationTitle(
      "Photos of my mentor",
      { mode: TargetMode.PERSON, targets: [{ relation: "mentor", name: "Dr. Smith", isSelf: false }] }
    );
    assert.equal(mentorTitle, "Photos of Mentor");

    const roommateTitle = generateConversationTitle(
      "Memories with my roommate",
      { mode: TargetMode.RELATIONSHIP, targets: [{ isSelf: true, name: "Me" }, { relation: "roommate", name: "Alex", isSelf: false }] }
    );
    assert.equal(roommateTitle, "Memories with Roommate");

    const colleagueTitle = generateConversationTitle(
      "Photos with my colleague",
      { mode: TargetMode.RELATIONSHIP, targets: [{ isSelf: true, name: "Me" }, { relation: "colleague", name: "Jordan", isSelf: false }] }
    );
    assert.equal(colleagueTitle, "Memories with Colleague");

    const multiTargetTitle = generateConversationTitle(
      "Memories with Sarah and John",
      { mode: TargetMode.RELATIONSHIP, targets: [{ name: "Sarah", isSelf: false }, { name: "John", isSelf: false }] }
    );
    assert.equal(multiTargetTitle, "Memories with Sarah and John");
  });

  // 4. Arbitrary place not in a hardcoded list (when structured metadata exists)
  run("4. Arbitrary place not in a hardcoded list from structured sources", () => {
    const kyotoTitle = generateConversationTitle(
      "Show me memories from Kyoto",
      null,
      [{ location: "Kyoto, Japan", type: "memory" }]
    );
    assert.equal(kyotoTitle, "Kyoto Memories");

    const reykjavikTitle = generateConversationTitle(
      "Our Reykjavik trip",
      null,
      [{ location: "Reykjavik", type: "memory" }]
    );
    assert.equal(reykjavikTitle, "Reykjavik Trip");

    const zurichTitle = generateConversationTitle(
      "Photos in Zurich",
      null,
      [{ location: "Zurich", type: "memory" }]
    );
    assert.equal(zurichTitle, "Photos in Zurich");
  });

  // 5. Arbitrary person + arbitrary place from structured metadata
  run("5. Person target + arbitrary place from structured metadata", () => {
    const personPlace = generateConversationTitle(
      "Show me photos of my mentor in Kyoto",
      { mode: TargetMode.PERSON, targets: [{ relation: "mentor", name: "Dr. Smith", isSelf: false }] },
      [{ location: "Kyoto, Japan" }]
    );
    assert.equal(personPlace, "Photos of Mentor in Kyoto");

    const sisterHyderabad = generateConversationTitle(
      "Show me photos of my sister in Hyderabad",
      { mode: TargetMode.PERSON, targets: [{ relation: "sister", name: "Tulasi", isSelf: false }] },
      [{ location: "Hyderabad" }]
    );
    assert.equal(sisterHyderabad, "Photos of Sister in Hyderabad");
  });

  // 6. Place from activePlaces in conversationContext
  run("6. Place from activePlaces in conversationContext", () => {
    const tripTitle = generateConversationTitle(
      "What happened on our trip?",
      null,
      [],
      { activePlaces: ["Santorini"] }
    );
    assert.equal(tripTitle, "Santorini Trip");

    const memoriesTitle = generateConversationTitle(
      "Show memories from Santorini",
      null,
      [],
      { activePlaces: ["Santorini"] }
    );
    assert.equal(memoriesTitle, "Santorini Memories");
  });

  // 7. Document title from source metadata
  run("7. Document title from source metadata", () => {
    const docTitle = generateConversationTitle(
      "What does my CN document say about flow control?",
      null,
      [{ type: "document", documentName: "CN UNIT-2 NOTES.pdf" }]
    );
    assert.equal(docTitle, "Flow Control in CN UNIT-2 NOTES");

    const generalDoc = generateConversationTitle(
      "Summarize this document",
      null,
      [{ type: "document", documentName: "Operating Systems Lecture 3.pdf" }]
    );
    assert.equal(generalDoc, "Operating Systems Lecture 3");

    const specDoc = generateConversationTitle(
      "What does my document say about leader election?",
      null,
      [{ type: "document", documentName: "Raft Consensus Protocol.pdf" }]
    );
    assert.equal(specDoc, "Leader Election in Raft Consensus Protocol");
  });

  // 8. Event title from structured event sources
  run("8. Event title from structured event sources", () => {
    const eventMemories = generateConversationTitle(
      "What happened during the party?",
      null,
      [{ category: "event", title: "21st Birthday Party", type: "memory" }]
    );
    assert.equal(eventMemories, "21st Birthday Party");

    const eventPhotos = generateConversationTitle(
      "Photos of annual day",
      null,
      [{ category: "event", eventTitle: "Annual Day 2024" }]
    );
    assert.equal(eventPhotos, "Photos of Annual Day 2024");
  });

  // 9. Generic deterministic fallback
  run("9. Generic fallback when structured context is unavailable", () => {
    const bdayFallback = generateConversationTitle("What happened during my birthday?");
    assert.equal(bdayFallback, "During My Birthday");

    const recipeFallback = generateConversationTitle("Can you please find my favorite recipes?");
    assert.equal(recipeFallback, "My Favorite Recipes");

    const summerFallback = generateConversationTitle("What did I do last summer?");
    assert.equal(summerFallback, "I Do Last Summer");

    const longQuery = generateConversationTitle(
      "A very long query with multiple descriptive words that exceeds the maximum conversation title character limit of MemoryWeaver"
    );
    assert.ok(longQuery.length <= 45, `Long title should be capped <= 45 chars, got ${longQuery.length}`);
    assert.ok(longQuery.endsWith("..."), "Long title should end with ellipsis");
  });

  // 10. Empty and whitespace queries
  run("10. Empty and whitespace queries", () => {
    assert.equal(generateConversationTitle(""), "New Conversation");
    assert.equal(generateConversationTitle("   "), "New Conversation");
    assert.equal(generateConversationTitle(null), "New Conversation");
    assert.equal(generateConversationTitle(undefined), "New Conversation");
  });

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
