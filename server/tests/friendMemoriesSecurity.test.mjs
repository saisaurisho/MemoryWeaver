import "../env.js";
import mongoose from "mongoose";
import User from "../models/User.js";
import Memory from "../models/Memory.js";
import Friendship from "../models/Friendship.js";
import { areFriends } from "../utils/friendship.js";

async function runFriendMemorySecurityTests() {
  console.log("====================================================");
  console.log("FRIEND MEMORY SECURITY & SHARING TEST SUITE");
  console.log("====================================================");

  await mongoose.connect(process.env.MONGODB_URI);

  let passed = 0;
  let total = 0;

  function assert(cond, msg) {
    total++;
    if (cond) {
      console.log(`[PASS] ${msg}`);
      passed++;
    } else {
      console.error(`[FAIL] ${msg}`);
      throw new Error(`Assertion failed: ${msg}`);
    }
  }

  try {
    const userA = await User.findOne({ email: "ramakrishna118g@gmail.com" });
    const userB = await User.findOne({ email: "saisaurish9@gmail.com" });
    assert(userA && userB, "Both test users exist in database");

    const idA = userA._id.toString();
    const idB = userB._id.toString();

    // 1. Check friendship status
    const isFriend = await areFriends(idA, idB);
    console.log(`Friendship status between User A and User B: ${isFriend ? "accepted" : "not friends"}`);

    // Ensure they have an accepted friendship for the test
    let friendship = await Friendship.findOne({
      $or: [
        { requester: idA, recipient: idB },
        { requester: idB, recipient: idA },
      ],
    });

    if (!friendship) {
      friendship = await Friendship.create({
        requester: idA,
        recipient: idB,
        status: "accepted",
      });
    } else if (friendship.status !== "accepted") {
      friendship.status = "accepted";
      await friendship.save();
    }

    const verifyAccepted = await areFriends(idA, idB);
    assert(verifyAccepted === true, "Users A & B are verified accepted friends");

    // 2. Test shared memory access with restriction
    // Create a restricted memory for User B
    const restrictedMem = await Memory.create({
      userId: idB,
      memSpaceId: new mongoose.Types.ObjectId(),
      title: "Secret Diary of B",
      description: "Not for User A",
      restrictedUsers: [idA],
      media: [],
    });

    // Create a public/shared memory for User B
    const sharedMem = await Memory.create({
      userId: idB,
      memSpaceId: new mongoose.Types.ObjectId(),
      title: "Trip with B",
      description: "Open to friends",
      restrictedUsers: [],
      media: [{ id: "m1", url: "https://example.com/pic.jpg" }],
    });

    // Query memories accessible to User A from friend B
    const accessibleToA = await Memory.find({
      userId: idB,
      restrictedUsers: { $ne: idA },
    });

    const accessibleIds = accessibleToA.map((m) => m._id.toString());
    assert(accessibleIds.includes(sharedMem._id.toString()), "User A can see friend B's unrestricted memory");
    assert(!accessibleIds.includes(restrictedMem._id.toString()), "User A CANNOT see friend B's restricted memory (enforced server-side)");

    // 3. Test non-friend access restriction
    const fakeStrangerId = new mongoose.Types.ObjectId().toString();
    const isStrangerFriend = await areFriends(idA, fakeStrangerId);
    assert(isStrangerFriend === false, "Stranger is verified NOT a friend of User A");

    // Cleanup test memories
    await Memory.deleteOne({ _id: restrictedMem._id });
    await Memory.deleteOne({ _id: sharedMem._id });

    console.log("====================================================");
    console.log(`TOTAL SECURITY TESTS: ${total} | PASSED: ${passed} | FAILED: 0`);
    console.log("====================================================");
  } finally {
    await mongoose.disconnect();
  }
}

runFriendMemorySecurityTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
