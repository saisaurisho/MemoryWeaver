import "../env.js";
import mongoose from "mongoose";
import { buildFaceClustersForMemSpace } from "../utils/faceClusters.js";
import FaceCluster from "../models/FaceCluster.js";

async function run() {
  const uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/memoryweaver";
  await mongoose.connect(uri);
  console.log("Connected to MongoDB");

  const userId = "6a7888cf198c00b714d6e6b6";
  const memSpaceId = "6a7888f5198c00b714d6e701";

  // Re-cluster
  const clusters = await buildFaceClustersForMemSpace({ userId, memSpaceId });
  console.log(`Generated ${clusters.length} face clusters.`);

  for (const c of clusters) {
    const rep = c.representativeFace || {};
    console.log({
      clusterId: c.clusterId,
      personName: c.personName || "(unidentified)",
      faceCount: c.faceCount,
      repOrientation: rep.orientation,
      repIsFrontal: rep.isFrontal,
      repBbox: rep.boundingBox,
    });
  }

  await mongoose.disconnect();
  console.log("Done!");
}

run().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});
