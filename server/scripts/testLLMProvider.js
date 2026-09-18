/**
 * Automated Verification Tests for LLM Provider Configuration & MemSpace Scope Preservation
 *
 * Requirements:
 * 1. LLM_PROVIDER=local selects Ollama
 * 2. LLM_PROVIDER=openai selects OpenAI
 * 3. missing OPENAI_API_KEY only fails when OpenAI is explicitly selected
 * 4. local provider does not require OPENAI_API_KEY
 * 5. invalid provider configuration fails clearly
 * 6. MemSpace scope is preserved through unified retrieval
 */

import assert from "node:assert";
import { selectedProvider, requireConfig, getLLMStatus } from "../services/llmProvider.js";
import { UnifiedRetrievalOrchestrator } from "../services/unifiedRetrieval.js";

console.log("=== Running LLM Provider & MemSpace Scope Automated Tests ===");

// Preserve original env
const origEnv = { ...process.env };

function resetEnv() {
  process.env = { ...origEnv };
}

try {
  // ── TEST 1: LLM_PROVIDER=local selects Ollama ──
  console.log("\n[Test 1] Testing LLM_PROVIDER=local selects Ollama...");
  process.env.LLM_PROVIDER = "local";
  process.env.LOCAL_LLM_MODEL = "gpt-oss:20b";
  process.env.LOCAL_LLM_BASE_URL = "http://localhost:11434";
  delete process.env.OPENAI_API_KEY;

  assert.strictEqual(selectedProvider(), "local");
  const localConfig = requireConfig("local");
  assert.strictEqual(localConfig.provider, "local");
  assert.strictEqual(localConfig.model, "gpt-oss:20b");
  assert.strictEqual(localConfig.baseUrl, "http://localhost:11434");

  const status = getLLMStatus();
  assert.strictEqual(status.provider, "local");
  assert.strictEqual(status.model, "gpt-oss:20b");
  console.log("✔ Test 1 passed: LLM_PROVIDER=local selects Ollama with configured model.");

  // ── TEST 2: LLM_PROVIDER=openai selects OpenAI ──
  console.log("\n[Test 2] Testing LLM_PROVIDER=openai selects OpenAI...");
  process.env.LLM_PROVIDER = "openai";
  process.env.OPENAI_API_KEY = "sk-mock-key-12345";
  process.env.OPENAI_CHAT_MODEL = "gpt-4o";

  assert.strictEqual(selectedProvider(), "openai");
  const openAiConfig = requireConfig("openai");
  assert.strictEqual(openAiConfig.provider, "openai");
  assert.strictEqual(openAiConfig.model, "gpt-4o");

  const openAiStatus = getLLMStatus();
  assert.strictEqual(openAiStatus.provider, "openai");
  assert.strictEqual(openAiStatus.model, "gpt-4o");
  console.log("✔ Test 2 passed: LLM_PROVIDER=openai selects OpenAI when configured.");

  // ── TEST 3: missing OPENAI_API_KEY only fails when OpenAI is explicitly selected ──
  console.log("\n[Test 3] Testing missing OPENAI_API_KEY fails only for OpenAI...");
  process.env.LLM_PROVIDER = "openai";
  delete process.env.OPENAI_API_KEY;

  assert.throws(
    () => requireConfig("openai"),
    /OPENAI_API_KEY is not configured/,
    "Must throw when OPENAI_API_KEY is missing and OpenAI selected"
  );
  assert.throws(
    () => getLLMStatus(),
    /OPENAI_API_KEY is not configured/,
    "getLLMStatus must throw when OpenAI is selected without API key"
  );
  console.log("✔ Test 3 passed: Missing OPENAI_API_KEY fails when OpenAI is explicitly selected.");

  // ── TEST 4: local provider does not require OPENAI_API_KEY ──
  console.log("\n[Test 4] Testing local provider does not require OPENAI_API_KEY...");
  process.env.LLM_PROVIDER = "local";
  delete process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_CHAT_MODEL;

  let noKeyError = null;
  try {
    const config = requireConfig("local");
    assert.strictEqual(config.provider, "local");
    assert.strictEqual(config.model, "gpt-oss:20b");
  } catch (err) {
    noKeyError = err;
  }
  assert.strictEqual(noKeyError, null, "Local provider must NOT throw when OPENAI_API_KEY is missing");
  console.log("✔ Test 4 passed: Local provider functions cleanly without OPENAI_API_KEY.");

  // ── TEST 5: Default fallback is local and invalid provider configuration fails clearly ──
  console.log("\n[Test 5] Testing default fallback and invalid provider error...");
  delete process.env.LLM_PROVIDER;
  assert.strictEqual(selectedProvider(), "local", "Unset LLM_PROVIDER must default to local");

  process.env.LLM_PROVIDER = "anthropic";
  assert.throws(
    () => selectedProvider(),
    /Unsupported LLM_PROVIDER\. Use openai or local\./,
    "Must clearly reject unsupported LLM_PROVIDER values"
  );

  process.env.LLM_PROVIDER = "invalid_llm";
  assert.throws(
    () => selectedProvider(),
    /Unsupported LLM_PROVIDER\. Use openai or local\./,
    "Must clearly reject invalid provider values"
  );
  console.log("✔ Test 5 passed: Default is local and invalid provider configurations fail clearly.");

  // ── TEST 6: MemSpace scope preservation through unified retrieval ──
  console.log("\n[Test 6] Testing MemSpace scope preservation through unified retrieval...");
  resetEnv();

  // Mock provider capturing exact parameters passed
  const receivedScopes = [];
  const mockProvider = {
    name: "ScopeTrackingProvider",
    canHandle: () => true,
    async retrieve(params) {
      receivedScopes.push({
        userId: params.userId,
        memSpaceId: params.memSpaceId,
        query: params.query,
      });
      return [
        {
          sourceType: "memory",
          id: `mem_scoped_${params.memSpaceId}`,
          userId: params.userId,
          memSpaceId: params.memSpaceId,
          memoryId: `mem_${params.memSpaceId}`,
          memoryTitle: `Scoped Memory in ${params.memSpaceId}`,
          snippet: `Content strictly belonging to ${params.memSpaceId}`,
          score: 0.9,
          matchType: "structured_filter",
        },
      ];
    },
  };

  const orchestrator = new UnifiedRetrievalOrchestrator([mockProvider]);

  const targetSpaceId = "6a87e5800ea6bf0b7abb290a"; // Manhwa
  const retrieval = await orchestrator.retrieve({
    userId: "6a7aace3a0f3d1d9545c860c",
    memSpaceId: targetSpaceId,
    query: "tell me about my memories",
    limit: 5,
  });

  assert.strictEqual(receivedScopes.length, 1);
  assert.strictEqual(receivedScopes[0].memSpaceId, targetSpaceId, "Exact MemSpace ID must reach provider");
  assert.strictEqual(receivedScopes[0].userId, "6a7aace3a0f3d1d9545c860c");
  assert.strictEqual(retrieval.hasContext, true);
  assert.strictEqual(retrieval.results[0].memSpaceId, targetSpaceId, "Results must retain exact MemSpace ID");

  // Verify non-matching space does not leak
  const otherSpaceId = "different_space_999";
  await orchestrator.retrieve({
    userId: "6a7aace3a0f3d1d9545c860c",
    memSpaceId: otherSpaceId,
    query: "test query",
  });
  assert.strictEqual(receivedScopes[1].memSpaceId, otherSpaceId);
  assert.notStrictEqual(receivedScopes[1].memSpaceId, targetSpaceId);

  console.log("✔ Test 6 passed: MemSpace scope strictly preserved through orchestrator and providers.");

  console.log("\n=======================================================");
  console.log("ALL LLM PROVIDER & SCOPE TESTS PASSED SUCCESSFULLY!");
  console.log("=======================================================");
} finally {
  resetEnv();
}
