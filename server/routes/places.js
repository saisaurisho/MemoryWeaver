import express from "express";
import Place from "../models/Place.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

// @desc    Get all places for a user
// @route   GET /api/places
// @access  Private
router.get("/", protect, async (req, res) => {
  const userId = req.user._id.toString();

  try {
    const places = await Place.find({ userId });
    return res.json(places);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Get place details by key/id
// @route   GET /api/places/:key
// @access  Private
router.get("/:key", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { key } = req.params;

  try {
    const place = await Place.findOne({ key, userId });
    if (!place) {
      return res.status(404).json({ message: "Place not found" });
    }
    return res.json(place);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
