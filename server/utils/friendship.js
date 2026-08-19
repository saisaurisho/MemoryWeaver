// utils/friendship.js
import Friendship from "../models/Friendship.js";

// Returns true if userA and userB have an ACCEPTED friendship, in either direction
export async function areFriends(userA, userB) {
  const friendship = await Friendship.findOne({
    status: "accepted",
    $or: [
      { requester: userA, recipient: userB },
      { requester: userB, recipient: userA },
    ],
  });
  return !!friendship;
}

// Returns array of userIds that are accepted friends of `userId`
export async function getFriendIds(userId) {
  const friendships = await Friendship.find({
    status: "accepted",
    $or: [{ requester: userId }, { recipient: userId }],
  });
  return friendships.map((f) =>
    f.requester === userId ? f.recipient : f.requester
  );
}