import Person from "../../models/Person.js";
import Memory from "../../models/Memory.js";
import FaceCluster from "../../models/FaceCluster.js";
import ImageMetadata from "../../models/ImageMetadata.js";
import { TargetMode } from "../targetContext.js";

/**
 * EntityRetrievalProvider
 * Resolves Person entities and target-oriented queries using authoritative MongoDB relationships
 * (Person.sharedMemories, Memory.peopleIds, FaceCluster occurrences, and ImageMetadata).
 * Supports both backwards-compatible text matching and structured TargetContext retrieval.
 */
export class EntityRetrievalProvider {
  constructor() {
    this.name = "EntityRetrievalProvider";
  }

  canHandle(params) {
    if (params.filters?.documentId) return false;
    if (!params.filters?.modalities) return true;
    return params.filters.modalities.includes("memory") || params.filters.modalities.includes("person");
  }

  async retrieve(params) {
    const { userId, memSpaceId, query, limit = 15 } = params;
    if (!userId || !memSpaceId) return [];

    // Check if structured target context is provided
    const targetContext = params.targetContext;
    const explicitTargets = targetContext?.targets || params.targets;

    if (Array.isArray(explicitTargets) && explicitTargets.length > 0) {
      return this._retrieveForTargets({
        userId,
        memSpaceId,
        query,
        targets: explicitTargets,
        mode: targetContext?.mode || params.mode,
        limit,
      });
    }

    // Default legacy path: text-based name matching against Person records
    return this._retrieveByQueryText({ userId, memSpaceId, query, limit });
  }

