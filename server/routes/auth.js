import express from "express";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import User from "../models/User.js";
import MemSpace from "../models/MemSpace.js";
import Memory from "../models/Memory.js";
import Person from "../models/Person.js";
import Place from "../models/Place.js";
import { protect } from "../middleware/auth.js";
import { upload, uploadBufferToCloudinary, cloudinary } from "../middleware/upload.js";

const router = express.Router();

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// Generate JWT
const generateToken = (id) => {
  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret) {
    throw new Error("JWT_SECRET must be set in environment variables.");
  }

  return jwt.sign({ id }, jwtSecret, {
    expiresIn: "30d",
  });
};

const sanitizeUsername = (value = "") => value.trim().toLowerCase();

const buildUserPayload = (user) => ({
  id: user._id,
  name: user.displayName || user.name,
  displayName: user.displayName || user.name,
  username: user.username || "",
  email: user.email,
  profilePicture: user.profilePicture || "",
  authProviders: user.authProviders || [],
  onboardingComplete: !!user.onboardingComplete,
  createdAt: user.createdAt,
});

const ensurePasswordProvider = (providers = []) => {
  const next = new Set(providers);
  next.add("password");
  return Array.from(next);
};

const ensureProvider = (providers = [], provider) => {
  const next = new Set(providers);
  next.add(provider);
  return Array.from(next);
};


// ===================== REGISTER =====================

