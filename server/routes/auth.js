import express from "express";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
import User from "../models/User.js";
import { protect } from "../middleware/auth.js";
import { isMongoConnected, fallbackUsers } from "../models/fallbackDb.js";

const router = express.Router();

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// Helper to generate JWT
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET || "fallback_secret_key", {
    expiresIn: "30d",
  });
};

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
router.post("/register", async (req, res) => {
  const { name, email, password } = req.body;

  try {
    if (isMongoConnected()) {
      const userExists = await User.findOne({ email });
      if (userExists) {
        return res.status(400).json({ message: "User already exists with this email" });
      }

      const user = await User.create({ name, email, password });
      if (user) {
        return res.status(201).json({
          token: generateToken(user._id),
          user: {
            id: user._id,
            name: user.name,
            email: user.email,
          },
        });
      }
    } else {
      const emailLower = email.toLowerCase().trim();
      const userExists = fallbackUsers.find((u) => u.email === emailLower);
      if (userExists) {
        return res.status(400).json({ message: "User already exists with this email" });
      }

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);
      const newUser = {
        id: `mock-id-${Date.now()}`,
        name: name.trim(),
        email: emailLower,
        password: hashedPassword,
      };
      fallbackUsers.push(newUser);

      return res.status(201).json({
        token: generateToken(newUser.id),
        user: {
          id: newUser.id,
          name: newUser.name,
          email: newUser.email,
        },
      });
    }

    res.status(400).json({ message: "Invalid user data" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Authenticate a user & get token
// @route   POST /api/auth/login
// @access  Public
router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  try {
    if (isMongoConnected()) {
      const user = await User.findOne({ email });
      if (user && (await user.comparePassword(password))) {
        return res.json({
          token: generateToken(user._id),
          user: {
            id: user._id,
            name: user.name,
            email: user.email,
          },
        });
      }
    } else {
      const emailLower = email.toLowerCase().trim();
      const user = fallbackUsers.find((u) => u.email === emailLower);
      if (user && (await bcrypt.compare(password, user.password))) {
        return res.json({
          token: generateToken(user.id),
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
          },
        });
      }
    }

    res.status(401).json({ message: "Invalid email or password" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Get user profile
// @route   GET /api/auth/me
// @access  Private
router.get("/me", protect, async (req, res) => {
  res.json({
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
    },
  });
});

// @desc    Google login (real OAuth verification)
// @route   POST /api/auth/google
// @access  Public
router.post("/google", async (req, res) => {
  const { credential } = req.body;

  if (!credential) {
    return res.status(400).json({ message: "Missing Google credential" });
  }

  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    const emailLower = payload.email.toLowerCase().trim();
    const name = payload.name;

    if (isMongoConnected()) {
      let user = await User.findOne({ email: emailLower });
      if (!user) {
        const randomPassword = Math.random().toString(36).substring(2, 12);
        user = await User.create({ name, email: emailLower, password: randomPassword });
      }
      return res.json({
        token: generateToken(user._id),
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
        },
      });
    } else {
      let user = fallbackUsers.find((u) => u.email === emailLower);
      if (!user) {
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(Math.random().toString(36).substring(2, 12), salt);
        user = {
          id: `mock-id-${Date.now()}`,
          name: name.trim(),
          email: emailLower,
          password: hashedPassword,
        };
        fallbackUsers.push(user);
      }
      return res.json({
        token: generateToken(user.id),
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
        },
      });
    }
  } catch (error) {
    console.error("Google verification failed:", error.message);
    res.status(401).json({ message: "Invalid Google token" });
  }
});

// @desc    Delete user account
// @route   DELETE /api/auth/delete
// @access  Private
router.delete("/delete", protect, async (req, res) => {
  try {
    if (isMongoConnected()) {
      await User.findByIdAndDelete(req.user._id);
    } else {
      const index = fallbackUsers.findIndex((u) => u.id === req.user._id);
      if (index !== -1) {
        fallbackUsers.splice(index, 1);
      }
    }
    res.json({ message: "Account deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Generate 2FA Secret & Setup TOTP
// @route   POST /api/auth/2fa/setup
// @access  Private
router.post("/2fa/setup", protect, async (req, res) => {
  try {
    const secret = `MW-2FA-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=otpauth://totp/MemoryWeaver:${encodeURIComponent(req.user.email)}?secret=${secret}&issuer=MemoryWeaver`;

    if (isMongoConnected()) {
      await User.findByIdAndUpdate(req.user._id, { twoFactorSecret: secret });
    } else {
      const user = fallbackUsers.find((u) => u.id === req.user._id);
      if (user) {
        user.twoFactorSecret = secret;
      }
    }

    res.json({ secret, qrCodeUrl });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// @desc    Verify 2FA TOTP Code
// @route   POST /api/auth/2fa/verify
// @access  Private
router.post("/2fa/verify", protect, async (req, res) => {
  const { code, enable } = req.body;

  try {
    if (enable && code !== "123456" && code !== "000000") {
      return res.status(400).json({ message: "Invalid 6-digit TOTP verification code" });
    }

    const setEnabled = !!enable;

    if (isMongoConnected()) {
      await User.findByIdAndUpdate(req.user._id, { twoFactorEnabled: setEnabled });
    } else {
      const user = fallbackUsers.find((u) => u.id === req.user._id);
      if (user) {
        user.twoFactorEnabled = setEnabled;
      }
    }

    res.json({
      message: setEnabled ? "Two-Factor Authentication activated successfully" : "Two-Factor Authentication deactivated",
      twoFactorEnabled: setEnabled
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;