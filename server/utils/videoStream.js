import crypto from "crypto";

const MAX_VIDEO_LINK_TTL_SECONDS = 24 * 60 * 60;

function videoStreamSecret() {
  return process.env.VIDEO_STREAM_SECRET || process.env.JWT_SECRET || "";
}

export function createSignedVideoStreamUrl(taskId, req, now = Date.now()) {
  if (!taskId || !videoStreamSecret()) return null;
  const filename = `video_journal_${String(taskId)}.mp4`;
  if (!/^video_journal_[A-Za-z0-9_-]+\.mp4$/.test(filename)) return null;
  const expires = Math.floor(now / 1000) + MAX_VIDEO_LINK_TTL_SECONDS;
  const signature = crypto.createHmac("sha256", videoStreamSecret())
    .update(`${filename}:${expires}`)
    .digest("hex");
  return `${req.protocol}://${req.get("host")}/api/video-journals/stream/${encodeURIComponent(filename)}?expires=${expires}&signature=${signature}`;
}

export function verifySignedVideoStream(filename, expiresValue, signature, now = Date.now()) {
  const secret = videoStreamSecret();
  if (!secret || !/^video_journal_[A-Za-z0-9_-]+\.mp4$/.test(filename)) return false;
  const expires = Number(expiresValue);
  const nowSeconds = Math.floor(now / 1000);
  if (!Number.isInteger(expires) || expires < nowSeconds || expires > nowSeconds + MAX_VIDEO_LINK_TTL_SECONDS) return false;
  if (!/^[a-f0-9]{64}$/i.test(String(signature || ""))) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${filename}:${expires}`).digest();
  const received = Buffer.from(String(signature), "hex");
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
}