router.post("/register", async (req, res) => {
  const { name, email, password } = req.body;

  try {
    const userExists = await User.findOne({ email });

    if (userExists) {
      return res
        .status(400)
        .json({ message: "User already exists with this email" });
    }

    const user = await User.create({
      name,
      displayName: name,
      email,
      password,
      authProviders: ["password"],
      onboardingComplete: false,
    });

    res.status(201).json({
      token: generateToken(user._id),
      needsOnboarding: true,
      user: buildUserPayload(user),
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
});


// ===================== LOGIN =====================

router.post("/login", async (req, res) => {
  const { identifier, password } = req.body;

  try {
    const user = await User.findOne({
      $or: [{ email: identifier }, { username: identifier }]
    });

    if (user && (await user.comparePassword(password))) {
      return res.json({
        token: generateToken(user._id),
        needsOnboarding: !user.onboardingComplete,
        user: buildUserPayload(user),
      });
    }

    res.status(401).json({
      message: "Invalid credentials",
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
});


// ===================== PROFILE =====================

router.get("/me", protect, async (req, res) => {
  res.json({
    user: buildUserPayload(req.user),
  });
});

// ===================== USERNAME AVAILABILITY =====================

const RESERVED_USERNAMES = [
  "admin", "administrator", "root", "superuser", "support", "help", "info",
  "contact", "security", "api", "null", "undefined", "main", "system",
  "memoryweaver", "dashboard", "login", "signup", "settings", "profile", "onboarding"
];

router.get("/check-username", async (req, res) => {
  const username = sanitizeUsername(req.query.username || "");

  if (!username) {
    return res.status(400).json({ message: "Username is required" });
  }

  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    return res.status(400).json({
      available: false,
      message: "Username must be 3-20 characters and use letters, numbers, or underscores",
    });
  }

  if (RESERVED_USERNAMES.includes(username)) {
    return res.status(400).json({
      available: false,
      message: "This username is reserved and cannot be used",
    });
  }

  try {
    const existing = await User.findOne({ username });
    return res.json({ available: !existing });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});


// ===================== GOOGLE LOGIN =====================

router.post("/google", async (req, res) => {
  const { credential } = req.body;

  if (!credential) {
    return res
      .status(400)
      .json({ message: "Missing Google credential" });
  }

  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();

    const email = payload.email.toLowerCase().trim();
    // Fall back to the email's local part if Google doesn't return a name
    // (happens for some restricted/workspace accounts) so this never throws
    // and never writes an empty/undefined name into the DB.
    const name = (payload.name || payload.email.split("@")[0]).trim();
    const profilePicture = payload.picture || "";

    let user = await User.findOne({ email });

    let isNewUser = false;

    if (!user) {
      const randomPassword = Math.random()
        .toString(36)
        .substring(2, 12);

      user = await User.create({
        name,
        displayName: name,
        email,
        password: randomPassword,
        profilePicture,
        authProviders: ["google"],
        onboardingComplete: false,
      });

      isNewUser = true;
    } else {
      // Backfill name too, not just displayName - otherwise an existing
      // user doc with an empty/missing name fails required-field
      // validation on every save() and every login attempt 500s.
      user.name = user.name || name;
      user.displayName = user.displayName || name;
      user.profilePicture = user.profilePicture || profilePicture;
      user.authProviders = ensureProvider(user.authProviders, "google");
      await user.save();
    }

    return res.json({
      token: generateToken(user._id),
      needsOnboarding: !user.onboardingComplete,
      user: buildUserPayload(user),
    });
  } catch (error) {
    console.error("Google verification failed:", error);

    return res.status(401).json({
      message: "Invalid Google token",
    });
  }
});

// ===================== COMPLETE PROFILE =====================

router.post("/complete-profile", protect, async (req, res) => {
  const {
    username,
    displayName,
    profilePicture,
    firstMemSpaceName,
  } = req.body;

  const normalizedUsername = sanitizeUsername(username || "");
  const nextDisplayName = (displayName || req.user.displayName || req.user.name || "").trim();
  const nextProfilePicture = (profilePicture || req.user.profilePicture || "").trim();

  if (!normalizedUsername) {
    return res.status(400).json({ message: "Username is required" });
  }

  if (!/^[a-z0-9_]{3,20}$/.test(normalizedUsername)) {
    return res.status(400).json({
      message: "Username must be 3-20 characters and use letters, numbers, or underscores",
    });
  }

  if (RESERVED_USERNAMES.includes(normalizedUsername)) {
    return res.status(400).json({
      message: "This username is reserved and cannot be used",
    });
  }

  try {
    const usernameExists = await User.findOne({
      username: normalizedUsername,
      _id: { $ne: req.user._id },
    });

    if (usernameExists) {
      return res.status(400).json({ message: "Username is already taken" });
    }

    const dbUser = await User.findById(req.user._id);
    if (!dbUser) {
      return res.status(404).json({ message: "User not found" });
    }

    dbUser.username = normalizedUsername;
    dbUser.displayName = nextDisplayName || dbUser.displayName || dbUser.name;
    dbUser.name = dbUser.displayName;
    dbUser.profilePicture = nextProfilePicture;
    dbUser.onboardingComplete = true;

    await dbUser.save();

    let firstMemSpace = null;
    const desiredMemSpaceName = (firstMemSpaceName || "Personal").trim();
    if (desiredMemSpaceName) {
      const existingSpace = await MemSpace.findOne({
        userId: dbUser._id.toString(),
        name: desiredMemSpaceName,
      });

      if (!existingSpace) {
        firstMemSpace = await MemSpace.create({
          userId: dbUser._id.toString(),
          name: desiredMemSpaceName,
          description: `Custom memory space for ${desiredMemSpaceName}`,
          icon: "📁",
          tags: [desiredMemSpaceName],
        });
      } else {
        firstMemSpace = existingSpace;
      }
    }

    return res.json({
      message: "Profile completed successfully",
      user: buildUserPayload(dbUser),
      firstMemSpace,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// ===================== LINK PROVIDER =====================

router.post("/link-provider", protect, async (req, res) => {
  const { provider } = req.body;

  if (!provider || !["google", "password"].includes(provider)) {
    return res.status(400).json({ message: "Valid provider is required" });
  }

  try {
    const dbUser = await User.findById(req.user._id);
    if (!dbUser) {
      return res.status(404).json({ message: "User not found" });
    }
    dbUser.authProviders = ensureProvider(dbUser.authProviders, provider);
    await dbUser.save();

    res.json({
      message: `${provider} provider linked successfully`,
      user: buildUserPayload(dbUser),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});


// ===================== DELETE ACCOUNT =====================

router.delete("/delete", protect, async (req, res) => {
  try {
    await User.findByIdAndDelete(req.user._id);

    res.json({
      message: "Account deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
});




// ===================== USER STATISTICS =====================

router.get("/statistics", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { memSpaceId } = req.query;

  try {
    const memoryQuery = { userId };
    if (memSpaceId) {
      memoryQuery.memSpaceId = memSpaceId;
    }

    const memories = await Memory.find(memoryQuery).sort({ createdAt: 1 });
    
    // Count total memories
    const totalMemories = memories.length;

    // Count total media files across all memories
    let totalMediaFiles = 0;
    memories.forEach(memory => {
      if (memory.media && Array.isArray(memory.media)) {
        totalMediaFiles += memory.media.length;
      }
      // Also count media in timeline
      if (memory.timeline && Array.isArray(memory.timeline)) {
        memory.timeline.forEach(event => {
          if (event.media && Array.isArray(event.media)) {
            totalMediaFiles += event.media.length;
          }
        });
      }
    });

    // Count unique places
    const uniquePlaceKeys = new Set();
    memories.forEach(memory => {
      if (memory.location) {
        uniquePlaceKeys.add(memory.location);
      }
    });
    const totalPlaces = uniquePlaceKeys.size;

    // Count unique people associated with memories
    const uniquePeopleIds = new Set();
    memories.forEach(memory => {
      if (memory.peopleIds && Array.isArray(memory.peopleIds)) {
        memory.peopleIds.forEach(personId => uniquePeopleIds.add(personId));
      }
    });
    const totalPeopleInMemories = uniquePeopleIds.size;

    // Count total people records
    const totalPeopleRecords = await Person.countDocuments({ userId });

    // Use the larger of the two counts for people
    const totalPeople = Math.max(totalPeopleInMemories, totalPeopleRecords);

    // Calculate first and latest memory dates
    let firstMemoryDate = null;
    let latestMemoryDate = null;

    if (memories.length > 0) {
      firstMemoryDate = memories[0].createdAt;
      latestMemoryDate = memories[memories.length - 1].createdAt;
    }

    res.json({
      totalMemories,
      totalMediaFiles,
      totalPlaces,
      totalPeople,
      firstMemoryDate,
      latestMemoryDate,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ===================== RECENT MEMORIES =====================

router.get("/recent-memories", protect, async (req, res) => {
  const userId = req.user._id.toString();
  const { memSpaceId, limit = 5 } = req.query;

  try {
    const memoryQuery = { userId };
    if (memSpaceId) {
      memoryQuery.memSpaceId = memSpaceId;
    }

    const memories = await Memory.find(memoryQuery)
      .sort({ createdAt: -1 })
      .limit(parseInt(limit));

    // Transform memories to include only necessary fields for profile display
    const recentMemories = memories.map(memory => ({
      _id: memory._id,
      title: memory.title,
      coverImage: memory.coverImage,
      location: memory.location,
      dateFormatted: memory.dateFormatted,
      createdAt: memory.createdAt,
      mediaCount: memory.mediaCount || 0,
      memSpaceId: memory.memSpaceId,
    }));

    res.json(recentMemories);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ===================== MEMSPACE OVERVIEW =====================

router.get("/memspace-overview", protect, async (req, res) => {
  const userId = req.user._id.toString();

  try {
    const memSpaces = await MemSpace.find({ userId });

    // Get memory counts for each MemSpace
    const memSpacesWithCounts = await Promise.all(
      memSpaces.map(async (memSpace) => {
        const memoryCount = await Memory.countDocuments({
          userId,
          memSpaceId: memSpace._id.toString(),
        });

        return {
          _id: memSpace._id,
          name: memSpace.name,
          description: memSpace.description,
          icon: memSpace.icon,
          memoryCount,
          isPersonal: memSpace.name.toLowerCase() === "personal",
        };
      })
    );

    res.json(memSpacesWithCounts);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ===================== UPDATE PROFILE =====================

router.put("/profile", protect, async (req, res) => {
  const { name, email } = req.body;
  const userId = req.user._id.toString();

  try {
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Update name if provided
    if (name) {
      user.name = name.trim();
      user.displayName = name.trim();
    }

    // Update email if provided
    if (email) {
      // Check if email is already taken by another user
      const existingUser = await User.findOne({ 
        email: email.toLowerCase().trim(),
        _id: { $ne: userId }
      });
      
      if (existingUser) {
        return res.status(400).json({ message: "Email is already in use by another account" });
      }

      user.email = email.toLowerCase().trim();
    }

    await user.save();

    res.json({
      message: "Profile updated successfully",
      user: buildUserPayload(user),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ===================== CHANGE PASSWORD =====================

router.put("/password", protect, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const userId = req.user._id.toString();

  try {
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Verify current password
    const isPasswordValid = await user.comparePassword(currentPassword);
    if (!isPasswordValid) {
      return res.status(400).json({ message: "Current password is incorrect" });
    }

    // Update password
    user.password = newPassword;
    await user.save();

    res.json({ message: "Password changed successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ===================== UPDATE AVATAR =====================

router.put("/avatar", protect, async (req, res) => {
  const { profilePicture } = req.body;
  const userId = req.user._id.toString();

  try {
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    user.profilePicture = profilePicture || "";
    await user.save();

    res.json({
      message: "Avatar updated successfully",
      user: buildUserPayload(user),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ===================== UPLOAD AVATAR =====================

router.post("/avatar/upload", protect, upload.single("avatar"), async (req, res) => {
  const userId = req.user._id.toString();

  try {
    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    // Validate file type
    if (!req.file.mimetype.startsWith("image/")) {
      return res.status(400).json({ message: "Only image files are allowed" });
    }

    // Upload to Cloudinary
    const folder = `memoryweaver/avatars/${userId}`;
    const result = await uploadBufferToCloudinary(req.file, folder);

    // Update user profile with new avatar URL
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Delete old avatar from Cloudinary if it exists
    if (user.profilePicture) {
      try {
        const publicId = user.profilePicture.split("/").slice(-2).join("/").split(".")[0];
        await cloudinary.uploader.destroy(publicId, { resource_type: "image" });
      } catch (err) {
        console.error("Failed to delete old avatar:", err.message);
      }
    }

    user.profilePicture = result.secure_url;
    await user.save();

    res.json({
      message: "Avatar uploaded successfully",
      user: buildUserPayload(user),
    });
  } catch (error) {
    console.error("Avatar upload error:", error);
    res.status(500).json({ message: error.message || "Failed to upload avatar" });
  }
});

export default router;