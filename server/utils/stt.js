/**
 * Speech-to-Text (STT) provider abstraction.
 *
 * This module is the single integration point for audio transcription.
 * To swap providers, change only this file and the corresponding .env key.
 *
 * Current provider: OpenAI Whisper (api.openai.com)
 *
 * Required environment variable:
 *   OPENAI_API_KEY=sk-…
 *
 * If the key is not set, every transcription request will throw with a
 * clear error rather than silently failing.
 *
 * Future providers can be plugged in by following the same interface:
 *
 *   transcribeAudio(opts) → Promise<{ transcript, language?, duration? }>
 */

import { Readable } from "stream";

// ── OpenAI Whisper via the official Node.js SDK ──────────────────────────────
// We import lazily so the module loads even when the SDK is not installed yet
// (e.g. a dev who hasn't run npm install).  A helpful error is thrown instead.

async function getOpenAIClient() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    const err = new Error(
      "OPENAI_API_KEY is not set in the server .env file. " +
      "Add it to enable voice transcription."
    );
    err.status = 401;
    throw err;
  }

  let OpenAI;
  try {
    ({ default: OpenAI } = await import("openai"));
  } catch {
    const err = new Error(
      'The "openai" npm package is not installed. ' +
      'Run: npm install openai  inside the server/ directory.'
    );
    err.status = 500;
    throw err;
  }

  return new OpenAI({ apiKey });
}

/**
 * Transcribe an audio buffer using the configured STT provider.
 *
 * @param {object} opts
 * @param {Buffer} opts.buffer        - Raw audio data
 * @param {string} opts.mimetype      - MIME type, e.g. "audio/webm"
 * @param {string} opts.originalname  - Filename including extension, e.g. "recording.webm"
 * @param {string} [opts.language]    - BCP-47 language tag, e.g. "en"
 *
 * @returns {Promise<{ transcript: string, language: string|null, duration: number|null }>}
 */
export async function transcribeAudio({ buffer, mimetype, originalname, language = "en" }) {
  // ── Choose provider ────────────────────────────────────────────────────────
  // Currently only OpenAI Whisper is supported.
  // When additional providers are needed, add a switch here based on
  // process.env.STT_PROVIDER ("openai" | "deepgram" | "google" | …).
  return transcribeWithWhisper({ buffer, mimetype, originalname, language });
}


// ─── OpenAI Whisper ─────────────────────────────────────────────────────────

/**
 * Whisper accepts a File-like object.  The openai Node SDK expects a Blob
 * or an object with { name, type, stream() } when running in Node 18+.
 * We wrap the Buffer in a ReadStream so it works across Node versions.
 */
async function transcribeWithWhisper({ buffer, mimetype, originalname, language }) {
  const openai = await getOpenAIClient();

  // Whisper resolves the audio format from the filename extension.
  // Browsers typically produce audio/webm, audio/ogg, or audio/mp4.
  // We keep the extension as-is from the upload.
  const filename = originalname || `recording.webm`;

  // The SDK accepts a ReadableStream wrapped in a File-like shim.
  const readable = Readable.from(buffer);
  readable.path   = filename;   // multer-compatible shim the SDK reads

  const response = await openai.audio.transcriptions.create({
    file:            readable,
    model:           "whisper-1",
    language:        language,      // omitting lets Whisper auto-detect
    response_format: "verbose_json", // includes duration + detected language
  });

  return {
    transcript: response.text?.trim() ?? "",
    language:   response.language  ?? null,
    duration:   response.duration  ?? null,
  };
}
