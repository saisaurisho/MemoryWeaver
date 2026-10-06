import Person from "../models/Person.js";
import User from "../models/User.js";
import { createTargetContext, TargetMode } from "./targetContext.js";

/**
 * Common relationship term synonyms mapping canonical relation to recognized query phrases.
 */
const RELATION_SYNONYMS = {
  sister: ["sister", "sis"],
  brother: ["brother", "bro"],
  mother: ["mother", "mom", "mum", "mama"],
  father: ["father", "dad", "daddy", "papa"],
  wife: ["wife", "spouse"],
  husband: ["husband", "spouse"],
  daughter: ["daughter"],
  son: ["son"],
  friend: ["friend", "best friend", "buddy", "pal"],
  partner: ["partner", "fiancé", "fiance", "girlfriend", "boyfriend"],
  cousin: ["cousin"],
  grandmother: ["grandmother", "grandma", "granny", "nana"],
  grandfather: ["grandfather", "grandpa", "gramps"],
};

/**
 * Escapes regex special characters.
 */
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Checks if a relationship word matches a person's relation field.
 */
function matchesRelation(personRelation, relationQuery) {
  if (!personRelation) return false;
  const pRel = personRelation.trim().toLowerCase();
  const qRel = relationQuery.trim().toLowerCase();

  if (pRel === qRel) return true;

  for (const [canonical, synonyms] of Object.entries(RELATION_SYNONYMS)) {
    const isPersonInGroup = pRel === canonical || synonyms.includes(pRel);
    const isQueryInGroup = qRel === canonical || synonyms.includes(qRel);
    if (isPersonInGroup && isQueryInGroup) {
      return true;
    }
  }

  return false;
}

/**
 * Resolves natural language user query into structured TargetContext.
 *
 * @param {Object} options
 * @param {string} options.query - The user's query/question
 * @param {string} options.userId - User ID
 * @param {string} [options.memSpaceId] - MemSpace ID
 * @param {Object} [options.currentUser] - Optional pre-loaded User object
 * @param {Array<Object>} [options.knownPeople] - Optional pre-loaded Person documents (for testing/caching)
 * @returns {Promise<Object>} Resolved TargetContext with .resolved boolean
 */
