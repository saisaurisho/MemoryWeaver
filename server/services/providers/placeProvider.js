import Place from "../../models/Place.js";
import Memory from "../../models/Memory.js";

/**
 * PlaceRetrievalProvider
 * Resolves Place entities mentioned in the query using authoritative MongoDB relationships
 * (Place.memoryIds and Memory.location).
 */
export class PlaceRetrievalProvider {
  constructor() {
    this.name = "PlaceRetrievalProvider";
  }

  canHandle(params) {
    if (params.filters?.documentId) return false;
    if (!params.filters?.modalities) return true;
    return params.filters.modalities.includes("memory") || params.filters.modalities.includes("place");
  }

  async retrieve(params) {
    const { userId, memSpaceId, query, limit = 5 } = params;
    if (!query?.trim() || !userId || !memSpaceId) return [];

    try {
      // 1. Fetch places for this user
      const places = await Place.find({
        userId: userId.toString(),
        $or: [{ memSpaceId: memSpaceId.toString() }, { memSpaceId: { $exists: false } }, { memSpaceId: null }],
      })
        .select("_id key name spots memoryIds country region")
        .lean();

      if (!places.length) return [];

      // 2. Identify places mentioned in the query
      const matchedPlaces = [];
      for (const place of places) {
        if (!place.name?.trim()) continue;
        const nameRegex = new RegExp(`\\b${place.name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
        if (nameRegex.test(query)) {
          matchedPlaces.push(place);
        }
      }

      if (!matchedPlaces.length) return [];

      // 3. Find memories connected to these places
      const memoryIds = new Set();
      const locationRegexes = [];

      for (const place of matchedPlaces) {
        for (const mId of place.memoryIds || []) {
          memoryIds.add(mId.toString());
        }
        locationRegexes.push(new RegExp(place.name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"));
      }

      const memoryQuery = {
        userId: userId.toString(),
        memSpaceId: memSpaceId.toString(),
        $or: [
          { _id: { $in: [...memoryIds] } },
          { location: { $in: locationRegexes } },
        ],
      };

      const memories = await Memory.find(memoryQuery)
        .select("_id title subtitle description location dateFormatted tags timeline")
        .sort({ createdAt: -1 })
        .limit(Math.max(1, Math.min(20, limit)))
        .lean();

      const matchedNames = matchedPlaces.map((p) => p.name).join(", ");

      return memories.map((memory) => ({
        sourceType: "memory",
        id: memory._id.toString(),
        userId: userId.toString(),
        memSpaceId: memSpaceId.toString(),
        memoryId: memory._id.toString(),
        memoryTitle: memory.title || "Untitled Memory",
        snippet: `Memory at ${matchedNames}: "${memory.title}"\nDate: ${memory.dateFormatted || "Unknown"}\nLocation: ${memory.location || "None"}\nDescription: ${memory.description || "None"}`,
        date: memory.dateFormatted,
        location: memory.location,
        score: 0.95,
        matchType: "entity_match", // Explicit: exact MongoDB place entity resolution
      }));
    } catch (error) {
      console.warn("[PlaceRetrievalProvider] Retrieval failed:", error.message);
      return [];
    }
  }
}

export default PlaceRetrievalProvider;
