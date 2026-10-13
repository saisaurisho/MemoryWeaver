import assert from "node:assert/strict";
import { markMemoryDispatchFailed } from "../utils/memoryProcessing.js";

const memory = {
  status: "Processing",
  processingError: undefined,
  pipelineProgress: { stage: "processing", stageProgress: 10, overallProgress: 20 },
};

const result = markMemoryDispatchFailed(memory, new Error("Celery dispatch service unavailable: connection refused"));

assert.equal(result, memory);
assert.equal(memory.status, "Failed");
assert.match(memory.processingError, /connection refused/);
assert.equal(memory.pipelineProgress.stage, "failed");
assert.equal(memory.pipelineProgress.failedStage, "dispatch");
assert.equal(memory.pipelineProgress.overallProgress, 0);
assert.equal(memory.pipelineProgress.stageProgress, 0);
assert.ok(memory.pipelineProgress.updatedAt instanceof Date);

console.log("Memory dispatch failure state: PASS");
