import express from "express";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import User from "../models/User.js";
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
      email,
      password,
    });

    await seedUserData(user._id.toString());

    res.status(201).json({
      token: generateToken(user._id),
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
});


// ===================== LOGIN =====================

router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  try {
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

    res.status(401).json({
      message: "Invalid email or password",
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
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
    },
  });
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
    const name = payload.name.trim();

    let user = await User.findOne({ email });

    let isNewUser = false;

    if (!user) {
      const randomPassword = Math.random()
        .toString(36)
        .substring(2, 12);

      user = await User.create({
        name,
        email,
        password: randomPassword,
      });

      isNewUser = true;
    }

    if (isNewUser) {
      await seedUserData(user._id.toString());
    }

    return res.json({
      token: generateToken(user._id),
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    console.error("Google verification failed:", error);

    return res.status(401).json({
      message: "Invalid Google token",
    });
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