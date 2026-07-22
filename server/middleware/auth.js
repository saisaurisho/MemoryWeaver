import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { isMongoConnected, fallbackUsers } from "../models/fallbackDb.js";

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
      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET || "fallback_secret_key"
      );

      // Get user
      if (isMongoConnected()) {
        req.user = await User.findById(decoded.id).select("-password");
      } else {
        const found = fallbackUsers.find((u) => u.id === decoded.id);
        if (found) {
          req.user = { _id: found.id, name: found.name, email: found.email };
        }
      }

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
