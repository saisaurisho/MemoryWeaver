import Person from "../../models/Person.js";
import Memory from "../../models/Memory.js";

/**
 * EntityRetrievalProvider
 * Resolves Person entities mentioned in the query using authoritative MongoDB relationships
 * (Person.sharedMemories and Memory.peopleIds).
 * Does not use comma-separated strings or fuzzy substring guesses.
 */
export class EntityRetrievalProvider {
  constructor() {
    this.name = "EntityRetrievalProvider";
  }

  canHandle(params) {
    if (params.filters?.documentId) return false;
    if (!params.filters?.modalities) return true;
    return params.filters.modalities.includes("memory") || params.filters.modalities.includes("person");
  }

  async retrieve(params) {
    const { userId, memSpaceId, query, limit = 5 } = params;
    if (!query?.trim() || !userId || !memSpaceId) return [];

    try {
      // 1. Fetch all known people for this user in this MemSpace
      const people = await Person.find({
        userId: userId.toString(),
        memSpaceId: memSpaceId.toString(),
      })
        .select("_id key name relation sharedMemories")
        .lean();

      if (!people.length) return [];

      // 2. Identify people mentioned in the query
      const matchedPeople = [];
      for (const person of people) {
        if (!person.name?.trim()) continue;
        const nameRegex = new RegExp(`\\b${person.name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
        if (nameRegex.test(query)) {
          matchedPeople.push(person);
        }
      }

      if (!matchedPeople.length) return [];

      // 3. Find memories connected to these people via authoritative schema relationships:
      //    a) Memory.peopleIds containing person._id or person.key
      //    b) Person.sharedMemories containing memory._id
      const memoryIds = new Set();
      const personIdOrKeys = [];

      for (const person of matchedPeople) {
        personIdOrKeys.push(person._id.toString());
        if (person.key) personIdOrKeys.push(person.key);
        for (const mId of person.sharedMemories || []) {
          memoryIds.add(mId.toString());
        }
      }

      const memoryQuery = {
        userId: userId.toString(),
        memSpaceId: memSpaceId.toString(),
        $or: [
          { peopleIds: { $in: personIdOrKeys } },
          { _id: { $in: [...memoryIds] } },
        ],
      };

      const memories = await Memory.find(memoryQuery)
        .select("_id title subtitle description location dateFormatted tags timeline")
        .sort({ createdAt: -1 })
        .limit(Math.max(1, Math.min(20, limit)))
        .lean();

      const matchedNames = matchedPeople.map((p) => p.name).join(", ");

      return memories.map((memory) => ({
        sourceType: "memory",
        id: memory._id.toString(),
        userId: userId.toString(),
        memSpaceId: memSpaceId.toString(),
        memoryId: memory._id.toString(),
        memoryTitle: memory.title || "Untitled Memory",
        snippet: `Memory featuring ${matchedNames}: "${memory.title}"\nDate: ${memory.dateFormatted || "Unknown"}\nLocation: ${memory.location || "None"}\nDescription: ${memory.description || "None"}`,
        date: memory.dateFormatted,
        location: memory.location,
        score: 0.95, // High confidence authoritative relationship match
        matchType: "entity_match", // Explicit: exact MongoDB entity resolution
      }));
    } catch (error) {
      console.warn("[EntityRetrievalProvider] Retrieval failed:", error.message);
      return [];
    }
  }
}

export default EntityRetrievalProvider;
