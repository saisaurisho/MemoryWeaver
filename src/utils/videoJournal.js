const MEMORY_ID = /^[a-f\d]{24}$/i;

export function memoryIdsFromSources(sources = []) {
  return [...new Set((Array.isArray(sources) ? sources : [])
    .filter((source) => source?.type === "memory" || source?.type === "image")
    .map((source) => String(source.memoryId || ""))
    .filter((id) => MEMORY_ID.test(id)))];
}

export function journalMemoryIds(journal = {}) {
  return [...new Set((Array.isArray(journal.memoryIds) ? journal.memoryIds : [])
    .map((id) => String(id?._id || id?.id || id || ""))
    .filter((id) => MEMORY_ID.test(id)))];
}

export function isVerifiedVideoMetadata(status = {}) {
  return Number.isFinite(Number(status.video_duration)) && Number(status.video_duration) > 0 && status.video_stream === true;
}
