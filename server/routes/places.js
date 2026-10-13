import express from "express";
import Place from "../models/Place.js";
import { protect } from "../middleware/auth.js";
import { sanitizeErrorMessage } from "../middleware/errorHandler.js";

const router = express.Router();

// @desc    Get all places for a user
// @route   GET /api/places
// @access  Private
router.get("/", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { memSpaceId } = req.query;

  try {
    const query = { userId };
    if (memSpaceId) {
      query.memSpaceId = memSpaceId;
    }
    const places = await Place.find(query);
    return res.json(places || []);
  } catch (error) {
    console.error("Error fetching places:", error);
    res.status(500).json({ message: sanitizeErrorMessage(error, "Failed to retrieve places") });
  }
});

// @desc    Get place details by key/id
// @route   GET /api/places/:key
// @access  Private
router.get("/:key", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { key } = req.params;
  const { memSpaceId } = req.query;

  try {
    const query = { key, userId };
    if (memSpaceId) {
      query.memSpaceId = memSpaceId;
    }
    const place = await Place.findOne(query);
    if (!place) {
      return res.status(404).json({ message: "Place not found" });
    }
    return res.json(place);
  } catch (error) {
    console.error("Error fetching place details:", error);
    res.status(500).json({ message: sanitizeErrorMessage(error, "Failed to retrieve place details") });
  }
});

export default router;
