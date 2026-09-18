import crypto from "crypto";
import FaceCluster from "../models/FaceCluster.js";
import ImageMetadata from "../models/ImageMetadata.js";
import Memory from "../models/Memory.js";
import Person from "../models/Person.js";

const DEFAULT_CLUSTER_THRESHOLD = 0.45;
const IDENTIFIED_REUSE_THRESHOLD = 0.965;

const trimText = (value) => (value ?? "").toString().trim();

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const normalizeVector = (vector = []) => {
  const numeric = Array.isArray(vector)
    ? vector.map((value) => Number(value) || 0)
    : [];

  const length = Math.sqrt(numeric.reduce((sum, value) => sum + value * value, 0));
  if (!length) {
    return numeric;
  }
  return numeric.map((value) => value / length);
};

const cosineSimilarity = (left = [], right = []) => {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length === 0 || right.length === 0) {
    return 0;
  }

  const size = Math.min(left.length, right.length);
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;

  for (let i = 0; i < size; i += 1) {
    const l = Number(left[i]) || 0;
    const r = Number(right[i]) || 0;
    dot += l * r;
    leftNorm += l * l;
    rightNorm += r * r;
  }

  if (!leftNorm || !rightNorm) {
    return 0;
  }

  return dot / (Math.sqrt(leftNorm) * Math.sqrt(rightNorm));
};

const roundVector = (vector = [], precision = 4) =>
  vector.map((value) => Number(value || 0).toFixed(precision)).join(",");

const hashClusterId = (cluster) => {
  const hash = crypto.createHash("sha1");
  hash.update([
    cluster.userId,
    cluster.memSpaceId,
    String(cluster.faceCount),
    String(cluster.memoryCount),
    roundVector(cluster.centroid),
    cluster.occurrences.map((occ) => `${occ.memoryId}:${occ.imageId}:${occ.faceIndex}`).sort().join("|"),
  ].join("::"));
  return hash.digest("hex");
};

const pickRepresentativeFace = (occurrences = []) => {
  if (occurrences.length === 0) {
    return null;
  }

  return [...occurrences].sort((left, right) => {
    const leftArea = (Math.abs((left.boundingBox?.[2] || 0) - (left.boundingBox?.[0] || 0)) || 0)
      * (Math.abs((left.boundingBox?.[3] || 0) - (left.boundingBox?.[1] || 0)) || 0);
    const rightArea = (Math.abs((right.boundingBox?.[2] || 0) - (right.boundingBox?.[0] || 0)) || 0)
      * (Math.abs((right.boundingBox?.[3] || 0) - (right.boundingBox?.[1] || 0)) || 0);

    if (rightArea !== leftArea) {
      return rightArea - leftArea;
    }

    return `${left.memoryId}:${left.imageId}:${left.faceIndex}`.localeCompare(
      `${right.memoryId}:${right.imageId}:${right.faceIndex}`
    );
  })[0];
};

const clusterFaces = (faces = [], threshold = DEFAULT_CLUSTER_THRESHOLD) => {
  const clusters = [];

  for (const face of faces) {
    let bestCluster = null;
    let bestSimilarity = -1;

    for (const cluster of clusters) {
      const similarity = cosineSimilarity(face.embedding, cluster.centroid);
      if (similarity > bestSimilarity) {
        bestSimilarity = similarity;
        bestCluster = cluster;
      }
    }

    if (!bestCluster || bestSimilarity < threshold) {
      clusters.push({
        centroid: [...face.embedding],
        occurrences: [face],
      });
      continue;
    }

    const nextOccurrences = [...bestCluster.occurrences, face];
    const summed = new Array(bestCluster.centroid.length).fill(0);
    for (const occurrence of nextOccurrences) {
      for (let i = 0; i < summed.length; i += 1) {
        summed[i] += Number(occurrence.embedding?.[i] || 0);
      }
    }
    bestCluster.centroid = summed.map((value) => value / nextOccurrences.length);
    bestCluster.occurrences = nextOccurrences;
  }

  return clusters;
};

