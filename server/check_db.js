import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

const MediaItemSchema = new mongoose.Schema({
  id: String,
  url: String,
  thumbnailUrl: String,
  publicId: String,
  caption: String,
  source: String,
  timestamp: String,
  mimeType: String,
  resourceType: String,
  creationTime: String,
  capturedAt: String,
  addedAt: String
}, { _id: false });

const MemorySchema = new mongoose.Schema({
  title: String,
  description: String,
  status: String,
  date: String,
  dateFormatted: String,
  importedAt: String,
  media: [MediaItemSchema],
  timeline: [mongoose.Schema.Types.Mixed]
}, { timestamps: true, collection: 'memories' });

const Memory = mongoose.model('Memory', MemorySchema);

async function run() {
  try {
    const mongoUri = process.env.MONGODB_URI || "mongodb://localhost:27017/memoryweaver";
    await mongoose.connect(mongoUri);
    console.log("Connected to MongoDB");
    
    // Update any memory with status "Creating" to "Ready"
    const res = await Memory.updateMany({ status: "Creating" }, { $set: { status: "Ready" } });
    console.log(`Updated ${res.modifiedCount} stuck memories from "Creating" to "Ready" status.`);
    
    const latest = await Memory.find({}).sort({ createdAt: -1 }).limit(1);
    console.log("Latest memory:");
    console.log(JSON.stringify(latest, null, 2));
  } catch (err) {
    console.error("Error running script:", err);
  } finally {
    await mongoose.disconnect();
  }
}

run();
