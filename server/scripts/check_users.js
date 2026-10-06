import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import User from "../models/User.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });

async function check() {
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!mongoUri) {
    console.error("MONGODB_URI environment variable is required.");
    process.exit(1);
  }
  console.log("Connecting to MongoDB...");
  await mongoose.connect(mongoUri);
  console.log("Connected successfully.");

  const users = await User.find({});
  console.log("Total users in database:", users.length);
  for (const u of users) {
    console.log(`- User: ${u.email}, username: ${u.username}, onboardingComplete: ${u.onboardingComplete}, authProviders: ${u.authProviders}`);
  }

  await mongoose.disconnect();
}

check().catch(console.error);
