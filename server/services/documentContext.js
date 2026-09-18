const DEFAULT_TOP_K = 8;
const DEFAULT_MAX_CHARS = 16000;

export function buildDocumentContext(results, options = {}) {
  const topK = Number(options.topK || process.env.DOCUMENT_CONTEXT_TOP_K || DEFAULT_TOP_K);
  const maxChars = Number(options.maxChars || process.env.DOCUMENT_CONTEXT_MAX_CHARS || DEFAULT_MAX_CHARS);
  const selected = [];
  const seen = new Set();
  let characterCount = 0;

  for (const result of results || []) {
    const key = `${result.document_id}:${result.chunk_index}`;
    if (seen.has(key) || !result.text) continue;
    if (selected.length >= topK) break;
    if (characterCount + result.text.length > maxChars) continue;
    seen.add(key);
    selected.push(result);
    characterCount += result.text.length;
  }

  const context = selected.map((result, index) => {
    const page = result.page_start === result.page_end ? `p. ${result.page_start}` : `pp. ${result.page_start}-${result.page_end}`;
    return `[S${index + 1}] ${result.document_name} (${page}, chunk ${result.chunk_index})\n${result.text}`;
  }).join("\n\n");

  const sources = selected.map((result) => ({
    documentId: result.document_id,
    documentName: result.document_name,
    pageStart: result.page_start,
    pageEnd: result.page_end,
    chunkIndex: result.chunk_index,
    source: result.source,
  }));

  return { context, sources, chunks: selected };
}
