import { resolveTargetContext } from "./targetResolver.js";
import { createTargetContext, TargetMode } from "./targetContext.js";

/**
 * Generate a concise, deterministic title from user query and resolved context.
 *
 * @param {string} query
 * @param {Object} [targetContext]
 * @param {Array} [sources]
 * @returns {string} Concise title (max 50 chars)
 */
export function generateConversationTitle(query = "", targetContext = null, sources = []) {
  const clean = (query || "").trim();
  if (!clean) return "New Conversation";

  const lower = clean.toLowerCase();

  // Pattern 1: Document flow control / CN notes
  if (lower.includes("flow control")) {
    if (lower.includes("cn") || sources?.some((s) => (s.title || s.documentName || "").toUpperCase().includes("CN"))) {
      return "Flow control in CN notes";
    }
    return "Flow control in notes";
  }

  // Pattern 2: Birthday / celebration
  if (lower.includes("birthday")) {
    return "Birthday memories";
  }

  // Pattern 3: Target person + place (e.g. "Sister in Hyderabad", "Sister and Me in Goa")
  const targets = targetContext?.targets || [];
  const primaryTarget = targets.find((t) => !t.isSelf) || targets[0];
  const relationName = primaryTarget?.relation && primaryTarget.relation !== "self"
    ? primaryTarget.relation.charAt(0).toUpperCase() + primaryTarget.relation.slice(1)
    : primaryTarget?.name || "";

  // Check for common places or locations in query
  const placeMatch = clean.match(/\b(?:in|from|at|to)\s+([A-Z][a-zA-Z]+|\b[hH]yderabad\b|\b[gG]oa\b|\b[mM]umbai\b|\b[dD]elhi\b|\b[bB]angalore\b|\b[cC]ollege\b|\b[bB]each\b)/i);
  const place = placeMatch ? placeMatch[1].charAt(0).toUpperCase() + placeMatch[1].slice(1).toLowerCase() : null;

  let detectedRelation = relationName;
  if (!detectedRelation) {
    const relMatch = clean.match(/\b(sister|brother|mother|father|mom|dad|friend|wife|husband|daughter|son)\b/i);
    if (relMatch) {
      detectedRelation = relMatch[1].charAt(0).toUpperCase() + relMatch[1].slice(1).toLowerCase();
    }
  }

  if (detectedRelation && place) {
    return `${detectedRelation} in ${place}`;
  }

  if (detectedRelation) {
    if (lower.includes("with me") || lower.includes("and me") || targetContext?.mode === "relationship") {
      return `Memories with ${detectedRelation}`;
    }
    if (lower.includes("photos") || lower.includes("pictures")) {
      return `Photos of ${detectedRelation}`;
    }
    return `${detectedRelation} memories`;
  }

  // Pattern 4: Places / Trips
  if (lower.includes("trip")) {
    const tripMatch = clean.match(/([A-Z][a-zA-Z]+|\b[gG]oa\b|\b[mM]anali\b|\b[kK]erala\b)\s+trip/i);
    if (tripMatch) {
      const tripDest = tripMatch[1].charAt(0).toUpperCase() + tripMatch[1].slice(1).toLowerCase();
      return `${tripDest} Trip`;
    }
    return "Trip Memories";
  }

  if (place) {
    return `${place} Memories`;
  }

  if (lower.includes("college")) {
    return "College Memories";
  }

  // Pattern 5: Generic clean-up: remove conversational fluff
  let processed = clean
    .replace(/^(can you\s+)?(please\s+)?(show|tell|find|give|search|display)\s+(me\s+)?/i, "")
    .replace(/^what\s+(did|happened|was|were|does)\s+(my\s+)?/i, "")
    .replace(/\b(my\s+uploaded\s+document\s+say\s+about|document\s+say\s+about)\b/i, "")
    .replace(/[?!.]+$/, "")
    .trim();

  if (!processed) return "New Conversation";

  // Capitalize first letter of words
  processed = processed.replace(/\b\w/g, (c) => c.toUpperCase());

  // Enforce max length
  if (processed.length > 45) {
    processed = processed.substring(0, 42).trim() + "...";
  }

  return processed;
}

/**
 * Builds compact conversational context from recent messages.
 *
 * @param {Array} recentMessages - Array of AskMessage documents/objects
 * @returns {Object} Compact context representation
 */
