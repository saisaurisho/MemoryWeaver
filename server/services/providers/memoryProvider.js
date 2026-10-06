import Memory from "../../models/Memory.js";

/**
 * MemoryStructuredProvider
 * Queries the MongoDB Memory collection using deterministic structured filters and keyword matching.
 * IMPORTANT: This is NOT semantic search. Matches are explicitly labeled as:
 * - "temporal_filter" for date-bounded queries
 * - "text_keyword" for lexical keyword matching
 */
export class MemoryStructuredProvider {
  constructor() {
    this.name = "MemoryStructuredProvider";
  }

  canHandle(params) {
    if (params.filters?.documentId) return false; // Scoped strictly to document
    if (!params.filters?.modalities) return true;
    return params.filters.modalities.includes("memory");
  }

  _parseTemporalFilter(query) {
    const text = query.trim();
    const yearMatch = text.match(/\b(20\d\d|19\d\d)\b/);
    const year = yearMatch ? yearMatch[1] : null;

    const months = [
      "january", "february", "march", "april", "may", "june",
      "july", "august", "september", "october", "november", "december",
      "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "oct", "nov", "dec"
    ];
    const monthRegex = new RegExp(`\\b(${months.join("|")})\\b`, "i");
    const monthMatch = text.match(monthRegex);
    const month = monthMatch ? monthMatch[1] : null;

    if (year || month) {
      return { year, month };
    }
    return null;
  }

  _extractKeywords(query) {
    const stopWords = new Set([
      "the", "and", "for", "are", "was", "you", "your", "our", "all",
      "what", "when", "where", "who", "which", "how", "did", "have", "with",
      "show", "find", "tell", "about", "from", "that", "this", "were", "there",
      "some", "many", "much", "last", "next", "into", "onto", "then", "them",
      "they", "their", "does", "been", "being", "having", "would", "could", "should"
    ]);

    const words = query
      .toLowerCase()
      .replace(/[^\w\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !stopWords.has(w));

    return [...new Set(words)];
  }

  async retrieve(params) {
    const { userId, memSpaceId, query, filters = {}, limit = 6 } = params;
    if (!query?.trim() || !userId || !memSpaceId) return [];

    const baseFilter = {
      userId: userId.toString(),
      memSpaceId: memSpaceId.toString(),
    };

    if (filters.memoryId) {
      baseFilter._id = filters.memoryId;
    }

    const temporal = this._parseTemporalFilter(query);
    const keywords = this._extractKeywords(query);

    const conditions = [];

    // 1. Structured Temporal Search (distinguishing real event dates from record timestamps)
    if (temporal?.year) {
      const yrRegex = new RegExp(`\\b${temporal.year}\\b`, "i");
      const isoYearPrefix = new RegExp(`^${temporal.year}-`);

      conditions.push({
        $or: [
          { dateFormatted: { $regex: yrRegex } },
          { "media.capturedAt": { $regex: isoYearPrefix } },
          { "timeline.date": { $regex: yrRegex } },
        ],
      });
    }

    if (temporal?.month) {
      const moRegex = new RegExp(`\\b${temporal.month}`, "i");
      conditions.push({
        $or: [
          { dateFormatted: { $regex: moRegex } },
          { "timeline.date": { $regex: moRegex } },
        ],
      });
    }

    // 2. Lexical Keyword Matching (title, description, location, tags)
    if (keywords.length > 0) {
      const escapedKeywords = keywords.map((kw) => kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      const combinedRegex = new RegExp(escapedKeywords.join("|"), "i");
      conditions.push({
        $or: [
          { title: { $regex: combinedRegex } },
          { description: { $regex: combinedRegex } },
          { location: { $regex: combinedRegex } },
          { tags: { $regex: combinedRegex } },
        ],
      });
    }

    const quotedTitles = (query.match(/['"‘“]([^'”’”]+)['"’”]/g) || [])
      .map((q) => q.replace(/['"‘“'”’”]/g, "").trim())
      .filter(Boolean);

    try {
      let memories = [];

      // If specific albums are quoted, query each mentioned album to guarantee representation from all
      if (quotedTitles.length > 0) {
        const perAlbumLimit = Math.max(2, Math.floor(limit / quotedTitles.length) + 1);
        const albumBuckets = [];
        for (const title of quotedTitles) {
          const titleRegex = new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
          const found = await Memory.find({
            ...baseFilter,
            title: { $regex: titleRegex },
          })
            .select("_id title subtitle description location dateFormatted tags timeline createdAt coverImage media")
            .sort({ createdAt: -1 })
            .limit(perAlbumLimit)
            .lean();
          if (found.length > 0) {
            albumBuckets.push(found);
          }
        }
        // Round-robin merge across all mentioned albums
        const maxBucket = Math.max(0, ...albumBuckets.map(b => b.length));
        for (let idx = 0; idx < maxBucket; idx++) {
          for (const b of albumBuckets) {
            if (idx < b.length && !memories.some(m => m._id.toString() === b[idx]._id.toString())) {
              memories.push(b[idx]);
            }
          }
        }
      }

      if (memories.length === 0) {
        if (conditions.length === 0) {
          return [];
        }
        const mongoQuery = {
          ...baseFilter,
          $and: conditions,
        };
        memories = await Memory.find(mongoQuery)
          .select("_id title subtitle description location dateFormatted tags timeline createdAt coverImage media")
          .sort({ createdAt: -1 })
          .limit(Math.max(1, Math.min(20, limit)))
          .lean();
      }

      return memories.map((memory) => {
        const isTemporal = Boolean(temporal?.year || temporal?.month);
        const timelineSnippet = (memory.timeline || [])
          .slice(0, 3)
          .map((evt) => `  - Event: ${evt.title || "Untitled"}${evt.date ? ` (${evt.date})` : ""}${evt.description ? `: ${evt.description}` : ""}`)
          .join("\n");

        return {
          sourceType: "memory",
          id: memory._id.toString(),
          userId: userId.toString(),
          memSpaceId: memSpaceId.toString(),
          memoryId: memory._id.toString(),
          memoryTitle: memory.title || "Untitled Memory",
          snippet: `Memory: "${memory.title}"\nDate: ${memory.dateFormatted || "Unknown"}\nLocation: ${memory.location || "None"}\nDescription: ${memory.description || "None"}${memory.tags?.length ? `\nTags: ${memory.tags.join(", ")}` : ""}${timelineSnippet ? `\nTimeline Events:\n${timelineSnippet}` : ""}`,
          date: memory.dateFormatted,
          location: memory.location,
          coverImage: memory.coverImage || memory.media?.[0]?.url || null,
          score: isTemporal ? 0.9 : 0.7, // Structured match indicator
          matchType: isTemporal ? "temporal_filter" : "text_keyword", // Explicitly non-semantic
        };
      });
    } catch (error) {
      console.warn("[MemoryStructuredProvider] Query failed:", error.message);
      return [];
    }
  }
}

export default MemoryStructuredProvider;