const buildClusterSummary = ({ userId, memSpaceId, cluster, memoriesById }) => {
  const occurrences = cluster.occurrences.map((occurrence) => {
    const memory = memoriesById.get(occurrence.memoryId);
    return {
      memoryId: occurrence.memoryId,
      imageId: occurrence.imageId,
      faceIndex: occurrence.faceIndex,
      url: occurrence.url,
      thumbnailUrl: occurrence.thumbnailUrl,
      boundingBox: occurrence.boundingBox,
      personId: occurrence.personId || "",
      age: occurrence.age ?? null,
      gender: occurrence.gender || "",
      memoryTitle: memory?.title || "",
      memoryCreatedAt: memory?.createdAt || null,
    };
  });

  const memoryIds = [...new Set(occurrences.map((occurrence) => occurrence.memoryId))];
  const mediaIds = [...new Set(occurrences.map((occurrence) => occurrence.imageId))];
  const representativeFace = pickRepresentativeFace(occurrences);
  const clusterSummary = {
    userId,
    memSpaceId,
    centroid: cluster.centroid,
    faceCount: occurrences.length,
    memoryCount: memoryIds.length,
    memoryIds,
    mediaIds,
    representativeFace,
    occurrences,
  };

  return {
    ...clusterSummary,
    clusterId: hashClusterId(clusterSummary),
  };
};

const mergePersistedIdentity = (clusterSummary, persistedDocs = [], peopleByKey = new Map()) => {
  const currentClusterId = clusterSummary.clusterId;
  const currentCentroid = clusterSummary.centroid;

  const sameCluster = persistedDocs.find((doc) => doc.clusterId === currentClusterId);
  if (sameCluster) {
    const person = sameCluster.personId ? peopleByKey.get(sameCluster.personId) : null;
    return {
      ...clusterSummary,
      personId: sameCluster.personId || "",
      personName: sameCluster.personName || person?.name || "",
      relationship: sameCluster.relationship || person?.relation || "",
      notes: sameCluster.notes || person?.bio || "",
      identifiedAt: sameCluster.identifiedAt || null,
    };
  }

  const identifiedDocs = persistedDocs.filter((doc) => doc.personId);
  let bestMatch = null;
  let bestSimilarity = IDENTIFIED_REUSE_THRESHOLD;

  for (const doc of identifiedDocs) {
    if (!Array.isArray(doc.centroid) || doc.centroid.length === 0) {
      continue;
    }
    const similarity = cosineSimilarity(currentCentroid, doc.centroid);
    if (similarity >= bestSimilarity) {
      bestSimilarity = similarity;
      bestMatch = doc;
    }
  }

  if (!bestMatch) {
    return clusterSummary;
  }

  const person = bestMatch.personId ? peopleByKey.get(bestMatch.personId) : null;
  return {
    ...clusterSummary,
    personId: bestMatch.personId || "",
    personName: bestMatch.personName || person?.name || "",
    relationship: bestMatch.relationship || person?.relation || "",
    notes: bestMatch.notes || person?.bio || "",
    identifiedAt: bestMatch.identifiedAt || null,
  };
};

const upsertCurrentCluster = async (cluster, session = null) => {
  const payload = {
    userId: cluster.userId,
    memSpaceId: cluster.memSpaceId,
    clusterId: cluster.clusterId,
    personId: cluster.personId || "",
    personName: cluster.personName || "",
    relationship: cluster.relationship || "",
    notes: cluster.notes || "",
    faceCount: cluster.faceCount,
    memoryCount: cluster.memoryCount,
    memoryIds: cluster.memoryIds,
    mediaIds: cluster.mediaIds,
    centroid: cluster.centroid,
    representativeFace: cluster.representativeFace || null,
    occurrences: cluster.occurrences,
    identifiedAt: cluster.identifiedAt || null,
    lastIndexedAt: new Date(),
  };

  const update = {
    $set: payload,
    $setOnInsert: {
      userId: cluster.userId,
      memSpaceId: cluster.memSpaceId,
      clusterId: cluster.clusterId,
    },
  };

  const options = { upsert: true };
  if (session) {
    options.session = session;
  }

  return FaceCluster.updateOne(
    {
      userId: cluster.userId,
      memSpaceId: cluster.memSpaceId,
      clusterId: cluster.clusterId,
    },
    update,
    options
  );
};

