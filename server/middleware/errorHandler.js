import multer from "multer";
import mongoose from "mongoose";

/**
 * Sanitizes technical error messages to prevent leaking database,
 * infrastructure, credentials, or filesystem paths to the client.
 */
export function sanitizeErrorMessage(err, defaultMessage = "Something went wrong. Please try again.") {
  if (!err) return defaultMessage;
  const msg = typeof err === "string" ? err : err.message || "";

  // If message contains sensitive or raw infrastructure patterns, return safe fallback
  const sensitivePatterns = [
    /mongo/i,
    /mongoose/i,
    /cast to objectid/i,
    /econnrefused/i,
    /redis/i,
    /celery/i,
    /rabbitmq/i,
    /cloudinary/i,
    /password/i,
    /secret/i,
    /token/i,
    /jwt/i,
    /traceback/i,
    /node_modules/i,
    /at\s+\w+\s+\(/i, // Stack trace lines
    /c:\\/i, // Windows paths
    /\/var\//i,
    /\/usr\//i,
  ];

  for (const pattern of sensitivePatterns) {
    if (pattern.test(msg)) {
      return defaultMessage;
    }
  }

  // If safe and reasonably short, return it
  if (msg.length > 0 && msg.length <= 300) {
    return msg;
  }

  return defaultMessage;
}

/**
 * Global Express error handling middleware.
 * Guarantees every unhandled error returns a clean, safe JSON response.
 */
export function errorHandler(err, req, res, next) {
  // Always log full technical details server-side for diagnostics
  console.error(`[ServerError] ${req.method} ${req.originalUrl}:`, err);

  if (res.headersSent) {
    return next(err);
  }

  // 1. Multer file upload errors
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        message: "File size exceeds the 100MB limit. Please upload a smaller file.",
        code: "FILE_TOO_LARGE",
      });
    }
    return res.status(400).json({
      message: "File upload failed. Please verify your file and try again.",
      code: "UPLOAD_ERROR",
    });
  }

  // 2. Multer fileFilter custom errors (e.g. Unsupported file type or Legacy Office format)
  if (err.message && (err.message.includes("Unsupported file type") || err.message.includes("Legacy Office format"))) {
    return res.status(400).json({
      message: err.message,
      code: "INVALID_FILE_TYPE",
    });
  }

  // 3. Mongoose CastError (invalid ObjectId parameter or query)
  if (err instanceof mongoose.Error.CastError || err.name === "CastError") {
    return res.status(404).json({
      message: "Resource not found",
      code: "RESOURCE_NOT_FOUND",
    });
  }

  // 4. Mongoose ValidationError
  if (err instanceof mongoose.Error.ValidationError || err.name === "ValidationError") {
    const firstField = Object.values(err.errors || {})[0]?.message;
    return res.status(400).json({
      message: firstField || "Validation failed. Please check your input.",
      code: "VALIDATION_ERROR",
    });
  }

  // 5. JSON Parse Syntax Error (malformed body)
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      message: "Malformed JSON payload.",
      code: "MALFORMED_JSON",
    });
  }

  // 6. Explicit HTTP status assigned to error
  const statusCode = Number.isInteger(err.status) && err.status >= 400 && err.status < 600
    ? err.status
    : 500;

  const safeMessage = statusCode < 500
    ? (err.message || "Request could not be processed.")
    : sanitizeErrorMessage(err, "Something went wrong. Please try again.");

  return res.status(statusCode).json({
    message: safeMessage,
    code: statusCode === 500 ? "SERVER_ERROR" : "CLIENT_ERROR",
  });
}
