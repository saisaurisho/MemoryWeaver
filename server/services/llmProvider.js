const DEFAULT_OLLAMA_BASE_URL = "http://localhost:11434";
const DEFAULT_LOCAL_MODEL = "gpt-oss:20b";
const REQUEST_TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS || 300000);

export function selectedProvider() {
  const provider = (process.env.LLM_PROVIDER || "local").trim().toLowerCase();
  if (!["openai", "local"].includes(provider)) {
    throw new Error("Unsupported LLM_PROVIDER. Use openai or local.");
  }
  return provider;
}

export function requireConfig(provider = selectedProvider()) {
  if (provider === "openai") {
    if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not configured");
    const model = process.env.OPENAI_CHAT_MODEL || "gpt-4o-mini";
    return { provider, model };
  }
  const model = process.env.LOCAL_LLM_MODEL || DEFAULT_LOCAL_MODEL;
  return {
    provider,
    model,
    baseUrl: (process.env.LOCAL_LLM_BASE_URL || DEFAULT_OLLAMA_BASE_URL).replace(/\/$/, "")
  };
}

export function getLLMStatus() {
  const provider = selectedProvider();
  const config = requireConfig(provider);
  return { provider: config.provider, model: config.model };
}

async function generateWithOpenAI(config, messages, temperature, maxTokens) {
  const { default: OpenAI } = await import("openai");
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: REQUEST_TIMEOUT_MS });
  const response = await client.chat.completions.create({ model: config.model, messages, temperature, ...(maxTokens ? { max_tokens: maxTokens } : {}) });
  return response.choices?.[0]?.message?.content?.trim();
}

async function generateWithOllama(config, messages, temperature, maxTokens) {
  let modelName = config.model;

  // Verify / auto-discover available local model if default model is not found
  try {
    const tagsRes = await fetch(`${config.baseUrl}/api/tags`, { signal: AbortSignal.timeout(3000) });
    if (tagsRes.ok) {
      const tagsData = await tagsRes.json();
      const availableModels = (tagsData.models || []).map(m => m.name || m.model);
      if (availableModels.length > 0 && !availableModels.includes(modelName)) {
        console.warn(`[llmProvider] Model '${modelName}' not found in Ollama. Auto-selecting '${availableModels[0]}'`);
        modelName = availableModels[0];
      }
    }
  } catch {
    // If /api/tags fails, attempt request with specified model
  }

  const response = await fetch(`${config.baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: modelName, messages, stream: false, options: { temperature, ...(maxTokens ? { num_predict: maxTokens } : {}) } }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Local LLM request failed with HTTP ${response.status}`);
  const payload = await response.json();
  return payload.message?.content?.trim();
}


export async function generateText({ systemPrompt, userPrompt, context = "", temperature = 0.1, maxTokens } = {}) {
  if (!systemPrompt || !userPrompt) throw new Error("LLM generation requires systemPrompt and userPrompt");
  const provider = selectedProvider();
  const config = requireConfig(provider);
  const messages = [
    { role: "system", content: systemPrompt },
    { role: "user", content: context ? `${userPrompt}\n\nDocument context:\n${context}` : userPrompt },
  ];
  const answer = provider === "openai" ? await generateWithOpenAI(config, messages, temperature, maxTokens) : await generateWithOllama(config, messages, temperature, maxTokens);
  if (!answer) throw new Error("LLM provider returned an empty response");
  return { text: answer, provider: config.provider, model: config.model };
}

export async function generateGroundedAnswer(question, context) {
  const result = await generateText({
    systemPrompt: "Answer using only the supplied document context in 2-3 sentences. Do not invent facts or citations. If the context does not answer the question, say that the documents do not contain enough information. Keep the answer concise and useful. Do not include source labels or citation metadata in your answer; the application attaches those from retrieval results.",
    userPrompt: `Question:\n${question}`,
    context,
    temperature: 0.1,
    maxTokens: 150,
  });
  return result.text;
}

/**
 * Rewrite a raw user question into a cleaner retrieval query.
 *
 * Rules (mirrors prompt_refiner.py exactly):
 *  - Preserve every detail the user actually mentioned
 *  - Do NOT invent dates, people, places, events or emotions
 *  - Return only the refined query — no explanations, no metadata
 *
 * On any error (provider unavailable, timeout, empty response) this
 * function returns the original rawQuestion so the Ask pipeline
 * continues normally. Refinement failure must NEVER make Ask unusable.
 *
 * @param {string} rawQuestion - The user's original question.
 * @returns {Promise<string>}  - Refined retrieval query, or rawQuestion on failure.
 */
export async function refineQuery(rawQuestion) {
  if (!rawQuestion?.trim()) return rawQuestion;
  try {
    const result = await generateText({
      systemPrompt: `You are a query refinement assistant for a personal memory retrieval system.

The user will provide a request about their personal photos, videos, memories, or documents.

Your task is to rewrite the request into ONE clear and descriptive search query that can be used to retrieve relevant content from a memory database.

Rules:
1. Preserve every important detail explicitly mentioned by the user.
2. Include people, locations, events, activities, time, emotions, objects, and visual scenes when they are actually mentioned.
3. Do NOT invent dates, events, people, emotions, activities, or other details.
4. Do NOT use placeholders such as [insert date].
5. Do NOT add information that is not present in the user's request.
6. Do NOT explain your answer.
7. Return ONLY the refined search query as plain text.`,
      userPrompt: rawQuestion,
      temperature: 0.1,
      maxTokens: 120,
    });
    const refined = result.text?.trim();
    return refined || rawQuestion;
  } catch (err) {
    console.warn("[llmProvider] refineQuery failed, using raw question:", err.message || err);
    return rawQuestion;
  }
}