export const buildFaceClustersForMemSpace = async ({ userId, memSpaceId }) => {
  const memories = await Memory.find({ userId, memSpaceId }).select("_id title createdAt").sort({ createdAt: 1 });
  const memoryIds = memories.map((memory) => memory._id.toString());

  if (memoryIds.length === 0) {
    return [];
  }

  const metadataDocs = await ImageMetadata.find({
    userId,
    memoryId: { $in: memoryIds },
  }).select("memoryId imageId url thumbnailUrl faces");

  const memoriesById = new Map(memories.map((memory) => [memory._id.toString(), memory]));
  const faces = [];

  for (const doc of metadataDocs) {
    const memory = memoriesById.get(doc.memoryId);
    if (!memory) {
      continue;
    }

    (doc.faces || []).forEach((face, index) => {
      if (!Array.isArray(face.embedding) || face.embedding.length === 0) {
        return;
      }

      faces.push({
        imageId: doc.imageId,
        url: doc.url || "",
        thumbnailUrl: doc.thumbnailUrl || "",
        faceIndex: Number.isFinite(face.face_id) ? face.face_id : index + 1,
        bounding_box: face.bounding_box || [],
        age: typeof face.age === "number" ? face.age : null,
        gender: face.gender || "",
        personId: trimText(face.person_id || ""),
        embedding: normalizeVector(face.embedding),
        memoryId: doc.memoryId,
        memoryCreatedAt: memory.createdAt ? new Date(memory.createdAt).getTime() : 0,
      });
    });
  }

  if (faces.length === 0) {
    return [];
  }

  faces.sort((left, right) => {
    if (left.memoryCreatedAt !== right.memoryCreatedAt) {
      return left.memoryCreatedAt - right.memoryCreatedAt;
    }
    if (left.imageId !== right.imageId) {
      return left.imageId.localeCompare(right.imageId);
    }
    return left.faceIndex - right.faceIndex;
  });

  const rawClusters = clusterFaces(faces);
  const persistedDocs = await FaceCluster.find({ userId, memSpaceId }).lean();
  const persistedPeopleKeys = [...new Set(persistedDocs.map((doc) => doc.personId).filter(Boolean))];
  const peopleDocs = persistedPeopleKeys.length > 0
    ? await Person.find({ userId, memSpaceId, key: { $in: persistedPeopleKeys } }).lean()
    : [];
  const peopleByKey = new Map(peopleDocs.map((person) => [person.key, person]));

  const currentClusters = rawClusters.map((cluster) => {
    const summary = buildClusterSummary({ userId, memSpaceId, cluster, memoriesById });
    return mergePersistedIdentity(summary, persistedDocs, peopleByKey);
  });

  for (const cluster of currentClusters) {
    // Keep the persisted face cluster cache fresh without destroying older rows.
    // Identified associations are preserved through the merge above.
    await upsertCurrentCluster(cluster);
  }

  currentClusters.sort((left, right) => {
    const leftRank = left.personId ? 0 : 1;
    const rightRank = right.personId ? 0 : 1;
    if (leftRank !== rightRank) {
      return leftRank - rightRank;
    }
    if (right.faceCount !== left.faceCount) {
      return right.faceCount - left.faceCount;
    }
    return left.clusterId.localeCompare(right.clusterId);
  });

  return currentClusters;
};

