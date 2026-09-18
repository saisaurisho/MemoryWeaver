const DEFAULT_OLLAMA_BASE_URL = "http://localhost:11434";
const REQUEST_TIMEOUT_MS = 120000;

function selectedProvider() {
  const provider = (process.env.LLM_PROVIDER || "openai").trim().toLowerCase();
  if (!["openai", "local"].includes(provider)) throw new Error("Unsupported LLM_PROVIDER. Use openai or local.");
  return provider;
}

function requireConfig(provider) {
  if (provider === "openai") {
    if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not configured");
    if (!process.env.OPENAI_CHAT_MODEL) throw new Error("OPENAI_CHAT_MODEL is not configured");
    return { provider, model: process.env.OPENAI_CHAT_MODEL };
  }
  if (!process.env.LOCAL_LLM_MODEL) throw new Error("LOCAL_LLM_MODEL is not configured");
  return { provider, model: process.env.LOCAL_LLM_MODEL, baseUrl: (process.env.LOCAL_LLM_BASE_URL || DEFAULT_OLLAMA_BASE_URL).replace(/\/$/, "") };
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
  const response = await fetch(`${config.baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: config.model, messages, stream: false, options: { temperature, ...(maxTokens ? { num_predict: maxTokens } : {}) } }),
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
    systemPrompt: "Answer using only the supplied document context. Do not invent facts or citations. If the context does not answer the question, say that the documents do not contain enough information. Keep the answer concise and useful. Do not include source labels or citation metadata in your answer; the application attaches those from retrieval results.",
    userPrompt: `Question:\n${question}`,
    context,
    temperature: 0.1,
  });
  return result.text;
}
