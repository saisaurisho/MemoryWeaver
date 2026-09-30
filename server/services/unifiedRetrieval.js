import DocumentRetrievalProvider from "./providers/documentProvider.js";
import MemoryStructuredProvider from "./providers/memoryProvider.js";
import EntityRetrievalProvider from "./providers/entityProvider.js";
import PlaceRetrievalProvider from "./providers/placeProvider.js";
import ImageRetrievalProvider from "./providers/imageProvider.js";
import GraphRetrievalProvider from "./providers/graphProvider.js";
import { scoreCandidates } from "./relevanceScorer.js";
import { selectTargetContext } from "./targetContextSelector.js";
import { formatRetrievalOutput } from "./targetContext.js";

/**
 * Unified Retrieval Orchestrator
 * Coordinates modality-specific and store-specific retrieval providers.
 * Merges dense semantic vector retrieval (from Milvus Lite) with structured
 * MongoDB retrieval (from Memory, Person, Place), preserving strict provenance
 * and explicit matchType semantics.
 *
 * Supports target-aware retrieval (Person & Relationship modes) when `targetContext`
 * is provided, with candidate fusion, dedicated relevance scoring, and diversity selection.
 */
export class UnifiedRetrievalOrchestrator {
  constructor(providers = null) {
    this.providers = providers || [
      new DocumentRetrievalProvider(),
      new ImageRetrievalProvider(),
      new EntityRetrievalProvider(),
      new PlaceRetrievalProvider(),
      new MemoryStructuredProvider(),
      new GraphRetrievalProvider(),
    ];
  }

  async retrieve(params) {
    const { userId, memSpaceId, query, filters = {}, limit = 8, targetContext = null } = params;
    const hasTargets = Boolean(targetContext?.targets?.length);

    if ((!query?.trim() && !hasTargets) || !userId || !memSpaceId) {
      return { results: [], hasContext: false, matchTypes: [] };
    }

    // Filter providers by their capability for the given query/filters/targets
    const activeProviders = this.providers.filter((p) => p.canHandle(params));

    const settled = await Promise.allSettled(
      activeProviders.map((provider) => provider.retrieve(params))
    );

    const candidatePool = [];
    let graphData = null;

    for (let i = 0; i < settled.length; i++) {
      const res = settled[i];
      const provider = activeProviders[i];

      if (res.status === "fulfilled") {
        if (provider.name === "GraphRetrievalProvider") {
          graphData = res.value;
          // If graph returned candidate memories, add them to pool
          if (Array.isArray(res.value?.memories)) {
            candidatePool.push(...res.value.memories);
          }
        } else if (Array.isArray(res.value)) {
          candidatePool.push(...res.value);
        }
      } else if (res.status === "rejected") {
        console.warn(`[UnifiedRetrieval] Provider ${provider.name} failed:`, res.reason?.message || res.reason);
      }
    }

    if (!candidatePool.length) {
      return {
        results: [],
        hasContext: false,
        matchTypes: [],
        ...(hasTargets ? { targetContextResult: formatRetrievalOutput({ mode: targetContext.mode, targets: targetContext.targets, candidates: [] }) } : {}),
      };
    }

    // Deduplication & candidate fusion by canonical item.id / memoryId
    const candidateMap = new Map();
    for (const item of candidatePool) {
      const canonicalId = item.id || item.memoryId;
      if (!canonicalId) continue;
      if (candidateMap.has(canonicalId)) {
        const existing = candidateMap.get(canonicalId);
        // Enrich existing candidate with graph evidence / metadata without duplicating
        if (item.bothInSameMedia) existing.bothInSameMedia = true;
        if (item.bothInSameMemory) existing.bothInSameMemory = true;
        if (item.tags?.length) {
          existing.tags = [...new Set([...(existing.tags || []), ...item.tags])];
        }
        if (item.peopleIds?.length) {
          existing.peopleIds = [...new Set([...(existing.peopleIds || []), ...item.peopleIds])];
        }
        if (item.personNames?.length) {
          existing.personNames = [...new Set([...(existing.personNames || []), ...item.personNames])];
        }
        if (typeof item.score === "number" && (!existing.score || item.score > existing.score)) {
          existing.score = item.score;
        }
      } else {
        candidateMap.set(canonicalId, { ...item });
      }
    }
    const deduplicated = Array.from(candidateMap.values());

    // ========================================================
    // TARGET-AWARE BRANCH: When targetContext is present
    // ========================================================
    if (hasTargets) {
      // 1. Relevance Scoring (interprets evidence, separates relationship co-presence)
      const scoredCandidates = scoreCandidates(deduplicated, {
        targetContext,
        query,
        graphData,
      });

      // 2. Target-Aware Context Selection (event & temporal diversity, media quality, duplicate suppression)
      const selectedCandidates = selectTargetContext(scoredCandidates, {
        limit: Math.max(1, limit),
        maxPerEvent: 2,
      });

      // 3. Stable downstream target context output contract
      const targetContextResult = formatRetrievalOutput({
        mode: targetContext.mode,
        targets: targetContext.targets,
        candidates: selectedCandidates,
      });

      // 4. Transform into unified context results for LLM prompt builder
      const unifiedResults = selectedCandidates.map((c) => ({
        sourceType: c.sourceType || "memory",
        id: c.id || c.memoryId,
        memoryId: c.memoryId || c.id,
        memoryTitle: c.title || c.memoryTitle || "Untitled Memory",
        snippet: c.snippet || `Memory: "${c.title}"\nDate: ${c.date || "Unknown"}\nLocation: ${c.location || "None"}`,
        date: c.date,
        location: c.location,
        score: c.score,
        matchType: c.matchType || "entity_match",
        category: c.category,
        evidence: c.evidence,
      }));

      return {
        results: unifiedResults,
        hasContext: unifiedResults.length > 0,
        matchTypes: [...new Set(unifiedResults.map((r) => r.matchType))],
        targetContextResult,
      };
    }

    // ========================================================
    // STANDARD / LEGACY BRANCH: When targetContext is absent
    // Exact existing behavior preserved without modification
    // ========================================================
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
