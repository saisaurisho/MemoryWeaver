export function markMemoryDispatchFailed(memory, error) {
  const detail = String(error?.message || error || "Unknown dispatch error").slice(0, 500);
  memory.status = "Failed";
  memory.processingError = `AI pipeline dispatch failed: ${detail}`;
  memory.pipelineProgress = {
    stage: "failed",
    stageProgress: 0,
    overallProgress: 0,
    failedStage: "dispatch",
    message: `Could not queue AI processing: ${detail.slice(0, 200)}`,
    updatedAt: new Date(),
  };
  return memory;
}