export function buildConversationContext(recentMessages = []) {
  if (!Array.isArray(recentMessages) || recentMessages.length === 0) {
    return {
      recentQueries: [],
      recentAnswers: [],
      activeTargets: [],
      activeMode: null,
      activePlaces: [],
      activeDocuments: [],
      summary: "",
    };
  }

  const recentQueries = [];
  const recentAnswers = [];
  let activeTargets = [];
  let activeMode = null;
  const activePlaces = new Set();
  const activeDocuments = new Set();

  // Inspect messages in chronological order
  for (const msg of recentMessages) {
    if (msg.role === "user" && msg.content) {
      recentQueries.push(msg.content.trim());
    } else if (msg.role === "assistant" && msg.content) {
      recentAnswers.push(msg.content.trim());
      // Extract target context from assistant turn
      if (msg.targetContext?.targets?.length > 0) {
        activeTargets = msg.targetContext.targets;
        activeMode = msg.targetContext.mode || activeMode;
      }
      // Extract sources
      if (Array.isArray(msg.sources)) {
        for (const s of msg.sources) {
          if (s.sourceType === "place" && s.title) {
            activePlaces.add(s.title);
          }
          if (s.documentId || s.sourceType === "document") {
            activeDocuments.add(s.documentName || s.title || s.documentId);
          }
        }
      }
    }
  }

  // Keep only the most recent 3 queries & 2 answers for compact context
  const compactQueries = recentQueries.slice(-3);
  const compactAnswers = recentAnswers.slice(-2);

  return {
    recentQueries: compactQueries,
    recentAnswers: compactAnswers,
    activeTargets,
    activeMode,
    activePlaces: Array.from(activePlaces),
    activeDocuments: Array.from(activeDocuments),
    hasContext: recentQueries.length > 0 || activeTargets.length > 0,
  };
}

/**
 * Resolve target context and query for the current turn, combining with previous conversation context.
 *
 * @param {Object} options
 * @param {string} options.query - Raw current question
 * @param {string} options.userId - Authenticated user ID
 * @param {string} options.memSpaceId - Active MemSpace ID
 * @param {Object} [options.currentUser] - Authenticated user document
 * @param {Object} [options.conversationContext] - Output from buildConversationContext
 * @returns {Promise<Object>} { targetContext, retrievalQuery, contextualizedPrompt }
 */
export async function resolveContextualQuery({
  query = "",
  userId,
  memSpaceId,
  currentUser = null,
  conversationContext = null,
} = {}) {
  const cleanQuery = (query || "").trim();

  // 1. Attempt fresh target resolution on current query
  let resolvedTarget = null;
  try {
    resolvedTarget = await resolveTargetContext({
      query: cleanQuery,
      userId,
      memSpaceId,
      currentUser,
    });
  } catch (err) {
    console.warn("[ConversationContext] resolveTargetContext error:", err.message);
  }

  // 2. Check if current query has its own explicit targets
  const hasFreshTargets = Boolean(resolvedTarget?.resolved && resolvedTarget?.targets?.length > 0);

  if (hasFreshTargets) {
    return {
      targetContext: resolvedTarget,
      retrievalQuery: cleanQuery,
      inherited: false,
    };
  }

  // 3. If no fresh targets, check if prior conversation has active targets
  const priorTargets = conversationContext?.activeTargets || [];
  if (priorTargets.length > 0) {
    // Inherit the active targets from previous turn
    const inheritedTargetContext = {
      ...createTargetContext({
        mode: conversationContext.activeMode || TargetMode.PERSON,
        targets: priorTargets,
        personalizationStrength: priorTargets.length > 1 ? 0.85 : 0.8,
        metadata: {
          inheritedFromContext: true,
          priorQuery: conversationContext.recentQueries?.slice(-1)[0] || "",
        },
      }),
      resolved: true,
    };

    // Synthesize an enriched retrieval query combining prior target entity + current question
    const targetNames = priorTargets
      .map((t) => (t.relation && t.relation !== "self" ? t.relation : t.name))
      .filter(Boolean);
    const targetDescriptor = targetNames.join(" and ");

    let retrievalQuery = cleanQuery;
    // If the query is an elliptical follow-up like "What about Hyderabad?", "How about Goa?", "and in 2024?"
    const isElliptical = /^(what about|how about|what of|and|any in|in|at)\b/i.test(cleanQuery);
    if (isElliptical && targetDescriptor) {
      retrievalQuery = `photos of ${targetDescriptor} ${cleanQuery.replace(/^(what about|how about|what of|and)\s+/i, "in ")}`;
    } else if (targetDescriptor && !cleanQuery.toLowerCase().includes(targetDescriptor.toLowerCase())) {
      retrievalQuery = `${cleanQuery} ${targetDescriptor}`;
    }

    return {
      targetContext: inheritedTargetContext,
      retrievalQuery,
      inherited: true,
    };
  }

  // 4. Default case: no fresh targets and no prior targets
  return {
    targetContext: resolvedTarget || null,
    retrievalQuery: cleanQuery,
    inherited: false,
  };
}