export async function resolveTargetContext({
  query = "",
  userId,
  memSpaceId,
  currentUser = null,
  knownPeople = null,
} = {}) {
  const cleanQuery = (query || "").trim();
  if (!cleanQuery) {
    return {
      ...createTargetContext({ mode: null, targets: [], personalizationStrength: 0 }),
      resolved: false,
    };
  }

  // 1. Fetch known people in this MemSpace / User scope
  let people = knownPeople;
  if (!people && userId) {
    const filter = { userId: userId.toString() };
    if (memSpaceId) filter.memSpaceId = memSpaceId.toString();
    try {
      people = await Person.find(filter)
        .select("_id key name relation avatar sharedMemories")
        .lean();
    } catch (err) {
      console.warn("[TargetResolver] Failed to load Person records:", err.message);
      people = [];
    }
  }
  people = people || [];

  // 2. Fetch User object if needed for self-resolution
  let user = currentUser;
  if (!user && userId) {
    try {
      user = await User.findById(userId).select("_id name displayName").lean();
    } catch {
      // non-fatal
    }
  }

  const resolvedTargets = [];
  const matchedPersonIds = new Set();

  // 3. Check for "me" / "myself" / "I" (Self)
  // Distinguish conversational assistant commands ("show me", "find me", "tell me")
  // from actual self-presence in the memory ("me and my sister", "photos of me", "with me", "where I am present", "my photos")
  const strippedConversational = cleanQuery.replace(/\b(show|tell|find|give|send|help|remind|let|search)\s+me\b/gi, " ");
  const selfRegex = /\b(me|myself)\b|\b(i\s+and|and\s+i)\b|\b(?:where\s+i\s+am(?:\s+present)?|i\s+am\s+present)\b|\bmy\s+(?:photos|pictures|pics|images|memories|moments)(?:\s*$|\s*[?!.])/i;
  const mentionsSelf = selfRegex.test(strippedConversational);

  if (mentionsSelf) {
    const selfId = user?._id ? user._id.toString() : (userId ? userId.toString() : "self");
    const selfName = user?.name || user?.displayName || "Me";
    resolvedTargets.push({
      personId: selfId,
      name: selfName,
      relation: "self",
      avatar: user?.profilePicture || "",
      isSelf: true,
    });
    matchedPersonIds.add(selfId);
  }

  // 4. Match explicit names of known people
  for (const person of people) {
    if (!person.name?.trim()) continue;
    const personId = person._id ? person._id.toString() : person.key;
    if (matchedPersonIds.has(personId)) continue;

    const pNameLower = person.name.trim().toLowerCase();
    const pRelLower = (person.relation || "").trim().toLowerCase();
    if (pNameLower === "me" || pNameLower === "myself" || pRelLower === "self" || pRelLower === "myself") {
      continue;
    }

    const nameRegex = new RegExp(`\\b${escapeRegex(person.name.trim())}\\b`, "i");
    if (nameRegex.test(cleanQuery)) {
      resolvedTargets.push({
        personId,
        key: person.key || "",
        name: person.name.trim(),
        relation: person.relation || "",
        avatar: person.avatar || "",
        isSelf: false,
      });
      matchedPersonIds.add(personId);
    }
  }

  // 5. Match relationship terms (e.g., "my sister", "sister", "my dad", "brother")
  for (const person of people) {
    if (!person.relation?.trim()) continue;
    const personId = person._id ? person._id.toString() : person.key;
    if (matchedPersonIds.has(personId)) continue;

    const pRel = person.relation.trim().toLowerCase();
    if (pRel === "self" || pRel === "myself") {
      continue;
    }

    // Check direct match
    const relRegex = new RegExp(`\\b(?:my\\s+)?${escapeRegex(pRel)}\\b`, "i");
    let matched = relRegex.test(cleanQuery);

    // Check synonyms if not direct match
    if (!matched) {
      for (const [canonical, synonyms] of Object.entries(RELATION_SYNONYMS)) {
        if (pRel === canonical || synonyms.includes(pRel)) {
          for (const syn of synonyms) {
            const synRegex = new RegExp(`\\b(?:my\\s+)?${escapeRegex(syn)}\\b`, "i");
            if (synRegex.test(cleanQuery)) {
              matched = true;
              break;
            }
          }
        }
        if (matched) break;
      }
    }

    if (matched) {
      resolvedTargets.push({
        personId,
        key: person.key || "",
        name: person.name ? person.name.trim() : person.relation,
        relation: person.relation.trim().toLowerCase(),
        avatar: person.avatar || "",
        isSelf: false,
      });
      matchedPersonIds.add(personId);
    }
  }

  // 6. Check for "with <person>" co-presence semantics
  // If the query asks for photos/memories "with" a known person (e.g. "photos with my sister", "memories with Varshini"),
  // the natural interpretation includes the user (self) alongside the specified person.
  const selfId = user?._id ? user._id.toString() : (userId ? userId.toString() : "self");
  if (!matchedPersonIds.has(selfId) && resolvedTargets.length > 0) {
    const hasWithKeyword = /\bwith\b/i.test(cleanQuery);
    if (hasWithKeyword) {
      const isWithTarget = resolvedTargets.some((t) => {
        const terms = [t.name, t.relation].filter(Boolean);
        return terms.some((term) => {
          const withPattern = new RegExp(`\\bwith\\s+(?:(?:my|the)\\s+)?(?:[a-zA-Z]+\\s+)?${escapeRegex(term)}`, "i");
          return withPattern.test(cleanQuery) || new RegExp(`\\bwith\\b.*\\b${escapeRegex(term)}\\b`, "i").test(cleanQuery);
        });
      });

      if (isWithTarget) {
        const selfName = user?.name || user?.displayName || "Me";
        resolvedTargets.unshift({
          personId: selfId,
          name: selfName,
          relation: "self",
          avatar: user?.profilePicture || "",
          isSelf: true,
        });
        matchedPersonIds.add(selfId);
      }
    }
  }

  if (resolvedTargets.length === 0) {
    return {
      ...createTargetContext({ mode: null, targets: [], personalizationStrength: 0 }),
      resolved: false,
    };
  }

  const mode = resolvedTargets.length > 1 ? TargetMode.RELATIONSHIP : TargetMode.PERSON;
  const personalizationStrength = resolvedTargets.length > 1 ? 0.85 : 0.8;

  return {
    ...createTargetContext({
      mode,
      targets: resolvedTargets,
      personalizationStrength,
      metadata: { rawQuery: cleanQuery },
    }),
    resolved: true,
  };
}

export default {
  resolveTargetContext,
  matchesRelation,
};
