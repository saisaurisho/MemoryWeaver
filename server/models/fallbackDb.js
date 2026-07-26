import mongoose from "mongoose";

export const isMongoConnected = () => mongoose.connection.readyState === 1;

export const fallbackUsers = [];
export const fallbackMemories = [];
export const fallbackMemSpaces = [
  { id: "personal", userId: "all", name: "Personal Space", description: "My private memories vault", icon: "🔒", tags: [] },
  { id: "family", userId: "all", name: "Family Space", description: "Shared family archive", icon: "👨‍👩‍👧‍👦", tags: [] },
  { id: "friends", userId: "all", name: "Friend Crew", description: "College & travel trips", icon: "🥂", tags: [] },
  { id: "work", userId: "all", name: "Office Portal", description: "Professional milestones", icon: "💼", tags: [] }
];
export const fallbackNotifications = [];
