/**
 * Target Context Helper for AskMemoryWeaverUI
 * Provides formatting, candidate mapping, and payload helpers for target-aware retrieval.
 */

/**
 * Formats user-facing feedback banner for Person and Relationship queries.
 *
 * @param {Object|null} targetContextResult - The structured targetContextResult from /api/ask
 * @param {string} [currentUserName=""] - Authenticated user's name
 * @returns {string|null} User-friendly message or null if no targets
 */
export function formatTargetFeedback(targetContextResult, currentUserName = "") {
  if (!targetContextResult || !Array.isArray(targetContextResult.targets) || targetContextResult.targets.length === 0) {
    return null;
  }

  const { mode, targets } = targetContextResult;
  const names = targets
    .map((t) => (typeof t === "string" ? t : (t.name || t.personId || "")).trim())
    .filter(Boolean);

  if (!names.length) return null;

  if (mode === "relationship") {
    const userLower = (currentUserName || "").trim().toLowerCase();
    const isSelf = (n) => {
      const lower = n.toLowerCase();
      return lower === "me" || lower === "self" || (userLower && lower === userLower);
    };

    const hasSelf = names.some(isSelf);
    const others = names.filter((n) => !isSelf(n));

    if (hasSelf && others.length > 0) {
      return `Showing memories of you and ${others.join(", ")}`;
    }
    if (names.length >= 2) {
      return `Showing memories of ${names.join(" and ")}`;
    }
    return "Showing relationship memories";
  }

  // Person mode
  return `Showing memories with ${names.join(", ")}`;
}

/**
 * Annotates memory sources with category labels from targetContextResult candidates.
 *
 * @param {Array<Object>} memorySources - Array of memory source items
 * @param {Object|null} targetContextResult - The structured targetContextResult
 * @returns {Array<Object>} Annotated memory sources
 */
export function annotateMemorySourcesWithCategories(memorySources = [], targetContextResult = null) {
  if (!Array.isArray(memorySources) || !targetContextResult?.candidates?.length) {
    return memorySources;
  }

  const candidateMap = new Map();
  for (const cand of targetContextResult.candidates) {
    if (cand.memoryId) {
      candidateMap.set(cand.memoryId, cand);
    }
  }

  return memorySources.map((mem) => {
    const match = candidateMap.get(mem.memoryId);
    if (match?.category) {
      return {
        ...mem,
        category: match.category,
      };
    }
    return mem;
  });
}

/**
 * Builds the payload for /api/ask ensuring no empty or fake targetContext is sent.
 *
 * @param {Object} options
 * @param {string} options.question
 * @param {string} options.memSpaceId
 * @param {number} [options.limit=8]
 * @param {string|null} [options.documentId=null]
 * @param {Object|null} [options.targetContext=null]
 * @returns {Object} Clean payload
 */
export function buildAskPayload({ question, memSpaceId, limit = 8, documentId = null, targetContext = null }) {
  const payload = {
    question: (question || "").trim(),
    memSpaceId,
    limit,
  };

  if (documentId) {
    payload.documentId = documentId;
  }

  if (targetContext && typeof targetContext === "object" && Array.isArray(targetContext.targets) && targetContext.targets.length > 0) {
    payload.targetContext = targetContext;
  }

  return payload;
}

export function getTargetBadges(targetContextResult, currentUserName = "") {
  if (!targetContextResult || !Array.isArray(targetContextResult.targets) || targetContextResult.targets.length === 0) {
    return null;
  }

  const { mode, targets } = targetContextResult;
  const userLower = (currentUserName || "").trim().toLowerCase();
  const isSelf = (t) => {
    if (typeof t === "object" && t.isSelf) return true;
    const n = (typeof t === "string" ? t : (t.name || t.relation || "")).toLowerCase();
    return n === "me" || n === "self" || (userLower && n === userLower);
  };

  const formattedTargets = targets.map((t) => {
    const rawName = typeof t === "string" ? t : (t.name || t.relation || "Person");
    const self = isSelf(t);
    return {
      label: self ? "You" : (t.relation && t.relation !== rawName.toLowerCase() ? `${rawName} (${t.relation})` : rawName),
      isSelf: self,
      relation: typeof t === "object" ? t.relation : "",
      avatar: typeof t === "object" ? t.avatar : "",
    };
  });

  return {
    mode: mode || "person",
    modeLabel: mode === "relationship" ? "Together" : null,
    targets: formattedTargets,
    feedback: formatTargetFeedback(targetContextResult, currentUserName),
  };
}

export default {
  formatTargetFeedback,
  annotateMemorySourcesWithCategories,
  buildAskPayload,
  getTargetBadges,
};
