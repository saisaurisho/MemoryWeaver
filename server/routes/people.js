import express from "express";
import mongoose from "mongoose";
import Person from "../models/Person.js";
import FaceCluster from "../models/FaceCluster.js";
import { protect } from "../middleware/auth.js";
import {
  buildFaceClustersForMemSpace,
  identifyFaceCluster,
  toggleIgnoreFaceCluster,
} from "../utils/faceClusters.js";
import { triggerCeleryTask } from "../services/celeryClient.js";
import { sanitizeErrorMessage } from "../middleware/errorHandler.js";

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
    const people = await Person.find(query).lean();

    const clusterQuery = { userId };
    if (memSpaceId) {
      clusterQuery.memSpaceId = memSpaceId;
    }
    const clusters = await FaceCluster.find(clusterQuery).lean();
    const clustersByPersonId = new Map();
    for (const c of clusters) {
      if (!c.personId) continue;
      const list = clustersByPersonId.get(c.personId) || [];
      list.push(c);
      clustersByPersonId.set(c.personId, list);
    }

    const enhancedPeople = people.map((p) => {
      const pClusters = clustersByPersonId.get(p.key) || [];
      const clusterMemIds = pClusters.flatMap((c) => c.memoryIds || []);
      const clusterMediaIds = pClusters.flatMap((c) => c.mediaIds || []);
      const faceCount = pClusters.reduce((sum, c) => sum + (c.faceCount || (c.occurrences?.length || 0)), 0);
      const mergedMems = [...new Set([...(p.sharedMemories || []), ...clusterMemIds])];

      return {
        ...p,
        sharedMemories: mergedMems,
        sharedMemoriesCount: mergedMems.length,
        faceCount,
        photosCount: clusterMediaIds.length > 0 ? [...new Set(clusterMediaIds)].length : faceCount,
      };
    });

    return res.json(enhancedPeople);
  } catch (error) {
    console.error("Error fetching people:", error);
    res.status(500).json({ message: sanitizeErrorMessage(error, "Failed to retrieve people") });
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
    console.error("Error fetching face clusters:", error);
    return res.status(error.status || 500).json({ message: sanitizeErrorMessage(error, "Failed to retrieve face clusters") });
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
    const isObjectId = mongoose.Types.ObjectId.isValid(key);
    const keyFilter = isObjectId ? { $or: [{ key }, { _id: key }] } : { key };

    const query = {
      userId,
      ...keyFilter,
    };
    if (memSpaceId) {
      query.memSpaceId = memSpaceId;
    }

    let person = await Person.findOne(query);
    if (!person && memSpaceId) {
      // Fallback: search across user's people without memSpaceId restriction
      person = await Person.findOne({ userId, ...keyFilter });
    }

    if (!person) {
      return res.status(404).json({ message: "Person not found" });
    }

    // Find all face clusters associated with this person to ensure statistics & memories are fully synchronized
    const targetMemSpaceId = person.memSpaceId || memSpaceId;
    const clusterQuery = {
      userId,
      personId: person.key,
    };
    if (targetMemSpaceId) {
      clusterQuery.memSpaceId = targetMemSpaceId;
    }
    const clusters = await FaceCluster.find(clusterQuery).lean();

    const clusterMemoryIds = clusters.flatMap((c) => c.memoryIds || []);
    const clusterMediaIds = clusters.flatMap((c) => c.mediaIds || []);
    const totalFaceAppearances = clusters.reduce(
      (sum, c) => sum + (c.faceCount || (c.occurrences?.length || 0)),
      0
    );

    const mergedMemoryIds = [...new Set([...(person.sharedMemories || []), ...clusterMemoryIds])];

    // If new memories were found from clusters, persist them to person.sharedMemories
    if (mergedMemoryIds.length > (person.sharedMemories || []).length) {
      await Person.updateOne({ _id: person._id }, { $set: { sharedMemories: mergedMemoryIds } });
      person.sharedMemories = mergedMemoryIds;
    }

    const personObj = person.toObject ? person.toObject() : { ...person };
    personObj.sharedMemories = mergedMemoryIds;
    personObj.sharedMemoriesCount = mergedMemoryIds.length;
    personObj.faceCount = totalFaceAppearances;
    personObj.photosCount = clusterMediaIds.length > 0 ? [...new Set(clusterMediaIds)].length : totalFaceAppearances;

    return res.json(personObj);
  } catch (error) {
    console.error("Error fetching person details:", error);
    res.status(500).json({ message: sanitizeErrorMessage(error, "Failed to retrieve person details") });
  }
});

export default router;
