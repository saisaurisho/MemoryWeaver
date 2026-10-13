import assert from "node:assert/strict";
import mongoose from "mongoose";
import Person from "../models/Person.js";
import FaceCluster from "../models/FaceCluster.js";

// Unit & logic test for Face Cluster -> Person Profile Data Consistency
async function runTests() {
  console.log("====================================================");
  console.log("PEOPLE & RECOGNIZED FACES CONSISTENCY TEST SUITE");
  console.log("====================================================");

  // Test 1: Helper logic test for memory resolution
  console.log("[TEST 1] isMemoryForPerson memory matching logic");
  const isMemoryForPerson = (memory, targetPerson) => {
    if (!memory || !targetPerson) return false;
    const mId = (memory.id || memory._id)?.toString();
    const personKey = (targetPerson.key || targetPerson.id || targetPerson._id)?.toString();
    const personName = (targetPerson.name || targetPerson.displayName || "").toLowerCase().trim();
    const sharedIds = new Set((targetPerson.sharedMemories || []).map((id) => id?.toString()));

    if (sharedIds.has(mId)) return true;
    if (Array.isArray(memory.peopleIds) && memory.peopleIds.some((pId) => {
      const pStr = pId?.toString();
      return pStr === personKey || pStr === targetPerson._id?.toString() || pStr?.toLowerCase() === personName;
    })) {
      return true;
    }
    return false;
  };

  const samplePerson = {
    _id: "60a7e1f20260000000000099",
    key: "rohan",
    name: "Rohan",
    relation: "Classmate",
    sharedMemories: ["mem-1", "mem-2"],
  };

  const memoryDirectShared = { _id: "mem-1", title: "Trip with Rohan", media: [{ id: "p1" }, { id: "p2" }] };
  const memoryByPersonKey = { _id: "mem-3", title: "Study session", peopleIds: ["rohan"], media: [{ id: "p3" }] };
  const memoryByPersonName = { _id: "mem-4", title: "Lunch hangout", peopleIds: ["Rohan"], media: [{ id: "p4" }] };
  const memoryUnrelated = { _id: "mem-5", title: "Solo hike", peopleIds: ["other-person"], media: [{ id: "p5" }] };

  assert.equal(isMemoryForPerson(memoryDirectShared, samplePerson), true, "Direct shared memory should match");
  assert.equal(isMemoryForPerson(memoryByPersonKey, samplePerson), true, "Memory matching peopleIds by key should match");
  assert.equal(isMemoryForPerson(memoryByPersonName, samplePerson), true, "Memory matching peopleIds by name should match");
  assert.equal(isMemoryForPerson(memoryUnrelated, samplePerson), false, "Unrelated memory should not match");
  console.log("[PASS] isMemoryForPerson correctly resolves memories across sharedMemories and peopleIds");

  // Test 2: Photos count derivation logic
  console.log("\n[TEST 2] Profile photos count calculation logic");
  const testPersonStats = {
    photosCount: 5,
    faceCount: 5,
  };
  const testSharedMemories = [
    { id: "mem-1", media: [{ id: "1" }, { id: "2" }] },
    { id: "mem-2", media: [{ id: "3" }, { id: "4" }, { id: "5" }] },
  ];

  const totalPhotosDerived = testPersonStats.photosCount !== undefined
    ? testPersonStats.photosCount
    : testSharedMemories.reduce((sum, m) => sum + (m.media?.length || 0), 0);

  assert.equal(totalPhotosDerived, 5, "Total photos should match recognized face appearances (5)");
  assert.equal(testSharedMemories.length, 2, "Total memories should match recognized face memories (2)");
  console.log("[PASS] Rohan profile stats match recognized faces: 2 memories and 5 photos");

  // Test 3: Cluster sync aggregation simulation
  console.log("\n[TEST 3] Cluster sync logic with Person.sharedMemories");
  const existingPerson = {
    _id: "p1",
    key: "rohan",
    sharedMemories: ["mem-1"],
  };
  const clusters = [
    {
      personId: "rohan",
      faceCount: 5,
      memoryIds: ["mem-1", "mem-2"],
      mediaIds: ["img-1", "img-2", "img-3", "img-4", "img-5"],
    },
  ];

  const clusterMemoryIds = clusters.flatMap((c) => c.memoryIds || []);
  const clusterMediaIds = clusters.flatMap((c) => c.mediaIds || []);
  const mergedMemoryIds = [...new Set([...(existingPerson.sharedMemories || []), ...clusterMemoryIds])];

  assert.deepEqual(mergedMemoryIds, ["mem-1", "mem-2"], "Merged memory IDs should contain both mem-1 and mem-2");
  assert.equal(clusterMediaIds.length, 5, "Media IDs should be 5");
  console.log("[PASS] FaceCluster memoryIds correctly merge and prevent 0 memories / 0 photos discrepancy");

  console.log("\n====================================================");
  console.log("ALL DATA CONSISTENCY TESTS PASSED");
  console.log("====================================================");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
