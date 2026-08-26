import jwt from "jsonwebtoken";
import User from "../models/User.js";

export const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    try {
      // Get token from header
      token = req.headers.authorization.split(" ")[1];

      // Verify token
      const jwtSecret = process.env.JWT_SECRET;
      if (!jwtSecret) {
        throw new Error("JWT_SECRET must be set in environment variables.");
      }

      const decoded = jwt.verify(
        token,
        jwtSecret
      );

      // Get user from database
      req.user = await User.findById(decoded.id).select("-password");

      if (!req.user) {
        return res.status(401).json({ message: "User not found, unauthorized" });
      }

      next();
    } catch (error) {
      console.error(error);
      res.status(401).json({ message: "Not authorized, token failed" });
    }
  }

  if (!token) {
    res.status(401).json({ message: "Not authorized, no token" });
  }
};
// For trusted internal/server-to-server calls only (e.g. the Python
// pipeline). Not tied to any user session, never expires, and is NOT
// meant to be exposed to any client-facing route.
export const protectService = (req, res, next) => {
  const serviceKey = req.headers["x-service-key"];

  if (!process.env.SERVICE_API_KEY) {
    console.error("SERVICE_API_KEY is not set in environment variables.");
    return res.status(500).json({ message: "Service auth not configured" });
  }

  if (!serviceKey || serviceKey !== process.env.SERVICE_API_KEY) {
    return res.status(401).json({ message: "Not authorized, invalid service key" });
  }

  next();
};