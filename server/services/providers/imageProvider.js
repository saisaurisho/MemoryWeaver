/**
 * ImageRetrievalProvider
 *
 * Performs semantic image retrieval via MongoDB Atlas $vectorSearch.
 * The query is embedded using OpenCLIP ViT-B-32 (laion2b_s34b_b79k) — the
 * same model used at ingestion — ensuring the image and query live in the
 * same 512-D vector space.
 *
 * This provider calls the Python trigger service which handles:
 *   refined_query → OpenCLIP text embedding → Atlas $vectorSearch → results
 *
 * Retrieval is strictly scoped to (userId, memSpaceId).
 *
 * Never mixes vector spaces with the document retrieval provider:
 *   Documents : MiniLM 384D → Milvus Lite
 *   Images    : OpenCLIP 512D → MongoDB Atlas
 */
export class ImageRetrievalProvider {
  constructor(triggerUrl = process.env.PYTHON_TRIGGER_URL || "http://127.0.0.1:6001") {
    this.name = "ImageRetrievalProvider";
    this.triggerUrl = triggerUrl;
  }

  canHandle(params) {
    // Disable when query is scoped to a specific document
    if (params.filters?.documentId) return false;
    if (!params.filters?.modalities) return true;
    return params.filters.modalities.includes("image");
  }

  async retrieve(params) {
    const { userId, memSpaceId, query, limit = 5 } = params;
    if (!query?.trim() || !userId || !memSpaceId) return [];

    let rawResults = [];
    try {
      const response = await fetch(`${this.triggerUrl}/retrieve/images`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.SERVICE_API_KEY
            ? { "X-Service-Key": process.env.SERVICE_API_KEY }
            : {}),
        },
        body: JSON.stringify({
          query: query.trim(),
          user_id: userId.toString(),
          mem_space_id: memSpaceId.toString(),
          limit: Math.max(1, Math.min(10, limit)),
        }),
        signal: AbortSignal.timeout(30000),
      });

      if (!response.ok) {
        console.warn(`[ImageRetrievalProvider] Python service returned HTTP ${response.status}`);
        return [];
      }

      const data = await response.json();
      rawResults = data.results || [];
    } catch (error) {
      console.warn(`[ImageRetrievalProvider] Service unavailable:`, error.message);
      return [];
    }

    if (!rawResults.length) return [];

    return rawResults.map((r) => {
      // Build a human-readable snippet from what was actually persisted
      const parts = [];
      const caption = r.caption?.caption || r.caption;
      if (caption) parts.push(`Caption: ${caption}`);

      const objects = r.objects?.objects?.map((o) => o.name).filter(Boolean);
      if (objects?.length) parts.push(`Objects: ${objects.join(", ")}`);

      const emotions = r.emotions?.emotions?.map((e) => e.emotion).filter(Boolean);
      if (emotions?.length) parts.push(`Emotions: ${emotions.join(", ")}`);

      const ocrText = r.ocr?.text || r.ocr?.raw_text;
      if (ocrText) parts.push(`Text in image: ${ocrText}`);

      const aestheticScore = r.aesthetic?.score;
      if (typeof aestheticScore === "number") parts.push(`Aesthetic score: ${aestheticScore}`);

      const snippet =
        parts.length > 0 ? parts.join("\n") : "Image from your memories.";

      return {
        sourceType: "image",
        id: r.imageId || r.url,
        userId: userId.toString(),
        memSpaceId: memSpaceId.toString(),
        memoryId: r.memoryId || "",
        imageId: r.imageId,
        imageUrl: r.url,
        snippet,
        score: typeof r.score === "number" ? r.score : 0,
        matchType: "semantic_vector",
      };
    });
  }
}

export default ImageRetrievalProvider;