const generateUniquePersonKey = async ({ userId, memSpaceId, name }) => {
  const base = trimText(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "person";

  const existingKeys = await Person.find({
    userId,
    memSpaceId,
    key: new RegExp(`^${escapeRegex(base)}(?:-\\d+)?$`, "i"),
  }).distinct("key");

  if (!existingKeys || existingKeys.length === 0) {
    return base;
  }

  let suffix = existingKeys.length + 1;
  let candidate = `${base}-${suffix}`;
  while (existingKeys.some((key) => key.toLowerCase() === candidate.toLowerCase())) {
    suffix += 1;
    candidate = `${base}-${suffix}`;
  }

  return candidate;
};

export const identifyFaceCluster = async ({
  userId,
  memSpaceId,
  clusterId,
  name,
  relationship = "",
  notes = "",
}) => {
  const normalizedName = trimText(name);
  const normalizedRelationship = trimText(relationship);
  const normalizedNotes = trimText(notes);

  if (!normalizedName) {
    const error = new Error("Name is required");
    error.status = 400;
    throw error;
  }

  const session = await FaceCluster.startSession();

  try {
    let responsePayload = null;

    await session.withTransaction(async () => {
      const cluster = await FaceCluster.findOne({
        userId,
        memSpaceId,
        clusterId,
      }).session(session);

      if (!cluster) {
        const error = new Error("Face cluster not found");
        error.status = 404;
        throw error;
      }

      const existingPerson = await Person.findOne({
        userId,
        memSpaceId,
        name: new RegExp(`^${escapeRegex(normalizedName)}$`, "i"),
      }).session(session);

      let person = existingPerson;
      if (!person) {
        const personKey = await generateUniquePersonKey({ userId, memSpaceId, name: normalizedName });
        person = await Person.create([{
          userId,
          memSpaceId,
          key: personKey,
          name: normalizedName,
          relation: normalizedRelationship,
          avatar: cluster.representativeFace?.url || "",
          bio: normalizedNotes,
          recentMemory: "",
          sharedMemories: [...new Set(cluster.memoryIds || [])],
        }], { session }).then((docs) => docs[0]);
      } else {
        const updates = {};
        if (existingPerson.name !== normalizedName) {
          updates.name = normalizedName;
        }
        if (normalizedRelationship || !existingPerson.relation) {
          updates.relation = normalizedRelationship;
        }
        if (normalizedNotes || !existingPerson.bio) {
          updates.bio = normalizedNotes;
        }
        if (!existingPerson.avatar && cluster.representativeFace?.url) {
          updates.avatar = cluster.representativeFace.url;
        }
        if (Object.keys(updates).length > 0) {
          await Person.updateOne(
            { _id: existingPerson._id },
            { $set: updates },
            { session }
          );
        }
        person = {
          ...existingPerson,
          ...updates,
        };
      }

      const memoryIds = [...new Set(cluster.memoryIds || [])];
      if (memoryIds.length > 0) {
        await Memory.updateMany(
          { userId, memSpaceId, _id: { $in: memoryIds } },
          { $addToSet: { peopleIds: person.key } },
          { session }
        );
      }

      await Person.updateOne(
        { _id: person._id },
        {
          $addToSet: { sharedMemories: { $each: memoryIds } },
          $set: {
            relation: normalizedRelationship || person.relation || "",
            bio: normalizedNotes || person.bio || "",
            avatar: person.avatar || cluster.representativeFace?.url || "",
          },
        },
        { session }
      );

      await FaceCluster.updateOne(
        {
          userId,
          memSpaceId,
          clusterId,
        },
        {
          $set: {
            personId: person.key,
            personName: normalizedName,
            relationship: normalizedRelationship,
            notes: normalizedNotes,
            identifiedAt: new Date(),
            lastIndexedAt: new Date(),
          },
        },
        { session }
      );

      responsePayload = {
        cluster: {
          ...cluster.toObject?.() || cluster,
          personId: person.key,
          personName: normalizedName,
          relationship: normalizedRelationship,
          notes: normalizedNotes,
          identifiedAt: new Date(),
        },
        person: {
          ...(person.toObject ? person.toObject() : person),
          relation: normalizedRelationship || person.relation || "",
          bio: normalizedNotes || person.bio || "",
        },
      };
    });

    return responsePayload;
  } catch (error) {
    if (!error.status) {
      error.status = 500;
    }
    throw error;
  } finally {
    session.endSession();
  }
};
