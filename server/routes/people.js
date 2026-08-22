import express from "express";
import Person from "../models/Person.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

// @desc    Get all people for a user
// @route   GET /api/people
// @access  Private
router.get("/", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { memSpaceId } = req.query;

  try {
    const query = { userId };
    if (memSpaceId) {
      query.memSpaceId = memSpaceId;
    }
    const people = await Person.find(query);
    return res.json(people);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Get person details by key/id
// @route   GET /api/people/:key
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
    const person = await Person.findOne(query);
    if (!person) {
      return res.status(404).json({ message: "Person not found" });
    }
    return res.json(person);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
