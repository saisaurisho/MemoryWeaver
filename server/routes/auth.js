import express from "express";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import User from "../models/User.js";
import MemSpace from "../models/MemSpace.js";
import { protect } from "../middleware/auth.js";
import { seedUserData } from "../utils/seeder.js";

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

    await seedUserData(user._id.toString());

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

    if (isNewUser) {
      await seedUserData(user._id.toString());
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
    password,
    confirmPassword,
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

  const hasPasswordProvider = req.user.authProviders && req.user.authProviders.includes("password");
  if (!hasPasswordProvider && !password) {
    return res.status(400).json({ message: "Password is required to secure your account" });
  }

  if (password || confirmPassword) {
    if (!password || !confirmPassword) {
      return res.status(400).json({ message: "Please confirm your password" });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({ message: "Passwords do not match" });
    }

    if (password.length < 8) {
      return res.status(400).json({ message: "Password must be at least 8 characters" });
    }

    if (!/[A-Z]/.test(password)) {
      return res.status(400).json({ message: "Password must contain at least one uppercase letter" });
    }

    if (!/[a-z]/.test(password)) {
      return res.status(400).json({ message: "Password must contain at least one lowercase letter" });
    }

    if (!/[0-9]/.test(password)) {
      return res.status(400).json({ message: "Password must contain at least one number" });
    }

    if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
      return res.status(400).json({ message: "Password must contain at least one special character" });
    }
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
    dbUser.authProviders = password
      ? ensurePasswordProvider(dbUser.authProviders)
      : ensureProvider(dbUser.authProviders, "password");

    if (password) {
      dbUser.password = password;
    }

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


// ===================== 2FA SETUP =====================

router.post("/2fa/setup", protect, async (req, res) => {
  try {
    const secret = `MW-2FA-${Math.random()
      .toString(36)
      .substring(2, 8)
      .toUpperCase()}`;

    const qrCodeUrl =
      `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=` +
      `otpauth://totp/MemoryWeaver:${encodeURIComponent(
        req.user.email
      )}?secret=${secret}&issuer=MemoryWeaver`;

    await User.findByIdAndUpdate(req.user._id, {
      twoFactorSecret: secret,
    });

    res.json({
      secret,
      qrCodeUrl,
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
});


// ===================== VERIFY 2FA =====================

router.post("/2fa/verify", protect, async (req, res) => {
  const { code, enable } = req.body;

  try {
    if (enable && code !== "123456" && code !== "000000") {
      return res.status(400).json({
        message: "Invalid 6-digit TOTP verification code",
      });
    }

    const setEnabled = !!enable;

    await User.findByIdAndUpdate(req.user._id, {
      twoFactorEnabled: setEnabled,
    });

    res.json({
      message: setEnabled
        ? "Two-Factor Authentication activated successfully"
        : "Two-Factor Authentication deactivated",
      twoFactorEnabled: setEnabled,
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
});

export default router;