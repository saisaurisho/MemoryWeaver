import DocumentRetrievalProvider from "./providers/documentProvider.js";
import MemoryStructuredProvider from "./providers/memoryProvider.js";
import EntityRetrievalProvider from "./providers/entityProvider.js";
import PlaceRetrievalProvider from "./providers/placeProvider.js";
import ImageRetrievalProvider from "./providers/imageProvider.js";

/**
 * Unified Retrieval Orchestrator
 * Coordinates modality-specific and store-specific retrieval providers.
 * Merges dense semantic vector retrieval (from Milvus Lite) with structured
 * MongoDB retrieval (from Memory, Person, Place), preserving strict provenance
 * and explicit matchType semantics.
 */
export class UnifiedRetrievalOrchestrator {
  constructor(providers = null) {
    this.providers = providers || [
      new DocumentRetrievalProvider(),
      new ImageRetrievalProvider(),
      new EntityRetrievalProvider(),
      new PlaceRetrievalProvider(),
      new MemoryStructuredProvider(),
    ];
  }

  async retrieve(params) {
    const { userId, memSpaceId, query, filters = {}, limit = 8 } = params;
    if (!query?.trim() || !userId || !memSpaceId) {
      return { results: [], hasContext: false, matchTypes: [] };
    }

    // Filter providers by their capability for the given query/filters
    const activeProviders = this.providers.filter((p) => p.canHandle(params));

    const settled = await Promise.allSettled(
      activeProviders.map((provider) => provider.retrieve(params))
    );

    const candidatePool = [];
    for (let i = 0; i < settled.length; i++) {
      const res = settled[i];
      if (res.status === "fulfilled" && Array.isArray(res.value)) {
        candidatePool.push(...res.value);
      } else if (res.status === "rejected") {
        console.warn(`[UnifiedRetrieval] Provider ${activeProviders[i].name} failed:`, res.reason?.message || res.reason);
      }
    }

    if (!candidatePool.length) {
      return { results: [], hasContext: false, matchTypes: [] };
    }

    // Deduplication by canonical item.id
    const seen = new Set();
    const deduplicated = [];
    for (const item of candidatePool) {
      if (!item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      deduplicated.push(item);
    }

    // Deterministic ranking:
    // Priority 1: Exact entity matches (Person/Place relationships)
    // Priority 2: Dense semantic vectors with high similarity score
    // Priority 3: Structured temporal filter matches
    // Priority 4: Text keyword matches
    const priorityWeight = {
      entity_match: 4,
      semantic_vector: 3,
      temporal_filter: 2,
      text_keyword: 1,
      structured_filter: 1,
    };

    deduplicated.sort((a, b) => {
      const pA = priorityWeight[a.matchType] || 0;
      const pB = priorityWeight[b.matchType] || 0;
      if (pA !== pB) return pB - pA;
      // Secondary sort: numerical score descending
      return (b.score || 0) - (a.score || 0);
    });

    const finalResults = deduplicated.slice(0, Math.max(1, limit));

    return {
      results: finalResults,
      hasContext: finalResults.length > 0,
      matchTypes: [...new Set(finalResults.map((r) => r.matchType))],
    };
  }
}

const defaultOrchestrator = new UnifiedRetrievalOrchestrator();

export async function retrieveMemoryContext(params) {
  return defaultOrchestrator.retrieve(params);
}

export default retrieveMemoryContext;
