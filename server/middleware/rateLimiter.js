
import { rateLimit } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import { createClient } from "redis";

const redisClient = createClient({
  url: process.env.REDIS_URL || "redis://localhost:6379",
  RESP: 2,
});

redisClient.on("error", (err) => {
  console.error("Rate limiter Redis error:", err.message);
});

export async function connectRateLimiterRedis() {
  if (!redisClient.isOpen) {
    await redisClient.connect();
  }

  console.log("Rate limiter Redis connected");
}

function createRedisStore() {
  return new RedisStore({
    sendCommand: (...args) => redisClient.sendCommand(args),
  });
}
let memoryAdditionLimiterInstance;

export function memoryAdditionLimiter(req, res, next) {
  if (!memoryAdditionLimiterInstance) {
    return res.status(503).json({
      error: "Memory rate limiter is not ready.",
    });
  }

  return memoryAdditionLimiterInstance(req, res, next);
}

export function createRateLimiters() {
  if (!redisClient.isReady) {
    throw new Error("Redis must be connected before creating rate limiters");
  }

//   const generalLimiter = rateLimit({
//     windowMs: 60 * 1000,
//     limit: 100,
//     standardHeaders: "draft-8",
//     legacyHeaders: false,
//     store: createRedisStore(),
//     message: {
//       error: "Too many requests. Please try again later.",
//     },
//   });

//   const aiLimiter = rateLimit({
//     windowMs: 60 * 1000,
//     limit: 10,
//     standardHeaders: "draft-8",
//     legacyHeaders: false,
//     store: createRedisStore(),
//     message: {
//       error: "Too many AI requests. Please try again later.",
//     },
//   });
  const memoryAdditionLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    limit: 3,            // 10 memory additions per minute
    standardHeaders: "draft-8",
    legacyHeaders: false,
    store: createRedisStore(),
    message: {
        error: "Too many memory additions. Please try again later.",
    },
    });
    

  return { memoryAdditionLimiter};
}
