import multer from "multer";
import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Turns "Summer Vacation 2026!" into "summer-vacation-2026" so it's safe
// to use as a folder name on Cloudinary.
export function slugifyAlbum(name) {
  const slug = (name || "")
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "untitled";
}

// Every user's albums live under their own Cloudinary folder:
//   memoryweaver/<userId>/<album-slug>/<file>
export function getAlbumUrlPath(userId, album) {
  return `${userId}/${slugifyAlbum(album)}`;
}

// Basic guardrails: images + videos only, 100MB per file cap
const ALLOWED_MIME = /^(image|video)\//;

function fileFilter(req, file, cb) {
  if (ALLOWED_MIME.test(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Unsupported file type: ${file.mimetype}`));
  }
}

// Files are held in memory (as a Buffer) instead of written to disk.
// We then stream that buffer straight to Cloudinary ourselves in the
// route handler — see uploadBufferToCloudinary below.
export const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB
  },
});

// Uploads a single in-memory file buffer to Cloudinary and resolves with
// Cloudinary's response (which includes secure_url and public_id).
export function uploadBufferToCloudinary(file, folder) {
  return new Promise((resolve, reject) => {
    const isVideo = file.mimetype && file.mimetype.startsWith("video");
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: isVideo ? "video" : "image",
        timeout: 120000, // 2-minute timeout for Cloudinary upload
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    stream.end(file.buffer);
  });
}

export { cloudinary };