  /**
   * Target-aware retrieval path for Person & Relationship modes.
   * @private
   */
  async _retrieveForTargets({ userId, memSpaceId, query, targets, mode, limit }) {
    try {
      const targetIds = targets.map((t) => t.personId).filter(Boolean);
      const targetKeys = targets.map((t) => t.key).filter(Boolean);
      const targetNames = targets.map((t) => t.name).filter(Boolean);

      // 1. Fetch matching Person documents to get sharedMemories
      const peopleQuery = {
        userId: userId.toString(),
        memSpaceId: memSpaceId.toString(),
        $or: [
          ...(targetIds.length ? [{ _id: { $in: targetIds } }] : []),
          ...(targetKeys.length ? [{ key: { $in: targetKeys } }] : []),
          ...(targetNames.length ? [{ name: { $in: targetNames } }] : []),
        ],
      };

      const people = await Person.find(peopleQuery)
        .select("_id key name relation sharedMemories")
        .lean();

      // Map target IDs / keys / shared memory IDs
      const allTargetIdentifiers = new Set([...targetIds, ...targetKeys]);
      const memoryIdsFromPeople = new Set();
      const personMemoryMap = new Map(); // targetId -> Set(memoryId)

      for (const p of people) {
        const pId = p._id.toString();
        allTargetIdentifiers.add(pId);
        if (p.key) allTargetIdentifiers.add(p.key);

        const mems = new Set();
        for (const mId of p.sharedMemories || []) {
          const mStr = mId.toString();
          memoryIdsFromPeople.add(mStr);
          mems.add(mStr);
        }
        personMemoryMap.set(pId, mems);
        if (p.key) personMemoryMap.set(p.key, mems);
      }

      // Also index self target if present
      const selfTarget = targets.find((t) => t.isSelf || t.relation === "self");
      if (selfTarget) {
        allTargetIdentifiers.add(selfTarget.personId);
        allTargetIdentifiers.add("me");
        allTargetIdentifiers.add("self");
      }

      // 2. Query FaceClusters for visual face occurrences
      const hasSelf = targets.some((t) => t.isSelf || t.relation === "self");
      const clusterNames = [...targetNames];
      const clusterIds = [...targetIds];
      if (hasSelf) {
        clusterNames.push("Me", "me", "myself");
        clusterIds.push("me", "self");
      }

      const clusterQuery = {
        userId: userId.toString(),
        memSpaceId: memSpaceId.toString(),
        $or: [
          ...(clusterIds.length ? [{ personId: { $in: clusterIds } }] : []),
          ...(clusterNames.length ? [{ personName: { $in: clusterNames } }] : []),
        ],
      };

      const clusters = await FaceCluster.find(clusterQuery)
        .select("personId personName memoryIds mediaIds occurrences")
        .lean();

      const memoryIdsFromClusters = new Set();
      const mediaOccurrencesByMemory = new Map(); // memoryId -> Map(mediaId -> Set(personIds))

      for (const cluster of clusters) {
        for (const mId of cluster.memoryIds || []) {
          memoryIdsFromClusters.add(mId.toString());
        }

        for (const occ of cluster.occurrences || []) {
          if (!occ.memoryId || !occ.imageId) continue;
          const mId = occ.memoryId.toString();
          if (!mediaOccurrencesByMemory.has(mId)) {
            mediaOccurrencesByMemory.set(mId, new Map());
          }
          const mediaMap = mediaOccurrencesByMemory.get(mId);
          if (!mediaMap.has(occ.imageId)) {
            mediaMap.set(occ.imageId, new Set());
          }
          const pSet = mediaMap.get(occ.imageId);
          if (cluster.personId) pSet.add(cluster.personId);
          if (cluster.personName) {
            pSet.add(cluster.personName);
            pSet.add(cluster.personName.toLowerCase());
          }
        }
      }

      // 3. Query candidate Memory documents
      const candidateMemoryIds = new Set([...memoryIdsFromPeople, ...memoryIdsFromClusters]);
      const memoryQuery = {
        userId: userId.toString(),
        memSpaceId: memSpaceId.toString(),
        $or: [
          { peopleIds: { $in: [...allTargetIdentifiers] } },
          ...(candidateMemoryIds.size ? [{ _id: { $in: [...candidateMemoryIds] } }] : []),
        ],
      };

      const memories = await Memory.find(memoryQuery)
        .select("_id title subtitle description location dateFormatted tags timeline peopleIds media coverImage createdAt")
        .sort({ createdAt: -1 })
        .limit(Math.max(1, Math.min(50, limit * 2)))
        .lean();

      if (!memories.length) return [];

      // 4. Retrieve ImageMetadata for aesthetic scores & bounding boxes
      const memoryIdsList = memories.map((m) => m._id.toString());
      let metadataDocs = [];
      try {
        metadataDocs = await ImageMetadata.find({
          userId: userId.toString(),
          memSpaceId: memSpaceId.toString(),
          memoryId: { $in: memoryIdsList },
        })
          .select("memoryId imageId faces aesthetic")
          .lean();
      } catch (err) {
        console.warn("[EntityRetrievalProvider] ImageMetadata fetch error:", err.message);
      }

      const metadataMap = new Map(); // `${memoryId}:${imageId}` -> metadata
      const memoryAesthetics = new Map(); // memoryId -> best aesthetic
      for (const doc of metadataDocs) {
        metadataMap.set(`${doc.memoryId}:${doc.imageId}`, doc);
        if (doc.aesthetic) {
          const currentBest = memoryAesthetics.get(doc.memoryId);
          const score = typeof doc.aesthetic === "number" ? doc.aesthetic : doc.aesthetic?.score;
          if (typeof score === "number" && (!currentBest || score > currentBest)) {
            memoryAesthetics.set(doc.memoryId, score);
          }
        }
      }

      // 5. Structure candidates with target presence and relationship context
      const candidates = [];
      const isRelationshipMode = mode === TargetMode.RELATIONSHIP || targets.length > 1;

      for (const memory of memories) {
        const memId = memory._id.toString();
        const memPeople = new Set((memory.peopleIds || []).map((id) => id.toString()));

        // Also check if person had this memory in sharedMemories
        for (const [pId, sharedSet] of personMemoryMap.entries()) {
          if (sharedSet.has(memId)) memPeople.add(pId);
        }

        // Determine which targets match this memory
        const matchedTargets = targets.filter((t) => {
          return (
            memPeople.has(t.personId) ||
            (t.key && memPeople.has(t.key)) ||
            (t.name && (memory.title || "").includes(t.name))
          );
        });

        const matchedTargetIds = matchedTargets.map((t) => t.personId);

        // Check if both targets are in the same media item
        let bothInSameMedia = false;
        let bestMediaId = null;
        let boxA = null;
        let boxB = null;

        const mediaMap = mediaOccurrencesByMemory.get(memId);
        if (mediaMap && targets.length >= 2) {
          const [tA, tB] = targets;
          for (const [mediaId, personsInMedia] of mediaMap.entries()) {
            const hasA = personsInMedia.has(tA.personId) ||
              (tA.key && personsInMedia.has(tA.key)) ||
              (tA.name && (personsInMedia.has(tA.name) || personsInMedia.has(tA.name.toLowerCase()))) ||
              (tA.isSelf && (personsInMedia.has("me") || personsInMedia.has("Me")));
            const hasB = personsInMedia.has(tB.personId) ||
              (tB.key && personsInMedia.has(tB.key)) ||
              (tB.name && (personsInMedia.has(tB.name) || personsInMedia.has(tB.name.toLowerCase()))) ||
              (tB.isSelf && (personsInMedia.has("me") || personsInMedia.has("Me")));
            if (hasA && hasB) {
              bothInSameMedia = true;
              bestMediaId = mediaId;
              break;
            }
          }
        }

        // Check ImageMetadata face occurrences for bounding boxes
        if (metadataDocs.length && targets.length >= 1) {
          for (const doc of metadataDocs) {
            if (doc.memoryId !== memId) continue;
            if (Array.isArray(doc.faces)) {
              for (const face of doc.faces) {
                const fPerson = face.person_id || face.personId;
                if (!boxA && targets[0] && (fPerson === targets[0].personId || fPerson === targets[0].name)) {
                  boxA = face.bounding_box || face.boundingBox;
                }
                if (!boxB && targets[1] && (fPerson === targets[1].personId || fPerson === targets[1].name)) {
                  boxB = face.bounding_box || face.boundingBox;
                }
              }
            }
          }
        }

        const bothInSameMemory = isRelationshipMode && matchedTargets.length >= 2;
        const targetNamesStr = matchedTargets.map((t) => t.name).join(" and ") || "Target";

        candidates.push({
          sourceType: "memory",
          id: memId,
          userId: userId.toString(),
          memSpaceId: memSpaceId.toString(),
          memoryId: memId,
          mediaId: bestMediaId || (memory.media?.[0]?.id) || undefined,
          memoryTitle: memory.title || "Untitled Memory",
          title: memory.title || "Untitled Memory",
          description: memory.description || "",
          snippet: `Memory featuring ${targetNamesStr}: "${memory.title}"\nDate: ${memory.dateFormatted || "Unknown"}\nLocation: ${memory.location || "None"}\nDescription: ${memory.description || "None"}`,
          date: memory.dateFormatted,
          location: memory.location,
          tags: memory.tags || [],
          timeline: memory.timeline || [],
          peopleIds: memory.peopleIds || [],
          personNames: matchedTargets.map((t) => t.name),
          matchedTargetIds,
          bothInSameMedia,
          bothInSameMemory,
          boxA,
          boxB,
          aestheticScore: memoryAesthetics.get(memId) || null,
          score: bothInSameMedia ? 0.98 : bothInSameMemory ? 0.92 : 0.85,
          matchType: "entity_match",
        });

        // Also emit matching media candidates from mediaMap
        if (mediaMap && mediaMap.size > 0) {
          const [tA, tB] = targets;
          for (const [mediaId, personsInMedia] of mediaMap.entries()) {
            const hasA = tA ? (personsInMedia.has(tA.personId) ||
              (tA.key && personsInMedia.has(tA.key)) ||
              (tA.name && (personsInMedia.has(tA.name) || personsInMedia.has(tA.name.toLowerCase()))) ||
              (tA.isSelf && (personsInMedia.has("me") || personsInMedia.has("Me")))) : false;
            const hasB = tB ? (personsInMedia.has(tB.personId) ||
              (tB.key && personsInMedia.has(tB.key)) ||
              (tB.name && (personsInMedia.has(tB.name) || personsInMedia.has(tB.name.toLowerCase()))) ||
              (tB.isSelf && (personsInMedia.has("me") || personsInMedia.has("Me")))) : false;

            const mediaBoth = Boolean(hasA && hasB);
            const mediaSingle = Boolean(hasA || hasB);
            if (!mediaSingle && !mediaBoth) continue;

            const mediaDoc = memory.media?.find((m) => m.id === mediaId || m._id?.toString() === mediaId);
            const meta = metadataMap.get(`${memId}:${mediaId}`);

            candidates.push({
              sourceType: "image",
              id: mediaId,
              userId: userId.toString(),
              memSpaceId: memSpaceId.toString(),
              memoryId: memId,
              mediaId,
              title: memory.title || "Untitled Memory",
              snippet: `Photo from "${memory.title}" featuring ${targetNamesStr}`,
              imageUrl: mediaDoc?.url || mediaDoc?.path,
              date: memory.dateFormatted,
              location: memory.location,
              peopleIds: Array.from(personsInMedia),
              personNames: matchedTargets.map((t) => t.name),
              matchedTargetIds: [
                ...(hasA && tA ? [tA.personId] : []),
                ...(hasB && tB ? [tB.personId] : []),
              ],
              bothInSameMedia: mediaBoth,
              bothInSameMemory: true,
              aestheticScore: meta?.aesthetic ? (typeof meta.aesthetic === "number" ? meta.aesthetic : meta.aesthetic.score) : null,
              score: mediaBoth ? 0.98 : 0.75,
              matchType: "entity_face_occurrence",
            });
          }
        }
      }

      return candidates;
    } catch (error) {
      console.warn("[EntityRetrievalProvider] Target-aware retrieval failed:", error.message);
      return [];
    }
  }

