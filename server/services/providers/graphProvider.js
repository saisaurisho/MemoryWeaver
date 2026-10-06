/**
 * GraphRetrievalProvider
 *
 * Interface and adapter connecting target-aware retrieval to the Python GraphRAG
 * service (/retrieve/rag backed by Neo4j and MongoDB knowledge graph fallbacks).
 * Plugs directly into candidate fusion and relevance scoring without requiring
 * architectural rewrites.
 *
 * Scoped strictly to (userId, memSpaceId).
 * Does NOT fabricate fake graph evidence on failure.
 */

function targetMatchesPerson(target, personStr) {
  if (!target || !personStr) return false;
  const p = personStr.toString().toLowerCase().trim();
  const tId = (target.personId || "").toLowerCase().trim();
  const tKey = (target.key || "").toLowerCase().trim();
  const tName = (target.name || "").toLowerCase().trim();
  const tRel = (target.relation || "").toLowerCase().trim();

  if (tId && p === tId) return true;
  if (tKey && p === tKey) return true;
  if (tName && (p === tName || p.includes(tName))) return true;
  if (tRel && (p === tRel || p.includes(tRel))) return true;

  if (target.isSelf || tRel === "self" || tName === "me" || tName === "myself") {
    if (p === "me" || p === "myself" || p === "self") return true;
  }
  return false;
}

export class GraphRetrievalProvider {
  /**
   * @param {Object} [config={}]
   * @param {boolean} [config.enabled] - Override enablement flag
   * @param {Function} [config.customGraphRetriever] - Injectable custom GraphRAG retrieval function
   * @param {string} [config.triggerUrl] - Override Python service URL
   * @param {number} [config.timeoutMs] - Request timeout in ms (default: 15000)
   */
  constructor(config = {}) {
    this.name = "GraphRetrievalProvider";
    this.customGraphRetriever = config.customGraphRetriever || null;
    this.triggerUrl =
      config.triggerUrl ||
      process.env.GRAPH_RAG_URL ||
      process.env.PYTHON_TRIGGER_URL ||
      null;
    this.timeoutMs = config.timeoutMs || 15000;
    this.isConfigured = Boolean(
      config.enabled ||
      this.customGraphRetriever ||
      this.triggerUrl ||
      (process.env.NEO4J_URI && process.env.NEO4J_ENABLED === "true")
    );
  }

  /**
   * Determines if this provider can handle the request.
   * Active when targetContext contains resolved targets or explicit graph modality.
   *
   * @param {Object} params
   * @returns {boolean}
   */
  canHandle(params = {}) {
    return Boolean(
      params.targetContext?.targets?.length ||
      params.filters?.modalities?.includes("graph")
    );
  }

  /**
   * Retrieves graph evidence for person and relationship targets.
   *
   * @param {Object} params
   * @param {Object} params.targetContext - The structured TargetContext (mode, targets, personalizationStrength)
   * @param {string} params.userId - Authenticated user ID
   * @param {string} params.memSpaceId - Active MemSpace ID
   * @param {string} [params.query] - User query string
   * @param {number} [params.limit] - Max candidate count
   * @returns {Promise<GraphRetrievalResult>}
   */
  async retrieve(params = {}) {
    const { targetContext, userId, memSpaceId, query, limit = 8 } = params;

    // 1. If custom GraphRAG retriever is injected (e.g. for testing):
    if (typeof this.customGraphRetriever === "function") {
      try {
        const customResult = await this.customGraphRetriever(params);
        return {
          available: typeof customResult?.available === "boolean" ? customResult.available : true,
          status: customResult?.status || "connected",
          people: Array.isArray(customResult?.people) ? customResult.people : [],
          relationships: Array.isArray(customResult?.relationships) ? customResult.relationships : [],
          events: Array.isArray(customResult?.events) ? customResult.events : [],
          memories: Array.isArray(customResult?.memories) ? customResult.memories : [],
          evidence: Array.isArray(customResult?.evidence) ? customResult.evidence : [],
        };
      } catch (err) {
        console.warn("[GraphRetrievalProvider] Custom graph retriever failed:", err.message);
        return this._getUnconfiguredResult("error", err.message);
      }
    }

    // 2. If unconfigured or missing query/context:
    if (!this.triggerUrl || !query?.trim() || !userId || !memSpaceId) {
      return this._getUnconfiguredResult(
        "not_configured",
        "GraphRAG/Neo4j retrieval layer is not yet configured or query parameters are missing."
      );
    }

    // 3. Call the Python /retrieve/rag microservice
    const endpoint = `${this.triggerUrl.replace(/\/$/, "")}/retrieve/rag`;
    const payload = {
      query: query.trim(),
      user_id: userId.toString(),
      mem_space_id: memSpaceId.toString(),
      limit: Math.max(1, Math.min(20, limit || 8)),
    };

    let rawData;
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.SERVICE_API_KEY ? { "X-Service-Key": process.env.SERVICE_API_KEY } : {}),
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (!response.ok) {
        console.warn(`[GraphRetrievalProvider] Python service returned HTTP ${response.status}`);
        return this._getUnconfiguredResult("error", `HTTP ${response.status}`);
      }

