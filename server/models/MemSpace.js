import mongoose from "mongoose";

const MemSpaceSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      required: [true, "Space name is required"],
      trim: true,
    },
    description: {
      type: String,
      default: "",
    },
    icon: {
      type: String,
      default: "📁",
    },
    tags: [
      {
        type: String,
      },
    ],
    contributors: [
      {
        email: { type: String, required: true },
        role: { type: String, enum: ["viewer", "editor", "admin"], default: "viewer" },
        status: { type: String, enum: ["pending", "accepted"], default: "pending" }
      }
    ]
  },
  {
    timestamps: true,
  }
);

const MemSpace = mongoose.model("MemSpace", MemSpaceSchema);
export default MemSpace;
