import express from "express";
import Person from "../models/Person.js";
import { protect } from "../middleware/auth.js";
import {
  buildFaceClustersForMemSpace,
  identifyFaceCluster,
  toggleIgnoreFaceCluster,
} from "../utils/faceClusters.js";
import { triggerCeleryTask } from "../services/celeryClient.js";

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

// @desc    Get AI-derived face clusters for a memspace
// @route   GET /api/people/faces
// @access  Private
router.get("/faces", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { memSpaceId } = req.query;

  if (!memSpaceId) {
    return res.status(400).json({ message: "memSpaceId is required" });
  }

  try {
    const clusters = await buildFaceClustersForMemSpace({ userId, memSpaceId });
    const active = clusters.filter((c) => !c.isIgnored);
    return res.json({
      clusters,
      counts: {
        total: active.length,
        identified: active.filter((cluster) => cluster.personId).length,
        unidentified: active.filter((cluster) => !cluster.personId).length,
        ignored: clusters.filter((cluster) => cluster.isIgnored).length,
      },
    });
  } catch (error) {
    return res.status(error.status || 500).json({ message: error.message });
  }
});

// @desc    Ignore or unignore a face cluster
// @route   POST /api/people/faces/:clusterId/ignore
// @access  Private
router.post("/faces/:clusterId/ignore", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { clusterId } = req.params;
  const { memSpaceId } = req.query;
  const { isIgnored = true } = req.body || {};

  if (!memSpaceId) {
    return res.status(400).json({ message: "memSpaceId is required" });
  }

  try {
    const result = await toggleIgnoreFaceCluster({
      userId,
      memSpaceId,
      clusterId,
      isIgnored,
    });
    return res.json(result);
  } catch (error) {
    return res.status(error.status || 500).json({ message: error.message });
  }
});

// @desc    Identify a face cluster as a person
// @route   POST /api/people/faces/:clusterId/identify
// @access  Private
router.post("/faces/:clusterId/identify", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { clusterId } = req.params;
  const { memSpaceId } = req.query;
  const { name, relationship, notes } = req.body || {};

  if (!memSpaceId) {
    return res.status(400).json({ message: "memSpaceId is required" });
  }

  try {
    const result = await identifyFaceCluster({
      userId,
      memSpaceId,
      clusterId,
      name,
      relationship,
      notes,
    });

    // Fire-and-forget graph resync for every Memory this face cluster
    // touches (audit case 3 - previously nothing triggered this at all,
    // so identifying/re-identifying a face never updated Neo4j's
    // APPEARS_IN/FEATURED_IN edges until some unrelated future upload
    // happened to that same Memory). Reuses the existing
    // sync_memory_graph task - no new sync logic, just a trigger for it.
    // Never blocks or fails the response.
    const affectedMemoryIds = [...new Set(result?.cluster?.memoryIds || [])];
    for (const memoryId of affectedMemoryIds) {
      triggerCeleryTask("sync_memory_graph", [memoryId, userId, memSpaceId]).catch((err) => {
        console.warn(`[Graph Cleanup] Failed to enqueue graph resync for memory ${memoryId}:`, err.message);
      });
    }

    return res.json(result);
  } catch (error) {
    return res.status(error.status || 500).json({ message: error.message });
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
