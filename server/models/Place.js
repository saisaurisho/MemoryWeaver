import mongoose from "mongoose";

const PlaceSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
    },
    memSpaceId: {
      type: String,
      required: false,
    },
    key: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    country: {
      type: String,
      default: "",
    },
    region: {
      type: String,
      default: "",
    },
    coverImage: {
      type: String,
      default: "",
    },
    coordinates: {
      lat: { type: Number, default: 0 },
      lng: { type: Number, default: 0 },
    },
    spots: [
      {
        type: String,
      },
    ],
    lastVisited: {
      type: String,
      default: "",
    },
    memoryIds: [
      {
        type: String,
      },
    ],
  },
  {
    timestamps: true,
  }
);

const Place = mongoose.model("Place", PlaceSchema);
export default Place;
