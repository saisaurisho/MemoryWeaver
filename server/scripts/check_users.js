import mongoose from "mongoose";
import dotenv from "dotenv";
import User from "../models/User.js";

dotenv.config({ path: ".env" });

async function check() {
  const mongoUri = process.env.MONGODB_URI || "mongodb+srv://ramakrishna118g:1176Ka97@cluster0.8zcrjyr.mongodb.net/memoryweaver?appName=Cluster0";
  console.log("Connecting to MongoDB:", mongoUri);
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
