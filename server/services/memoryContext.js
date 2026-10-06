const DEFAULT_MAX_CHARS = 16000;

/**
 * Builds the canonical unified context string for the LLM and formats authoritative
 * sources for the API response.
 *
 * Delineates:
 * - Document Semantic Chunks: [DOC:docId:chunkIdx]
 * - Memory Structured Records: [MEM:memId]
 */
export function buildUnifiedContext(results = [], options = {}) {
  const maxChars = Number(options.maxChars || process.env.MEMORY_CONTEXT_MAX_CHARS || DEFAULT_MAX_CHARS);

  if (!results.length) {
    return {
      context: "",
      sources: [],
      hasContext: false,
      characterCount: 0,
    };
  }

  const documentSections = [];
  const imageSections = [];
  const memorySections = [];
  const sources = [];
  let currentChars = 0;

  for (const item of results) {
    if (!item.snippet) continue;

    if (item.sourceType === "document") {
      const pageInfo = item.pageStart === item.pageEnd ? `p. ${item.pageStart}` : `pp. ${item.pageStart}-${item.pageEnd}`;
      const citationTag = `[DOC:${item.documentId}:${item.chunkIndex}]`;
      const block = `${citationTag} Document: "${item.documentName}" (${pageInfo}, chunk ${item.chunkIndex})\n${item.snippet}`;

      if (currentChars + block.length > maxChars) continue;
      currentChars += block.length;
      documentSections.push(block);

      sources.push({
        type: "document",
        citationId: citationTag,
        documentId: item.documentId,
        documentName: item.documentName,
        memoryId: item.memoryId || undefined,
        pageStart: item.pageStart,
        pageEnd: item.pageEnd,
        chunkIndex: item.chunkIndex,
        matchType: item.matchType,
        score: item.score,
        category: item.category,
        sourceCategory: item.category,
        evidence: item.evidence,
        snippet: item.snippet,
      });
    } else if (item.sourceType === "image") {
      const citationTag = `[IMG:${item.imageId || item.id}]`;
      const block = `${citationTag} Image from memory:\n${item.snippet}`;

      if (currentChars + block.length > maxChars) continue;
      currentChars += block.length;
      imageSections.push(block);

      sources.push({
        type: "image",
        citationId: citationTag,
        imageId: item.imageId,
        imageUrl: item.imageUrl,
        memoryId: item.memoryId || undefined,
        matchType: item.matchType,
        score: item.score,
        category: item.category,
        sourceCategory: item.category,
        evidence: item.evidence,
        snippet: item.snippet,
        caption: item.caption,
      });
    } else if (item.sourceType === "memory") {
      const citationTag = `[MEM:${item.memoryId}]`;
      const block = `${citationTag} ${item.snippet}`;

      if (currentChars + block.length > maxChars) continue;
      currentChars += block.length;
      memorySections.push(block);

      sources.push({
        type: "memory",
        citationId: citationTag,
        memoryId: item.memoryId,
        title: item.memoryTitle,
        date: item.date,
        location: item.location,
        matchType: item.matchType,
        score: item.score,
        category: item.category,
        sourceCategory: item.category,
        evidence: item.evidence,
        snippet: item.snippet,
        coverImage: item.coverImage,
      });
    }
  }

  const parts = [];
  if (documentSections.length > 0) {
    parts.push("=== DOCUMENT CONTEXT (Dense Semantic Retrieval from Milvus) ===");
    parts.push(documentSections.join("\n\n"));
  }
  if (imageSections.length > 0) {
    parts.push("=== IMAGE CONTEXT (Semantic Image Retrieval from MongoDB Atlas) ===");
    parts.push(imageSections.join("\n\n"));
  }
  if (memorySections.length > 0) {
    parts.push("=== MEMORY RECORDS (Structured Library Data from MongoDB) ===");
    parts.push(memorySections.join("\n\n"));
  }

  const context = parts.join("\n\n");

  return {
    context,
    sources,
    hasContext: sources.length > 0,
    characterCount: context.length,
  };
}

export default buildUnifiedContext;
