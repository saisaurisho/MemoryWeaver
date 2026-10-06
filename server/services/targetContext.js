/**
 * Target Context Contract
 * Shared structured representation for person-oriented and relationship-oriented retrieval.
 * Defines the contract between Raw User Intent -> Structured Target Context -> Retrieval Engine -> GraphRAG Adapter.
 */

export const TargetMode = Object.freeze({
  PERSON: "person",
  RELATIONSHIP: "relationship",
});

export const CandidateCategory = Object.freeze({
  DIRECT_SHARED: "DIRECT_SHARED",       // Both targets appear in the same media item
  SHARED_EVENT: "SHARED_EVENT",         // Targets associated with same event/memory, but not necessarily same media
  TARGET_CONTEXT: "TARGET_CONTEXT",     // One target appears and memory is strongly related to joint experience
  INDIVIDUAL_CONTEXT: "INDIVIDUAL_CONTEXT", // One target appears in relevant context
});

/**
 * Creates a validated target context object.
 *
 * @param {Object} options
 * @param {'person'|'relationship'|null} options.mode
 * @param {Array<{personId: string, name: string, relation?: string, avatar?: string, key?: string, isSelf?: boolean}>} options.targets
 * @param {number} [options.personalizationStrength=0.8]
 * @param {Object} [options.metadata={}]
 * @returns {Object} Target context object
 */
export function createTargetContext({
  mode = null,
  targets = [],
  personalizationStrength = 0.8,
  metadata = {},
} = {}) {
  const normalizedTargets = (Array.isArray(targets) ? targets : []).map((t) => ({
    personId: String(t.personId || t.id || t._id || "").trim(),
    name: String(t.name || "").trim(),
    relation: String(t.relation || "").trim().toLowerCase(),
    avatar: t.avatar || "",
    key: t.key || "",
    isSelf: Boolean(t.isSelf || t.relation === "self"),
  }));

  const determinedMode = mode || (normalizedTargets.length > 1 ? TargetMode.RELATIONSHIP : normalizedTargets.length === 1 ? TargetMode.PERSON : null);

  const clampedStrength = Math.max(0, Math.min(1, typeof personalizationStrength === "number" ? personalizationStrength : 0.8));

  return {
    mode: determinedMode,
    targets: normalizedTargets,
    personalizationStrength: clampedStrength,
    metadata,
  };
}

/**
 * Validates a target context structure.
 * @param {Object} context
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateTargetContext(context) {
  const errors = [];
  if (!context || typeof context !== "object") {
    return { valid: false, errors: ["Target context must be an object"] };
  }

  if (context.mode && !Object.values(TargetMode).includes(context.mode)) {
    errors.push(`Invalid mode: "${context.mode}". Allowed modes: ${Object.values(TargetMode).join(", ")}`);
  }

  if (!Array.isArray(context.targets)) {
    errors.push("targets must be an array");
  } else {
    for (let i = 0; i < context.targets.length; i++) {
      const target = context.targets[i];
      if (!target || (!target.personId && !target.name)) {
        errors.push(`Target at index ${i} must have at least personId or name`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Formats candidates into the stable downstream retrieval output contract.
 *
 * @param {Object} params
 * @param {'person'|'relationship'} params.mode
 * @param {Array<string|Object>} params.targets
 * @param {Array<Object>} params.candidates
 * @returns {Object} Structured retrieval output
 */
export function formatRetrievalOutput({ mode, targets = [], candidates = [] }) {
  const targetLabels = targets.map((t) => (typeof t === "string" ? t : t.name || t.personId || "unknown"));

  return {
    mode: mode || (targetLabels.length > 1 ? TargetMode.RELATIONSHIP : TargetMode.PERSON),
    targets: targetLabels,
    candidates: candidates.map((cand) => {
      const evidence = {};
      if (cand.evidence && typeof cand.evidence === "object") {
        for (const [k, v] of Object.entries(cand.evidence)) {
          if (v !== undefined && v !== null) {
            evidence[k] = v;
          }
        }
      }

      return {
        memoryId: String(cand.memoryId || cand.id || ""),
        mediaId: cand.mediaId ? String(cand.mediaId) : undefined,
        score: typeof cand.score === "number" ? Math.round(cand.score * 1000) / 1000 : 0,
        category: cand.category || (mode === TargetMode.RELATIONSHIP ? CandidateCategory.SHARED_EVENT : undefined),
        evidence,
      };
    }),
  };
}

export default {
  TargetMode,
  CandidateCategory,
  createTargetContext,
  validateTargetContext,
  formatRetrievalOutput,
};
