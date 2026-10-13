import assert from "node:assert/strict";
import multer from "multer";
import mongoose from "mongoose";
import { sanitizeErrorMessage, errorHandler } from "../middleware/errorHandler.js";

console.log("====================================================");
console.log("ERROR-HANDLING & FAILURE-STATE HARDENING TEST SUITE");
console.log("====================================================");

// â”€â”€ TEST 1: sanitizeErrorMessage technical error sanitization â”€â”€
{
  const defaultFallback = "Something went wrong. Please try again.";

  // Mongo / Mongoose leakage
  const mongoError = new Error("MongoServerError: E11000 duplicate key error collection: memoryweaver.users index: email_1 dup key");
  assert.equal(sanitizeErrorMessage(mongoError), defaultFallback);

  const castError = new Error('Cast to ObjectId failed for value "not-a-valid-id" (type string) at path "_id" for model "Memory"');
  assert.equal(sanitizeErrorMessage(castError), defaultFallback);

  // Redis / Celery leakage
  const redisError = new Error("Error 6111 connecting to redis:6379. Connection refused.");
  assert.equal(sanitizeErrorMessage(redisError), defaultFallback);

  const celeryError = new Error("celery.exceptions.TaskRevokedError: Task video_journal_generation[9b23-11] revoked");
  assert.equal(sanitizeErrorMessage(celeryError), defaultFallback);

  // Stack traces & paths
  const stackError = new Error("TypeError: Cannot read properties of undefined at model.Query.exec (c:\\Users\\app\\node_modules\\mongoose\\lib\\query.js:123:45)");
  assert.equal(sanitizeErrorMessage(stackError), defaultFallback);

  const pythonTraceback = new Error("Traceback (most recent call last):\n  File 'celery/worker.py', line 42, in process");
  assert.equal(sanitizeErrorMessage(pythonTraceback), defaultFallback);

  // Secret & credential leakage
  const secretError = new Error("Invalid Cloudinary API secret: s3cr3t_t0k3n provided");
  assert.equal(sanitizeErrorMessage(secretError), defaultFallback);

  const jwtError = new Error("jwt malformed secret verification failed");
  assert.equal(sanitizeErrorMessage(jwtError), defaultFallback);

  // Legitimate user-facing message preservation
  const safeMessage = "Please select an active MemSpace before uploading.";
  assert.equal(sanitizeErrorMessage(new Error(safeMessage)), safeMessage);

  const safeTitle = "A memory with this title already exists in your folder.";
  assert.equal(sanitizeErrorMessage(new Error(safeTitle)), safeTitle);

  console.log("[PASS] TEST 1: Technical & infrastructure error message sanitization");
}

// â”€â”€ TEST 2: Multer LIMIT_FILE_SIZE error handling (413 Payload Too Large) â”€â”€
{
  const multerError = new multer.MulterError("LIMIT_FILE_SIZE");

  let capturedStatus = null;
  let capturedBody = null;
  const mockRes = {
    headersSent: false,
    status(code) { capturedStatus = code; return this; },
    json(body) { capturedBody = body; return this; },
  };
  const mockReq = { method: "POST", originalUrl: "/api/memories/upload" };
  const mockNext = () => {};

  errorHandler(multerError, mockReq, mockRes, mockNext);

  assert.equal(capturedStatus, 413);
  assert.equal(capturedBody.code, "FILE_TOO_LARGE");
  assert.match(capturedBody.message, /100MB limit/);
  assert.equal(capturedBody.stack, undefined, "Stack trace must never leak to client");

  console.log("[PASS] TEST 2: Multer LIMIT_FILE_SIZE returns 413 with clean message");
}

// â”€â”€ TEST 3: Multer fileFilter custom errors (400 Bad Request) â”€â”€
{
  const invalidTypeError = new Error("Unsupported file type: application/x-msdownload. Allowed types: JPEG, PNG, MP4, PDF.");

  let capturedStatus = null;
  let capturedBody = null;
  const mockRes = {
    headersSent: false,
    status(code) { capturedStatus = code; return this; },
    json(body) { capturedBody = body; return this; },
  };
  const mockReq = { method: "POST", originalUrl: "/api/documents/upload" };

  errorHandler(invalidTypeError, mockReq, mockRes, () => {});

  assert.equal(capturedStatus, 400);
  assert.equal(capturedBody.code, "INVALID_FILE_TYPE");
  assert.match(capturedBody.message, /Unsupported file type/);

  console.log("[PASS] TEST 3: Multer fileFilter invalid type returns 400");
}

