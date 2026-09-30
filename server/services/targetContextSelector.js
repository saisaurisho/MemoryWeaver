import { CandidateCategory } from "./targetContext.js";

/**
 * Target Context Selector
 * Selects an optimal, diverse, high-relevance subset of candidate memories/media.
 * Prevents redundant clustering (e.g. 10 identical photos from one moment),
 * promoting event diversity, temporal spread, and media quality.
 */

/**
 * Extracts a normalized date string (YYYY-MM or YYYY-MM-DD) for temporal bucketing.
 */
function extractDateBucket(item) {
  const dateStr = item.date || item.capturedAt || item.timestamp || item.createdAt;
  if (!dateStr) return "unknown";

  try {
    const d = new Date(dateStr);
    if (!Number.isNaN(d.getTime())) {
      // YYYY-MM
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    }
  } catch {
    // fallback
  }

  // If already string like "2024-06-15" or "Summer 2024"
  const match = String(dateStr).match(/\d{4}/);
  return match ? match[0] : "unknown";
}

/**
 * Selects final candidate context set from a candidate pool.
 *
 * @param {Array<Object>} candidates - Scored candidate items
 * @param {Object} [options={}]
 * @param {number} [options.limit=15] - Maximum candidates to select
 * @param {number} [options.maxPerEvent=2] - Maximum items allowed from a single memory/event
 * @param {boolean} [options.suppressDuplicates=true] - Suppress exact media duplicates
 * @returns {Array<Object>} Selected diverse candidate list
 */
export function selectTargetContext(candidates = [], options = {}) {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return [];
  }

  const {
    limit = 15,
    maxPerEvent = 2,
    suppressDuplicates = true,
  } = options;

  if (candidates.length <= limit && maxPerEvent >= candidates.length) {
    return [...candidates].sort((a, b) => (b.score || 0) - (a.score || 0));
  }

  // 1. Deduplicate by unique mediaId or memoryId+mediaId
  const pool = [];
  const seenMedia = new Set();

  for (const cand of candidates) {
    const mediaKey = cand.mediaId ? `media:${cand.mediaId}` : `mem:${cand.memoryId || cand.id}`;
    if (suppressDuplicates && seenMedia.has(mediaKey)) {
      continue;
    }
    seenMedia.add(mediaKey);
    pool.push(cand);
  }

  // 2. Sort pool by category priority (if relationship mode), then score, then aesthetic
  const categoryOrder = {
    [CandidateCategory.DIRECT_SHARED]: 4,
    [CandidateCategory.SHARED_EVENT]: 3,
    [CandidateCategory.TARGET_CONTEXT]: 2,
    [CandidateCategory.INDIVIDUAL_CONTEXT]: 1,
  };

  pool.sort((a, b) => {
    const catA = categoryOrder[a.category] || 0;
    const catB = categoryOrder[b.category] || 0;
    if (catA !== catB) return catB - catA;

    const scoreDiff = (b.score || 0) - (a.score || 0);
    if (Math.abs(scoreDiff) > 0.001) return scoreDiff;

    // Secondary tie break: aesthetic quality
    const aesA = a.evidence?.aestheticScore ?? a.aestheticScore ?? 0;
    const aesB = b.evidence?.aestheticScore ?? b.aestheticScore ?? 0;
    return aesB - aesA;
  });

  // 3. Selection with event diversity & temporal diversity constraints
  const selected = [];
  const eventCounts = new Map();
  const dateBucketCounts = new Map();
  const deferred = [];

  for (const item of pool) {
    if (selected.length >= limit) break;

    const eventId = item.memoryId || item.id || "unspecified";
    const currentEventCount = eventCounts.get(eventId) || 0;

    const dateBucket = extractDateBucket(item);
    const currentDateBucketCount = dateBucketCounts.get(dateBucket) || 0;

    // Cap at maxPerEvent for the primary pass
    if (currentEventCount >= maxPerEvent) {
      deferred.push(item);
      continue;
    }

    // Soft cap on identical date buckets if we have plenty of distinct candidates
    if (dateBucket !== "unknown" && currentDateBucketCount >= Math.ceil(limit / 2) && pool.length > limit * 2) {
      deferred.push(item);
      continue;
    }

    selected.push(item);
    eventCounts.set(eventId, currentEventCount + 1);
    dateBucketCounts.set(dateBucket, currentDateBucketCount + 1);
  }

  // 4. If we haven't reached limit, backfill from deferred items in score order
  if (selected.length < limit && deferred.length > 0) {
    for (const item of deferred) {
      if (selected.length >= limit) break;
      selected.push(item);
    }
  }

  return selected;
}

export default {
  selectTargetContext,
};
