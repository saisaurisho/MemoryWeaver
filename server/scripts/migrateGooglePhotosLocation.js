import mongoose from "mongoose";
import dotenv from "dotenv";
dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/memoryweaver";

async function runMigration() {
  try {
    console.log("Connecting to MongoDB Atlas...");
    await mongoose.connect(MONGODB_URI);
    console.log("Connected successfully.");

    const db = mongoose.connection.db;
    const memoriesCollection = db.collection("memories");

    // 1. Find memories where root location is "Google Photos"
    const rootMatches = await memoriesCollection.countDocuments({ location: "Google Photos" });
    console.log(`Found ${rootMatches} memories with location = "Google Photos"`);

    if (rootMatches > 0) {
      const updateResult = await memoriesCollection.updateMany(
        { location: "Google Photos" },
        { $set: { location: "" } }
      );
      console.log(`Updated ${updateResult.modifiedCount} root memory documents.`);
    }

    // 2. Also clean up any timeline events where location is "Google Photos"
    const timelineUpdateResult = await memoriesCollection.updateMany(
      { "timeline.location": "Google Photos" },
      { $set: { "timeline.$[elem].location": "" } },
      { arrayFilters: [{ "elem.location": "Google Photos" }] }
    );
    console.log(`Updated ${timelineUpdateResult.modifiedCount} documents with timeline events containing "Google Photos" location.`);

    console.log("Migration completed successfully!");
  } catch (err) {
    console.error("Migration failed:", err);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

runMigration();
