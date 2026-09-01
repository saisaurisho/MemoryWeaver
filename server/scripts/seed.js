import mongoose from "mongoose";
import dotenv from "dotenv";
import User from "../models/User.js";
import { seedUserData } from "../utils/seeder.js";

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  throw new Error("MONGODB_URI not found in .env");
}

const run = async () => {
  try {
    console.log("Connecting to MongoDB...");
    await mongoose.connect(MONGODB_URI);
    console.log("Connected successfully.");


    // Check if the user specified by the user exists
    let users = await User.find({});

    const targetEmail = process.env.SEED_USER_EMAIL || "demo@memoryweaver.local";
    const targetPassword = process.env.SEED_USER_PASSWORD || "change-me-development-only";
    let targetUser = users.find(u => u.email === targetEmail);

    if (!targetUser) {
      targetUser = await User.create({
        name: "Saisaurish",
        email: targetEmail,
        password: targetPassword
      });

      users.push(targetUser);
    }



    for (const user of users) {
      console.log(`Seeding data for user: ${user.email} (${user._id})`);
      await seedUserData(user._id.toString());
    }

    console.log("Database successfully seeded with mock data!");
    process.exit(0);
  } catch (error) {
    console.error("Seeding failed:", error);
    process.exit(1);
  }
};

run();