      rawData = await response.json();
    } catch (err) {
      console.warn(`[GraphRetrievalProvider] GraphRAG unavailable: ${err.message}`);
      return this._getUnconfiguredResult("unavailable", err.message);
    }

    if (!rawData || typeof rawData !== "object") {
      console.warn("[GraphRetrievalProvider] Malformed response from /retrieve/rag");
      return this._getUnconfiguredResult("malformed", "Invalid response structure from GraphRAG");
    }

    // 4. Normalize Python GraphRAG output
    return this._normalizeGraphOutput(rawData, targetContext, userId, memSpaceId);
  }

  /**
   * Normalizes raw Python GraphRAG output into the standard contract.
   * Never fabricates evidence.
   * @private
   */
  _normalizeGraphOutput(rawData, targetContext, userId, memSpaceId) {
    const kg = rawData.knowledge_graph_results || {};
    const rawNodes = Array.isArray(kg.nodes) ? kg.nodes : [];
    const rawRels = Array.isArray(kg.relationships) ? kg.relationships : [];
    const rawMedia = Array.isArray(kg.media_results) ? kg.media_results : [];
    const rawImages = Array.isArray(rawData.image_results) ? rawData.image_results : [];

    // Extract Graph Entities
    const peopleMap = new Map();
    const eventMap = new Map();

    for (const node of rawNodes) {
      if (node.type === "Person") {
        peopleMap.set(node.id, { id: node.id, name: node.label, label: node.label });
      } else if (node.type === "Event") {
        eventMap.set(node.id, { id: node.id, title: node.label, label: node.label });
      }
    }

    for (const m of rawMedia) {
      if (Array.isArray(m.people)) {
        for (const p of m.people) {
          if (!peopleMap.has(p)) {
            peopleMap.set(p, { id: p, name: p, label: p });
          }
        }
      }
      if (m.eventTitle && !eventMap.has(m.eventTitle)) {
        eventMap.set(m.eventTitle, { id: m.eventTitle, title: m.eventTitle, label: m.eventTitle });
      }
    }

    const normalizedRelationships = rawRels.map((r) => ({
      source: r.source,
      target: r.target,
      type: r.type,
    }));

    // Group media results by memoryId
    const mediaByMemory = new Map();
    for (const m of rawMedia) {
      const memId = m.memoryId || m.mediaId;
      if (!memId) continue;
      if (!mediaByMemory.has(memId)) {
        mediaByMemory.set(memId, []);
      }
      mediaByMemory.get(memId).push(m);
    }

    // Also link image_results that contain memoryId if present
    for (const img of rawImages) {
      if (img.memoryId && !mediaByMemory.has(img.memoryId)) {
        mediaByMemory.set(img.memoryId, [
          {
            id: img.imageId,
            mediaId: img.imageId,
            memoryId: img.memoryId,
            caption: img.caption,
            score: img.score,
            people: [],
          },
        ]);
      }
    }

    const targets = targetContext?.targets || [];
    const isRelationshipMode = targetContext?.mode === "relationship" && targets.length >= 2;
    const [targetA, targetB] = targets;

    const candidateMemories = [];
    const normalizedEvidence = [];

    for (const [memId, items] of mediaByMemory.entries()) {
      const allPeopleInMem = new Set();
      let hasBothInAnyMedia = false;
      let hasAInMem = false;
      let hasBInMem = false;
      let bestItem = items[0];
      let maxGraphScore = 0;

      for (const item of items) {
        const itemPeople = Array.isArray(item.people) ? item.people : [];
        for (const p of itemPeople) allPeopleInMem.add(p);

        const score = typeof item.graphScore === "number" ? item.graphScore : item.score || 0;
        if (score > maxGraphScore) {
          maxGraphScore = score;
          bestItem = item;
        }

        if (isRelationshipMode) {
          const itemHasA = itemPeople.some((p) => targetMatchesPerson(targetA, p));
          const itemHasB = itemPeople.some((p) => targetMatchesPerson(targetB, p));
          if (itemHasA) hasAInMem = true;
          if (itemHasB) hasBInMem = true;
          if (itemHasA && itemHasB) {
            hasBothInAnyMedia = true;
          }
        } else if (targets.length >= 1) {
          if (itemPeople.some((p) => targetMatchesPerson(targets[0], p))) {
            hasAInMem = true;
          }
        }
      }

      // Check if both targets are present across different media in this memory
      const hasBothInMemory = hasBothInAnyMedia || (hasAInMem && hasBInMem);

      // Build evidence structure matching relevanceScorer expectations
      let relationshipStrength = undefined;
      let presenceScore = undefined;

      if (isRelationshipMode) {
        if (hasBothInAnyMedia) {
          relationshipStrength = 0.95;
        } else if (hasBothInMemory) {
          relationshipStrength = 0.85;
        } else if (hasAInMem || hasBInMem) {
          relationshipStrength = 0.30;
        }
      } else if (targets.length >= 1 && hasAInMem) {
        presenceScore = 1.0;
      }

      // Only push evidence if real graph signal exists for this memory
      if (relationshipStrength !== undefined || presenceScore !== undefined || maxGraphScore > 0) {
        normalizedEvidence.push({
          memoryId: memId,
          ...(relationshipStrength !== undefined ? { relationshipStrength } : {}),
          ...(presenceScore !== undefined ? { presenceScore } : {}),
          evidence: {
            people: Array.from(allPeopleInMem),
            graphScore: maxGraphScore,
            bothInSameMedia: hasBothInAnyMedia,
            bothInSameMemory: hasBothInMemory,
            eventTitle: bestItem.eventTitle || "",
          },
        });
      }

      // Build candidate memory representation for candidate fusion
      const isMongoFallback = bestItem.source === "mongo_fallback";
      const labelPrefix = isMongoFallback ? "Document Match" : "Knowledge Graph Match";
      const matchType = isMongoFallback ? "mongo_fallback" : "graph_traversal";

      candidateMemories.push({
        sourceType: "memory",
        id: memId,
        memoryId: memId,
        mediaId: bestItem.mediaId || bestItem.id,
        userId: userId?.toString(),
        memSpaceId: memSpaceId?.toString(),
        memoryTitle: bestItem.eventTitle || (isMongoFallback ? "Document Memory" : "Knowledge Graph Memory"),
        title: bestItem.eventTitle || (isMongoFallback ? "Document Memory" : "Knowledge Graph Memory"),
        snippet: bestItem.caption
          ? `${labelPrefix}: ${bestItem.caption}`
          : `${labelPrefix}: ${bestItem.eventTitle || "Memory"}`,
        location: bestItem.location || undefined,
        tags: bestItem.tags || [],
        peopleIds: Array.from(allPeopleInMem),
        personNames: Array.from(allPeopleInMem),
        bothInSameMedia: hasBothInAnyMedia,
        bothInSameMemory: hasBothInMemory,
        score: hasBothInAnyMedia ? 0.98 : hasBothInMemory ? 0.92 : 0.85,
        matchType: matchType,
      });
    }

    return {
      available: true,
      status: "ok",
      people: Array.from(peopleMap.values()),
      relationships: normalizedRelationships,
      events: Array.from(eventMap.values()),
      memories: candidateMemories,
      evidence: normalizedEvidence,
    };
  }

  /**
   * Clean unconfigured output structure conforming to contract.
   * @private
   */
  _getUnconfiguredResult(status, message) {
    return {
      available: false,
      status,
      message,
      people: [],
      relationships: [],
      events: [],
      memories: [],
      evidence: [],
    };
  }
}

export default GraphRetrievalProvider;
