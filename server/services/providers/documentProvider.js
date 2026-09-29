import Document from "../../models/Document.js";
import Memory from "../../models/Memory.js";

/**
 * DocumentRetrievalProvider
 * Queries the Milvus Lite vector store (via Python microservice) for dense semantic vector search
 * on document_chunks. Enforces MongoDB parent verification to guarantee provenance.
 */
export class DocumentRetrievalProvider {
  constructor(triggerUrl = process.env.PYTHON_TRIGGER_URL || "http://127.0.0.1:6001") {
    this.name = "DocumentRetrievalProvider";
    this.triggerUrl = triggerUrl;
  }

  canHandle(params) {
    // Can handle if no modalities specified or if "document" is included in modalities
    if (!params.filters?.modalities) return true;
    return params.filters.modalities.includes("document");
  }

  async retrieve(params) {
    const { userId, memSpaceId, query, filters = {}, limit = 8 } = params;
    if (!query?.trim() || !userId || !memSpaceId) return [];

    const payload = {
      query: query.trim(),
      user_id: userId.toString(),
      mem_space_id: memSpaceId.toString(),
      limit: Math.max(1, Math.min(20, limit)),
    };

    if (filters.documentId) {
      payload.document_id = filters.documentId.toString();
    }

    let rawResults = [];
    try {
      const response = await fetch(`${this.triggerUrl}/retrieve/documents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.SERVICE_API_KEY ? { "X-Service-Key": process.env.SERVICE_API_KEY } : {}),
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30000),
      });

      if (!response.ok) {
        console.warn(`[DocumentRetrievalProvider] Python service returned HTTP ${response.status}`);
        return [];
      }

      const data = await response.json();
      rawResults = data.results || [];
    } catch (error) {
      console.warn(`[DocumentRetrievalProvider] Service unavailable:`, error.message);
      return [];
    }

    if (!rawResults.length) return [];

    // PROVENANCE ENFORCEMENT:
    // Verify each returned document_id actually exists in MongoDB for this user and MemSpace.
    // Discard any orphaned or deleted document vectors.
    const docIds = [...new Set(rawResults.map((r) => r.document_id).filter(Boolean))];
    const validDocs = await Document.find({
      _id: { $in: docIds },
      userId: userId.toString(),
      memSpaceId: memSpaceId.toString(),
    })
      .select("_id name memoryId mediaId")
      .populate("memoryId", "title")
      .lean();

    const validDocMap = new Map(validDocs.map((d) => [d._id.toString(), d]));

    const normalized = [];
    for (const r of rawResults) {
      const doc = validDocMap.get(r.document_id);
      if (!doc) continue; // Discard stale/deleted vector result

      normalized.push({
        sourceType: "document",
        id: `${r.document_id}:${r.chunk_index}`,
        userId: userId.toString(),
        memSpaceId: memSpaceId.toString(),
        memoryId: doc.memoryId?._id?.toString() || doc.memoryId?.toString() || "",
        memoryTitle: doc.memoryId?.title || "",
        documentId: r.document_id,
        documentName: doc.name || r.document_name || "Document",
        mediaId: doc.mediaId || undefined,
        pageStart: r.page_start,
        pageEnd: r.page_end,
        chunkIndex: r.chunk_index,
        snippet: r.text,
        score: typeof r.score === "number" ? r.score : 0,
        matchType: "semantic_vector", // Explicit: dense vector search from Milvus Lite
      });
    }

    return normalized;
  }
}

export default DocumentRetrievalProvider;
