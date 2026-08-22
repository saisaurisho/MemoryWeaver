import mongoose from "mongoose";

const PersonSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
    },
    memSpaceId: {
      type: String,
      required: true,
    },
    key: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    relation: {
      type: String,
      default: "",
    },
    avatar: {
      type: String,
      default: "",
    },
    bio: {
      type: String,
      default: "",
    },
    recentMemory: {
      type: String,
      default: "",
    },
    sharedMemories: [
      {
        type: String,
      },
    ],
  },
  {
    timestamps: true,
  }
);

const Person = mongoose.model("Person", PersonSchema);
export default Person;
