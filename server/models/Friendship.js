import mongoose from "mongoose";

const FriendshipSchema = new mongoose.Schema(
  {
    requester: {
      type: String, // storing as string userId, matching your existing convention (userId: String elsewhere)
      required: true,
    },
    recipient: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "accepted", "rejected"],
      default: "pending",
    },
  },
  { timestamps: true }
);

// Prevent duplicate friend requests between the same pair
FriendshipSchema.index({ requester: 1, recipient: 1 }, { unique: true });

const Friendship = mongoose.model("Friendship", FriendshipSchema);
export default Friendship;