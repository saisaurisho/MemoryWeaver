import assert from "node:assert/strict";
import { createSignedVideoStreamUrl, verifySignedVideoStream } from "../utils/videoStream.js";

process.env.VIDEO_STREAM_SECRET = "test-only-video-stream-secret";
const now = Date.UTC(2026, 9, 7, 0, 0, 0);
const request = { protocol: "http", get: () => "localhost:5000" };
const url = createSignedVideoStreamUrl("task_123", request, now);
assert.ok(url, "valid task ID should produce a signed stream URL");
const parsed = new URL(url);
const filename = decodeURIComponent(parsed.pathname.split("/").at(-1));
assert.equal(verifySignedVideoStream(filename, parsed.searchParams.get("expires"), parsed.searchParams.get("signature"), now), true);
assert.equal(verifySignedVideoStream(filename, parsed.searchParams.get("expires"), "0".repeat(64), now), false);
assert.equal(verifySignedVideoStream(filename, String(Math.floor(now / 1000) - 1), parsed.searchParams.get("signature"), now), false);
assert.equal(createSignedVideoStreamUrl("../private", request, now), null);
console.log("[PASS] Video journal streams require a valid, unexpired capability signature");
