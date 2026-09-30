import { CandidateCategory, TargetMode } from "./targetContext.js";

/**
 * Normalizes an aesthetic score to 0.0 - 1.0.
 * LAION aesthetic scores typically range from 1 to 10.
 *
 * @param {number|Object} aesthetic
 * @returns {number|null}
 */
export function normalizeAestheticScore(aesthetic) {
  let raw = null;
  if (typeof aesthetic === "number") {
    raw = aesthetic;
  } else if (aesthetic && typeof aesthetic.score === "number") {
    raw = aesthetic.score;
  }
  if (raw === null || Number.isNaN(raw)) return null;

  if (raw > 1.0) {
    // 1 to 10 scale
    return Math.max(0, Math.min(1, Math.round(((raw - 1) / 9) * 1000) / 1000));
  }
  return Math.max(0, Math.min(1, Math.round(raw * 1000) / 1000));
}

/**
 * Computes face prominence from bounding box [x1, y1, x2, y2].
 * Returns area (0.0 to 1.0) if normalized, or null if invalid.
 */
export function computeFaceProminence(boundingBox) {
  if (!Array.isArray(boundingBox) || boundingBox.length < 4) return null;
  const [c1, c2, c3, c4] = boundingBox;
  if ([c1, c2, c3, c4].some((v) => typeof v !== "number" || Number.isNaN(v))) return null;

  const width = Math.abs(c3 - c1);
  const height = Math.abs(c4 - c2);

  // If normalized 0..1
  if (width <= 1.0 && height <= 1.0) {
    return Math.round(width * height * 1000) / 1000;
  }
  // If in pixel dimensions, cannot reliably normalize without image dimensions; return null rather than guess
  return null;
}

/**
 * Computes proximity between two faces in the same image [0.0 - 1.0] where 1.0 is touching/adjacent.
 */
export function computeFaceProximity(boxA, boxB) {
  if (!Array.isArray(boxA) || boxA.length < 4 || !Array.isArray(boxB) || boxB.length < 4) {
    return null;
  }
  const [a1, a2, a3, a4] = boxA;
  const [b1, b2, b3, b4] = boxB;

  // Verify coordinates are normalized (0..1)
  if ([a1, a2, a3, a4, b1, b2, b3, b4].some((v) => typeof v !== "number" || v < 0 || v > 1)) {
    return null;
  }

  const centerA = { x: (a1 + a3) / 2, y: (a2 + a4) / 2 };
  const centerB = { x: (b1 + b3) / 2, y: (b2 + b4) / 2 };

  const dist = Math.hypot(centerA.x - centerB.x, centerA.y - centerB.y);
  // Max possible distance in unit square is sqrt(2) ~ 1.414
  const proximity = Math.max(0, 1 - dist / 1.414);
  return Math.round(proximity * 1000) / 1000;
}

/**
 * Determines relationship category for a candidate.
 *
 * @param {Object} params
 * @param {boolean} params.bothInSameMedia
 * @param {boolean} params.bothInSameMemory
 * @param {boolean} params.onePresentWithJointContext
 * @param {boolean} params.onePresent
 * @returns {string} One of CandidateCategory enum values
 */
export function categorizeRelationshipCandidate({
  bothInSameMedia = false,
  bothInSameMemory = false,
  onePresentWithJointContext = false,
  onePresent = false,
} = {}) {
  if (bothInSameMedia) return CandidateCategory.DIRECT_SHARED;
  if (bothInSameMemory) return CandidateCategory.SHARED_EVENT;
  if (onePresentWithJointContext) return CandidateCategory.TARGET_CONTEXT;
  if (onePresent) return CandidateCategory.INDIVIDUAL_CONTEXT;
  return "UNRELATED";
}

/**
 * Evaluates semantic relevance between candidate text and query.
 */
