import express from "express";
import { protect } from "../middleware/auth.js";
import { upload } from "../middleware/upload.js";
import { transcribeAudio } from "../utils/stt.js";

const router = express.Router();

/**
 * @desc    Transcribe a recorded audio file to text via the configured STT provider.
 * @route   POST /api/voice/transcribe
 * @access  Private
 *
 * Accepts:  multipart/form-data
 *   audio   — audio file (webm, wav, mp3, ogg, m4a …)
 *   lang    — optional BCP-47 language tag, defaults to "en"
 *
 * Returns:
 *   { transcript: string, language: string, duration: number|null }
 */
router.post(
  "/transcribe",
  protect,
  upload.single("audio"),
  async (req, res) => {
    try {
      // ── Validation ──────────────────────────────────────────────────────
      if (!req.file) {
        return res.status(400).json({
          message: "No audio file received. Send a file as the 'audio' field.",
        });
      }

      const maxBytes = 25 * 1024 * 1024; // Whisper limit is 25 MB
      if (req.file.size > maxBytes) {
        return res.status(413).json({
          message: "Audio file exceeds the 25 MB limit.",
        });
      }

      const lang = (req.body.lang || "en").slice(0, 8); // basic sanitisation

      // ── Transcription ────────────────────────────────────────────────────
      const result = await transcribeAudio({
        buffer:       req.file.buffer,
        mimetype:     req.file.mimetype,
        originalname: req.file.originalname,
        language:     lang,
      });

      return res.json({
        transcript: result.transcript,
        language:   result.language || lang,
        duration:   result.duration  || null,
      });

    } catch (err) {
      console.error("[voice/transcribe] error:", err.message || err);

      // Surface provider-specific errors helpfully without leaking secrets
      const status = err.status || err.statusCode || 500;
      const message =
        status === 401 ? "STT API key is missing or invalid." :
        status === 413 ? "Audio file is too large for the STT service." :
        status === 429 ? "STT service rate limit reached. Please try again shortly." :
        "Transcription failed. Please try again.";

      return res.status(status < 500 ? status : 500).json({ message });
    }
  }
);

export default router;