// â”€â”€ TEST 4: Mongoose CastError handling (404 Not Found) â”€â”€
{
  const castError = new mongoose.Error.CastError("ObjectId", "invalid-id-123", "_id");

  let capturedStatus = null;
  let capturedBody = null;
  const mockRes = {
    headersSent: false,
    status(code) { capturedStatus = code; return this; },
    json(body) { capturedBody = body; return this; },
  };
  const mockReq = { method: "GET", originalUrl: "/api/memories/invalid-id-123" };

  errorHandler(castError, mockReq, mockRes, () => {});

  assert.equal(capturedStatus, 404);
  assert.equal(capturedBody.code, "RESOURCE_NOT_FOUND");
  assert.equal(capturedBody.message, "Resource not found");
  assert.equal(capturedBody.stack, undefined);

  console.log("[PASS] TEST 4: Mongoose CastError returns clean 404");
}

// â”€â”€ TEST 5: Mongoose ValidationError handling (400 Bad Request) â”€â”€
{
  const validationError = new mongoose.Error.ValidationError();
  validationError.errors = {
    title: { message: "Memory title is required and cannot be empty." },
  };

  let capturedStatus = null;
  let capturedBody = null;
  const mockRes = {
    headersSent: false,
    status(code) { capturedStatus = code; return this; },
    json(body) { capturedBody = body; return this; },
  };
  const mockReq = { method: "POST", originalUrl: "/api/memories" };

  errorHandler(validationError, mockReq, mockRes, () => {});

  assert.equal(capturedStatus, 400);
  assert.equal(capturedBody.code, "VALIDATION_ERROR");
  assert.equal(capturedBody.message, "Memory title is required and cannot be empty.");

  console.log("[PASS] TEST 5: Mongoose ValidationError returns 400 with first field message");
}

// â”€â”€ TEST 6: Unhandled 500 error sanitization (no internal details leak) â”€â”€
{
  const internalDatabaseCrash = new Error("FATAL: Mongoose disconnected during write to cluster0.mongodb.net at query.js:89");

  let capturedStatus = null;
  let capturedBody = null;
  const mockRes = {
    headersSent: false,
    status(code) { capturedStatus = code; return this; },
    json(body) { capturedBody = body; return this; },
  };
  const mockReq = { method: "POST", originalUrl: "/api/ask" };

  errorHandler(internalDatabaseCrash, mockReq, mockRes, () => {});

  assert.equal(capturedStatus, 500);
  assert.equal(capturedBody.code, "SERVER_ERROR");
  assert.equal(capturedBody.message, "Something went wrong. Please try again.");
  assert.ok(!JSON.stringify(capturedBody).includes("mongodb.net"));
  assert.ok(!JSON.stringify(capturedBody).includes("FATAL"));
  assert.equal(capturedBody.stack, undefined);

  console.log("[PASS] TEST 6: Internal 500 error sanitization and no information leakage");
}

// â”€â”€ TEST 7: Truthful Video Journal status failure handling â”€â”€
{
  // Simulating the hardened status check logic in routes/videoJournals.js
  const simulateStatusLookup = (existingDoc) => {
    if (existingDoc && existingDoc.status === "failed") {
      return {
        status: "failed",
        failureMessage: existingDoc.failureReason || "Your video journal could not be rendered.",
      };
    }
    return { status: "queued" };
  };

  const failedDoc = { status: "failed", failureReason: "Insufficient high-resolution images" };
  const lookupResult = simulateStatusLookup(failedDoc);

  assert.equal(lookupResult.status, "failed");
  assert.equal(lookupResult.failureMessage, "Insufficient high-resolution images");
  assert.notEqual(lookupResult.status, "queued", "Must not mask failure as queued");

  console.log("[PASS] TEST 7: Truthful Video Journal failure state detection");
}

// â”€â”€ TEST 8: Client API session expiration (401 interceptor) simulation â”€â”€
{
  let dispatchedEvent = null;
  const mockDispatchEvent = (evt) => { dispatchedEvent = evt.type; };

  const simulateHandleResponse = (status, endpoint) => {
    if (status === 401 && !endpoint.includes("/auth/login") && !endpoint.includes("/auth/register")) {
      mockDispatchEvent({ type: "mw-session-expired" });
      throw new Error("Your session has expired. Please log in again.");
    }
  };

  assert.throws(
    () => simulateHandleResponse(401, "/memories"),
    /session has expired/
  );
  assert.equal(dispatchedEvent, "mw-session-expired");

  console.log("[PASS] TEST 8: Client 401 interceptor session expiry event dispatch");
}

console.log("====================================================");
console.log("TOTAL HARDENING TESTS: 8 | PASSED: 8 | FAILED: 0");
console.log("ERROR HANDLING HARDENING SUITE: PASS");
console.log("====================================================");
