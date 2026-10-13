import { resolveTargetContext } from "./targetResolver.js";
import { createTargetContext, TargetMode } from "./targetContext.js";

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatTitle(str) {
  if (!str || !str.trim()) return "New Conversation";
  let cleanStr = str.trim();
  if (cleanStr.length > 45) {
    cleanStr = cleanStr.substring(0, 42).trim() + "...";
  }
  return cleanStr;
}

/**
 * Generate a concise, deterministic title from user query and resolved context.
 *
 * @param {string} query
 * @param {Object} [targetContext]
 * @param {Array} [sources]
 * @param {Object} [contextOptions] - Optional context options (e.g. conversationContext, activePlaces)
 * @returns {string} Concise title (max 50 chars)
 */
export function generateConversationTitle(query = "", targetContext = null, sources = [], contextOptions = {}) {
  const clean = (query || "").trim();
  if (!clean) return "New Conversation";

  // 1. Extract structured place from sources and contextOptions
  const candidatePlaces = [];

  const activePlaces = Array.isArray(contextOptions?.activePlaces)
    ? contextOptions.activePlaces
    : Array.isArray(contextOptions?.conversationContext?.activePlaces)
      ? contextOptions.conversationContext.activePlaces
      : Array.isArray(contextOptions)
        ? contextOptions
        : [];

  for (const p of activePlaces) {
    if (typeof p === "string" && p.trim()) candidatePlaces.push(p.trim());
  }

  if (Array.isArray(sources)) {
    for (const s of sources) {
      if (!s) continue;
      if ((s.sourceType === "place" || s.type === "place") && (s.title || s.name)) {
        candidatePlaces.push((s.title || s.name).trim());
      } else if (typeof s.location === "string" && s.location.trim() && s.location.trim().toLowerCase() !== "none") {
        candidatePlaces.push(s.location.trim());
      } else if (typeof s.placeName === "string" && s.placeName.trim()) {
        candidatePlaces.push(s.placeName.trim());
      }
    }
  }

  const uniquePlaces = [...new Set(candidatePlaces.filter(Boolean))];

  let matchedPlace = null;
  for (const p of uniquePlaces) {
    const primary = p.split(",")[0].trim();
    const testNames = [p, primary].filter(Boolean);
    const found = testNames.some((name) => {
      const rx = new RegExp(`\\b${escapeRegex(name)}\\b`, "i");
      return rx.test(clean);
    });
    if (found) {
      matchedPlace = primary.charAt(0).toUpperCase() + primary.slice(1);
      break;
    }
  }

  // If no place explicitly matched in query text, but query is a trip/place query, use first structured place
  if (!matchedPlace && uniquePlaces.length > 0) {
    if (/\b(trip|vacation|travel|tour|journey)\b/i.test(clean)) {
      const primary = uniquePlaces[0].split(",")[0].trim();
      matchedPlace = primary.charAt(0).toUpperCase() + primary.slice(1);
    }
  }

  // 2. Extract structured target entity from targetContext (person / relationship)
  const targets = Array.isArray(targetContext?.targets) ? targetContext.targets : [];
  const isRelationshipMode =
    targetContext?.mode === "relationship" || targetContext?.mode === TargetMode.RELATIONSHIP;

  let targetLabel = "";
  if (targets.length > 0) {
    const nonSelfTargets = targets.filter((t) => !t.isSelf);
    const effectiveTargets = nonSelfTargets.length > 0 ? nonSelfTargets : targets;

    function formatTargetName(t) {
      if (!t) return "";
      if (t.relation && t.relation.toLowerCase() !== "self") {
        return t.relation.charAt(0).toUpperCase() + t.relation.slice(1);
      }
      return (t.name || "").trim();
    }

    if (isRelationshipMode && effectiveTargets.length > 1) {
      const names = effectiveTargets.map(formatTargetName).filter(Boolean);
      if (names.length === 2) {
        targetLabel = `${names[0]} and ${names[1]}`;
      } else if (names.length > 2) {
        targetLabel = `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
      } else {
        targetLabel = names[0] || "";
      }
    } else if (effectiveTargets.length > 0) {
      targetLabel = formatTargetName(effectiveTargets[0]);
    }
  }

  const isPhotoQuery = /\b(photo|photos|picture|pictures|pic|pics|image|images)\b/i.test(clean);
  const isJournalQuery = /\b(journal|diary)\b/i.test(clean);

  // 3. Target entity logic (person or relationship)
  if (targetLabel && matchedPlace) {
    if (isPhotoQuery) {
      return formatTitle(
        isRelationshipMode
          ? `Photos with ${targetLabel} in ${matchedPlace}`
          : `Photos of ${targetLabel} in ${matchedPlace}`
      );
    }
    if (isJournalQuery) {
      return formatTitle(
        isRelationshipMode
          ? `Journal with ${targetLabel} in ${matchedPlace}`
          : `Journal of ${targetLabel} in ${matchedPlace}`
      );
    }
    return formatTitle(
      isRelationshipMode
        ? `Memories with ${targetLabel} in ${matchedPlace}`
        : `${targetLabel} in ${matchedPlace}`
    );
  }

  if (targetLabel) {
    if (isRelationshipMode) {
      return formatTitle(`Memories with ${targetLabel}`);
    }
    if (isPhotoQuery) {
      return formatTitle(`Photos of ${targetLabel}`);
    }
    if (isJournalQuery) {
      return formatTitle(`Journal of ${targetLabel}`);
    }
    return formatTitle(`${targetLabel} Memories`);
  }

  // 4. Structured Document sources
  const docSource = Array.isArray(sources)
    ? sources.find(
        (s) =>
          s &&
          (s.type === "document" ||
            s.sourceType === "document" ||
            Boolean(s.documentId) ||
            Boolean(s.documentName))
      )
    : null;

  const activeDocs = Array.isArray(contextOptions?.activeDocuments)
    ? contextOptions.activeDocuments
    : Array.isArray(contextOptions?.conversationContext?.activeDocuments)
      ? contextOptions.conversationContext.activeDocuments
      : [];

  const rawDocName = docSource?.documentName || docSource?.title || activeDocs[0];
  if (rawDocName && typeof rawDocName === "string" && rawDocName.trim()) {
    const cleanDoc = rawDocName.replace(/\.[a-zA-Z0-9]{2,4}$/, "").trim();

    // Extract query topic by stripping boilerplate
    let topic = clean
      .replace(/^(can you\s+)?(please\s+)?(show|tell|find|give|search|display|explain|summarize)\s+(me\s+)?/i, "")
      .replace(/^what\s+(did|happened|was|were|does|is|do)\s+(my\s+|the\s+)?/i, "")
      .replace(/\b(?:(?:this|that|these|my|the|uploaded)\s+)?(?:document|doc|notes|file|pdf)(?:s)?(?:\s+say)?(?:\s+about)?\b/gi, "")
      .replace(/\b(?:say\s+about|talk\s+about|about|regarding)\b/gi, "")
      .replace(/[?!.]+$/, "")
      .trim();

    if (cleanDoc) {
      const docWords = cleanDoc.split(/\s+/).filter((w) => w.length > 1);
      for (const w of docWords) {
        topic = topic.replace(new RegExp(`\\b${escapeRegex(w)}\\b`, "gi"), "");
      }
      topic = topic.replace(/\s+/g, " ").trim();
    }

    if (/^(this|that|these|the|an?|in|on|at|of)$/i.test(topic)) {
      topic = "";
    }

    if (topic) {
      topic = topic.replace(/\b\w/g, (c) => c.toUpperCase());
      if (topic.toLowerCase() !== cleanDoc.toLowerCase()) {
        return formatTitle(`${topic} in ${cleanDoc}`);
      }
    }
    return formatTitle(cleanDoc);
  }

  // 5. Structured Event sources
  const eventSource = Array.isArray(sources)
    ? sources.find(
        (s) =>
          s &&
          (s.category === "event" ||
            s.sourceCategory === "event" ||
            s.type === "event" ||
            s.sourceType === "event" ||
            Boolean(s.eventTitle))
      )
    : null;

  const rawEventTitle =
    eventSource?.eventTitle || eventSource?.title || eventSource?.memoryTitle;
  if (rawEventTitle && typeof rawEventTitle === "string" && rawEventTitle.trim()) {
    const cleanEvent = rawEventTitle.trim();
    if (isPhotoQuery) {
      return formatTitle(`Photos of ${cleanEvent}`);
    }
    if (/\b(memories|party|event|trip|day|celebration)\b/i.test(cleanEvent)) {
      return formatTitle(cleanEvent);
    }
    return formatTitle(`${cleanEvent} Memories`);
  }

  // 6. Structured Place / Trip
  if (matchedPlace) {
    if (/\b(trip|vacation|travel|tour|journey)\b/i.test(clean)) {
      return formatTitle(`${matchedPlace} Trip`);
    }
    if (isPhotoQuery) {
      return formatTitle(`Photos in ${matchedPlace}`);
    }
    return formatTitle(`${matchedPlace} Memories`);
  }

  // 7. Generic Fallback: remove conversational fluff
  let processed = clean
    .replace(/^(can you\s+)?(please\s+)?(show|tell|find|give|search|display)\s+(me\s+)?/i, "")
    .replace(/^what\s+(did|happened|was|were|does)\s+(my\s+)?/i, "")
    .replace(/\b(my\s+uploaded\s+document\s+say\s+about|document\s+say\s+about)\b/i, "")
    .replace(/[?!.]+$/, "")
    .trim();

  if (!processed) return "New Conversation";

  // Capitalize first letter of words
  processed = processed.replace(/\b\w/g, (c) => c.toUpperCase());

  return formatTitle(processed);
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
          if ((s.sourceType === "place" || s.type === "place") && (s.title || s.name)) {
            activePlaces.add((s.title || s.name).trim());
          }
          if (typeof s.location === "string" && s.location.trim() && s.location.trim().toLowerCase() !== "none") {
            activePlaces.add(s.location.trim());
          }
          if (s.documentId || s.sourceType === "document" || s.type === "document") {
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