export function computeSemanticRelevance(candidate, query) {
  if (!query?.trim()) return null;
  const terms = query
    .toLowerCase()
    .replace(/[^\w\s]/g, "")
    .split(/\s+/)
    .filter((w) => w.length > 2);

  if (!terms.length) return null;

  const content = [
    candidate.title,
    candidate.description,
    candidate.location,
    candidate.locationName,
    candidate.snippet,
    ...(candidate.tags || []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  let matches = 0;
  for (const t of terms) {
    if (content.includes(t)) matches++;
  }

  return Math.round((matches / terms.length) * 1000) / 1000;
}

/**
 * Scores a candidate memory or media item in PERSON MODE.
 *
 * @param {Object} candidate - Candidate memory / media object
 * @param {Object} options
 * @param {Object} options.target - The target person { personId, name, relation }
 * @param {string} [options.query] - User's search query
 * @param {Object} [options.graphEvidence] - Optional graph evidence if available
 * @returns {{ score: number, evidence: Object }}
 */
export function scorePersonCandidate(candidate, { target, query = "", graphEvidence = null } = {}) {
  const evidence = {};

  // 1. Target presence
  const isSelf = Boolean(target?.isSelf || target?.relation === "self");
  const isPresent = Boolean(
    candidate.targetPresent ||
    (candidate.matchedTargetIds && candidate.matchedTargetIds.includes(target.personId)) ||
    (candidate.peopleIds && candidate.peopleIds.includes(target.personId)) ||
    (candidate.peopleIds && target.key && candidate.peopleIds.includes(target.key)) ||
    (candidate.personNames && target.name && candidate.personNames.includes(target.name)) ||
    (isSelf && (
      candidate.matchedTargetIds?.includes("me") ||
      candidate.matchedTargetIds?.includes("self") ||
      candidate.peopleIds?.includes("me") ||
      candidate.peopleIds?.includes("self") ||
      candidate.personNames?.some((n) => /^(me|myself|self)$/i.test(n))
    ))
  );
  evidence.targetPresence = isPresent ? 1.0 : 0.0;

  // 2. Face prominence (only if real bounding box exists)
  if (candidate.boundingBox) {
    const prominence = computeFaceProminence(candidate.boundingBox);
    if (prominence !== null) evidence.faceProminence = prominence;
  }

  // 3. Event relevance (if memory matches targeted event/timeline)
  if (candidate.eventTitle || candidate.matchedEvent) {
    evidence.eventRelevance = 1.0;
  } else if (candidate.timeline && candidate.timeline.length > 0) {
    evidence.eventRelevance = 0.5;
  }

  // 4. Semantic relevance (from query)
  const semantic = computeSemanticRelevance(candidate, query);
  if (semantic !== null) {
    evidence.semanticRelevance = semantic;
  }

  // 5. Aesthetic quality (from ImageMetadata)
  const aesthetic = normalizeAestheticScore(candidate.aesthetic || candidate.aestheticScore);
  if (aesthetic !== null) {
    evidence.aestheticScore = aesthetic;
  }

  // 6. External Graph Evidence (if supplied by GraphRAG layer)
  if (graphEvidence && typeof graphEvidence.presenceScore === "number") {
    evidence.graphPresence = Math.round(graphEvidence.presenceScore * 1000) / 1000;
  }

  // Dynamic weight calculation based on available evidence keys
  const weights = {
    targetPresence: 0.50,
    faceProminence: 0.15,
    eventRelevance: 0.15,
    semanticRelevance: 0.15,
    aestheticScore: 0.05,
    graphPresence: 0.20,
  };

  let totalWeight = 0;
  let weightedSum = 0;

  for (const [key, val] of Object.entries(evidence)) {
    const w = weights[key] || 0.1;
    totalWeight += w;
    weightedSum += val * w;
  }

  const baseScore = totalWeight > 0 ? weightedSum / totalWeight : 0.5;
  // If target is absent, heavily dampen final score
  const finalScore = isPresent ? Math.round(baseScore * 1000) / 1000 : Math.round(baseScore * 0.15 * 1000) / 1000;

  return {
    memoryId: candidate.memoryId || candidate.id,
    mediaId: candidate.mediaId || candidate.imageId,
    score: finalScore,
    evidence,
  };
}

/**
 * Scores a candidate memory or media item in RELATIONSHIP MODE.
 * IMPORTANT: Does NOT define relationship relevance as score(A) + score(B).
 * Represents relationship evidence separately.
 *
 * @param {Object} candidate - Candidate item
 * @param {Object} options
 * @param {Array<Object>} options.targets - Target persons [A, B]
 * @param {string} [options.query] - User search query
 * @param {number} [options.datasetCoOccurrenceCount] - Total times A and B appear together across dataset
 * @param {number} [options.datasetTotalMemories] - Total memories in dataset
 * @param {Object} [options.graphEvidence] - Graph evidence from GraphRAG layer if available
 * @returns {{ score: number, category: string, evidence: Object }}
 */
export function scoreRelationshipCandidate(
  candidate,
  {
    targets = [],
    query = "",
    datasetCoOccurrenceCount = 0,
    datasetTotalMemories = 0,
    graphEvidence = null,
  } = {}
) {
  const [targetA, targetB] = targets;
  const idA = targetA?.personId || targetA?.key;
  const idB = targetB?.personId || targetB?.key;

  const matchedIds = new Set(candidate.matchedTargetIds || []);
  if (candidate.peopleIds) {
    for (const pid of candidate.peopleIds) matchedIds.add(pid);
  }

  const isSelfA = Boolean(targetA?.isSelf || targetA?.relation === "self");
  const isSelfB = Boolean(targetB?.isSelf || targetB?.relation === "self");

  const hasA = Boolean(
    matchedIds.has(idA) ||
    (targetA?.key && matchedIds.has(targetA.key)) ||
    (targetA?.name && candidate.personNames?.includes(targetA.name)) ||
    (isSelfA && (matchedIds.has("me") || matchedIds.has("self") || matchedIds.has("myself") || candidate.personNames?.some((n) => /^(me|myself|self)$/i.test(n))))
  );

  const hasB = Boolean(
    matchedIds.has(idB) ||
    (targetB?.key && matchedIds.has(targetB.key)) ||
    (targetB?.name && candidate.personNames?.includes(targetB.name)) ||
    (isSelfB && (matchedIds.has("me") || matchedIds.has("self") || matchedIds.has("myself") || candidate.personNames?.some((n) => /^(me|myself|self)$/i.test(n))))
  );

  // Co-presence in the exact same media item (e.g. photo/video)
  const bothInSameMedia = Boolean(
    candidate.bothInSameMedia ||
    (candidate.mediaTargetIds && candidate.mediaTargetIds.includes(idA) && candidate.mediaTargetIds.includes(idB)) ||
    (candidate.faces && Array.isArray(candidate.faces) && hasA && hasB)
  );

  // Shared event / memory (both in memory, though perhaps different photos)
  const bothInSameMemory = Boolean(
    bothInSameMedia ||
    (hasA && hasB) ||
    candidate.bothInSameMemory
  );

  // Joint context check (e.g. memory title or description mentions both)
  let onePresentWithJointContext = false;
  if ((hasA || hasB) && !bothInSameMemory) {
    const text = `${candidate.title || ""} ${candidate.description || ""}`.toLowerCase();
    const otherName = (hasA ? targetB?.name : targetA?.name)?.toLowerCase();
    const otherRel = (hasA ? targetB?.relation : targetA?.relation)?.toLowerCase();
    if ((otherName && text.includes(otherName)) || (otherRel && text.includes(otherRel))) {
      onePresentWithJointContext = true;
    }
  }

  const category = categorizeRelationshipCandidate({
    bothInSameMedia,
    bothInSameMemory,
    onePresentWithJointContext,
    onePresent: hasA || hasB,
  });

  // Build explainable evidence - omit unavailable fields!
  const evidence = {};

  if (targetA) evidence.targetAPresence = hasA ? 1.0 : 0.0;
  if (targetB) evidence.targetBPresence = hasB ? 1.0 : 0.0;

  evidence.coPresence = bothInSameMedia ? 1.0 : 0.0;
  evidence.sharedEvent = bothInSameMemory ? 1.0 : 0.0;

  // Face proximity in same image if bounding boxes exist
  if (bothInSameMedia && candidate.boxA && candidate.boxB) {
    const prox = computeFaceProximity(candidate.boxA, candidate.boxB);
    if (prox !== null) evidence.faceProximity = prox;
  }

  // Relationship strength from graph evidence or dataset co-occurrence
  if (graphEvidence && typeof graphEvidence.relationshipStrength === "number") {
    evidence.relationshipStrength = Math.round(graphEvidence.relationshipStrength * 1000) / 1000;
  } else if (datasetTotalMemories > 0 && datasetCoOccurrenceCount > 0) {
    const strength = Math.min(1.0, datasetCoOccurrenceCount / Math.max(1, datasetTotalMemories * 0.25));
    evidence.relationshipStrength = Math.round(strength * 1000) / 1000;
  } else if (typeof candidate.relationshipStrength === "number") {
    evidence.relationshipStrength = Math.round(candidate.relationshipStrength * 1000) / 1000;
  }

  // Semantic relevance from query
  const semantic = computeSemanticRelevance(candidate, query);
  if (semantic !== null) {
    evidence.semanticRelevance = semantic;
  }

  // Aesthetic quality
  const aesthetic = normalizeAestheticScore(candidate.aesthetic || candidate.aestheticScore);
  if (aesthetic !== null) {
    evidence.aestheticScore = aesthetic;
  }

  // Base scoring with weights
  const weights = {
    targetAPresence: 0.15,
    targetBPresence: 0.15,
    coPresence: 0.30,
    sharedEvent: 0.15,
    relationshipStrength: 0.10,
    faceProximity: 0.05,
    semanticRelevance: 0.05,
    aestheticScore: 0.05,
  };

  let totalWeight = 0;
  let weightedSum = 0;

  for (const [key, val] of Object.entries(evidence)) {
    if (weights[key]) {
      totalWeight += weights[key];
      weightedSum += val * weights[key];
    }
  }

  let rawScore = totalWeight > 0 ? weightedSum / totalWeight : 0.0;

  // Category tier scaling ensures clear separation between DIRECT_SHARED, SHARED_EVENT, TARGET_CONTEXT, INDIVIDUAL_CONTEXT, and UNRELATED
  let categoryFloor = 0.0;
  if (category === CandidateCategory.DIRECT_SHARED) {
    categoryFloor = 0.70;
  } else if (category === CandidateCategory.SHARED_EVENT) {
    categoryFloor = 0.50;
  } else if (category === CandidateCategory.TARGET_CONTEXT) {
    categoryFloor = 0.30;
  } else if (category === CandidateCategory.INDIVIDUAL_CONTEXT) {
    categoryFloor = 0.15;
  } else {
    // Unrelated candidate: no targets present
    categoryFloor = 0.0;
    rawScore = rawScore * 0.1;
  }

  const finalScore = Math.round(Math.min(1.0, categoryFloor + rawScore * (1 - categoryFloor)) * 1000) / 1000;

  return {
    memoryId: candidate.memoryId || candidate.id,
    mediaId: candidate.mediaId || candidate.imageId,
    score: finalScore,
    category,
    evidence,
  };
}

/**
 * Main entry point: scores candidate memories/media based on TargetContext.
 *
 * @param {Array<Object>} candidates
 * @param {Object} options
 * @param {Object} options.targetContext
 * @param {string} [options.query]
 * @param {Object} [options.graphData] - Data from GraphProvider
 * @returns {Array<Object>} Scored candidates sorted by score descending
 */
export function scoreCandidates(candidates = [], { targetContext, query = "", graphData = null } = {}) {
  if (!candidates.length) return [];
  const mode = targetContext?.mode || TargetMode.PERSON;
  const targets = targetContext?.targets || [];

  const scored = candidates.map((candidate) => {
    let result;
    if (mode === TargetMode.RELATIONSHIP && targets.length >= 2) {
      result = scoreRelationshipCandidate(candidate, {
        targets,
        query,
        graphEvidence: graphData?.evidence?.find((e) => e.memoryId === (candidate.memoryId || candidate.id)),
      });
    } else {
      result = scorePersonCandidate(candidate, {
        target: targets[0] || {},
        query,
        graphEvidence: graphData?.evidence?.find((e) => e.memoryId === (candidate.memoryId || candidate.id)),
      });
    }

    return {
      ...candidate,
      ...result,
    };
  });

  return scored.sort((a, b) => (b.score || 0) - (a.score || 0));
}

export default {
  CandidateCategory,
  scoreCandidates,
  scorePersonCandidate,
  scoreRelationshipCandidate,
  categorizeRelationshipCandidate,
  computeFaceProminence,
  computeFaceProximity,
  computeSemanticRelevance,
  normalizeAestheticScore,
};
