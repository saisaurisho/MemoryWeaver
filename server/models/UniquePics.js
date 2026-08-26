import mongoose from "mongoose";

const UniqueImageSchema = new mongoose.Schema({
  id: String,        // should match Memory.media[].id or publicId — see note below
  path: String,       // Cloudinary url / publicId, or local path during dev
  score: Number,       // aesthetic score used to pick it
  cluster: Number,      // which similarity cluster it came from
  isUnique: Boolean,     // true if it had no near-duplicates
});

const UniquePicsSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
    },
    memSpaceId: {
      type: String,
    },
    albumName: {
      type: String,
      required: [true, "Album name is required"],
    },
    images: {
      type: [UniqueImageSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

const UniquePics = mongoose.model("UniquePics", UniquePicsSchema);
export default UniquePics;