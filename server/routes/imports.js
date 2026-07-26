import express from "express";
import Memory from "../models/Memory.js";
import Notification from "../models/Notification.js";
import { protect } from "../middleware/auth.js";
import { isMongoConnected, fallbackMemories, fallbackNotifications } from "../models/fallbackDb.js";

const router = express.Router();

// Helper to simulate metadata extraction from file name and properties
const extractSimulatedMetadata = (fileName, fileSize, fileType) => {
  const title = fileName.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ");
  
  // Try to parse a date from the filename (e.g. IMG_20260715_120000.jpg)
  let dateFormatted = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  
  const dateMatch = fileName.match(/20\d{2}[01]\d[0-3]\d/);
  if (dateMatch) {
    const dateStr = dateMatch[0];
    const year = dateStr.substring(0, 4);
    const monthIndex = parseInt(dateStr.substring(4, 6)) - 1;
    const day = parseInt(dateStr.substring(6, 8));
    const dateObj = new Date(year, monthIndex, day);
    if (!isNaN(dateObj.getTime())) {
      dateFormatted = dateObj.toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    }
  }

  return {
    title: title.charAt(0).toUpperCase() + title.slice(1),
    subtitle: `Imported via ${fileType.toUpperCase()} file`,
    description: `Automatically imported file: ${fileName} (${(fileSize / (1024 * 1024)).toFixed(2)} MB).`,
    location: "Unknown Location",
    dateFormatted,
    coverImage: "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?q=80&w=800&auto=format&fit=crop",
    aiSummary: `Memory reconstructed from import archive. Metadata parsed: Name=${fileName}, Type=${fileType}, Size=${fileSize} bytes.`,
    sources: [{ name: `${fileType.toUpperCase()} Archive`, count: 1 }],
    timeline: [
      {
        title: "Import Node",
        time: "12:00 PM",
        location: "Parsed Location",
        description: `Import entry created for asset ${fileName}`,
        media: []
      }
    ],
    tags: ["Imported", fileType.toLowerCase()]
  };
};

// @desc    Simulate and process zip/file import
// @route   POST /api/imports/upload
// @access  Private
router.post("/upload", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { fileName, fileSize, fileType, memSpaceId } = req.body;

  if (!fileName) {
    return res.status(400).json({ message: "File name is required" });
  }

  try {
    // 1. Validate file size and type
    const size = fileSize || 1024 * 1024; // default 1MB
    const type = fileType || "zip";

    if (size > 100 * 1024 * 1024) { // 100MB limit
      return res.status(400).json({ message: "File exceeds 100MB size limit" });
    }

    // 2. Extract Metadata & Create Memory Object
    const metadata = extractSimulatedMetadata(fileName, size, type);
    const memoryData = {
      ...metadata,
      userId,
      memSpaceId: memSpaceId || "personal"
    };

    let savedMemory;

    // 3. Store in DB
    if (isMongoConnected()) {
      savedMemory = await Memory.create(memoryData);
      
      // Create notification
      await Notification.create({
        userId,
        message: `Import completed: "${fileName}" processed successfully into ${metadata.title}.`,
        type: "success"
      });
    } else {
      savedMemory = {
        id: `mock-mem-${Date.now()}`,
        ...memoryData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      fallbackMemories.push(savedMemory);

      fallbackNotifications.push({
        id: `mock-notif-${Date.now()}`,
        userId,
        message: `Import completed: "${fileName}" processed successfully into ${metadata.title}.`,
        type: "success",
        read: false,
        createdAt: new Date().toISOString()
      });
    }

    return res.status(201).json({
      message: "File imported and metadata extracted successfully",
      memory: savedMemory
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
