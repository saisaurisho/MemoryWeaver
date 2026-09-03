import express from "express";
import { protect } from "../middleware/auth.js";
import { getLLMStatus } from "../services/llmProvider.js";

const router = express.Router();

router.get("/llm", protect, (req, res) => {
  try {
    return res.json(getLLMStatus());
  } catch {
    return res.status(503).json({ message: "LLM provider is not configured" });
  }
});

export default router;
