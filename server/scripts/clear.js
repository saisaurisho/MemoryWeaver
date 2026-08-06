import mongoose from "mongoose";
import dotenv from "dotenv";
import Memory from "../models/Memory.js";
import Person from "../models/Person.js";
import Place from "../models/Place.js";
import MemSpace from "../models/MemSpace.js";
import Notification from "../models/Notification.js";

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  throw new Error("MONGODB_URI not found in .env");
}

const run = async () => {
  try {
    console.log("Connecting to MongoDB...");
    await mongoose.connect(MONGODB_URI);
    console.log("Connected successfully.\n");

    const results = await Promise.all([
      Memory.deleteMany({}),
      Person.deleteMany({}),
      Place.deleteMany({}),
      MemSpace.deleteMany({}),
      Notification.deleteMany({}),
    ]);

    const [memories, people, places, memspaces, notifications] = results;

    console.log("Cleared collections:");
    console.log(`   Memories     : ${memories.deletedCount} deleted`);
    console.log(`   People       : ${people.deletedCount} deleted`);
    console.log(`   Places       : ${places.deletedCount} deleted`);
    console.log(`   MemSpaces    : ${memspaces.deletedCount} deleted`);
    console.log(`   Notifications: ${notifications.deletedCount} deleted`);
    console.log("\nUsers collection was NOT touched.");
    console.log("Done.");
    process.exit(0);
  } catch (error) {
    console.error("Clear failed:", error);
    process.exit(1);
  }
};

run();