  /**
   * Legacy query text matching path.
   * @private
   */
  async _retrieveByQueryText({ userId, memSpaceId, query, limit }) {
    if (!query?.trim()) return [];

    try {
      // 1. Fetch all known people for this user in this MemSpace
      const people = await Person.find({
        userId: userId.toString(),
        memSpaceId: memSpaceId.toString(),
      })
        .select("_id key name relation sharedMemories")
        .lean();

      if (!people.length) return [];

      // 2. Identify people mentioned in the query
      const matchedPeople = [];
      for (const person of people) {
        if (!person.name?.trim()) continue;
        const nameRegex = new RegExp(`\\b${person.name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
        if (nameRegex.test(query)) {
          matchedPeople.push(person);
        }
      }

      if (!matchedPeople.length) return [];

      // 3. Find memories connected to these people via authoritative schema relationships
      const memoryIds = new Set();
      const personIdOrKeys = [];

      for (const person of matchedPeople) {
        personIdOrKeys.push(person._id.toString());
        if (person.key) personIdOrKeys.push(person.key);
        for (const mId of person.sharedMemories || []) {
          memoryIds.add(mId.toString());
        }
      }

      const memoryQuery = {
        userId: userId.toString(),
        memSpaceId: memSpaceId.toString(),
        $or: [
          { peopleIds: { $in: personIdOrKeys } },
          { _id: { $in: [...memoryIds] } },
        ],
      };

      const memories = await Memory.find(memoryQuery)
        .select("_id title subtitle description location dateFormatted tags timeline")
        .sort({ createdAt: -1 })
        .limit(Math.max(1, Math.min(20, limit)))
        .lean();

      const matchedNames = matchedPeople.map((p) => p.name).join(", ");

      return memories.map((memory) => ({
        sourceType: "memory",
        id: memory._id.toString(),
        userId: userId.toString(),
        memSpaceId: memSpaceId.toString(),
        memoryId: memory._id.toString(),
        memoryTitle: memory.title || "Untitled Memory",
        snippet: `Memory featuring ${matchedNames}: "${memory.title}"\nDate: ${memory.dateFormatted || "Unknown"}\nLocation: ${memory.location || "None"}\nDescription: ${memory.description || "None"}`,
        date: memory.dateFormatted,
        location: memory.location,
        score: 0.95,
        matchType: "entity_match",
      }));
    } catch (error) {
      console.warn("[EntityRetrievalProvider] Retrieval failed:", error.message);
      return [];
    }
  }
}

export default EntityRetrievalProvider;
