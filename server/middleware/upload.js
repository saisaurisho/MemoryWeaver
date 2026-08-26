import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import { getCloudinaryResourceType } from "../utils/media.js";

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

// Expanded media support: images, videos, audio, PDFs, documents, archives
// 100MB per file cap
const ALLOWED_MIME = /^(image|video|audio|application|text)\//;
const ALLOWED_EXTENSIONS = [
  // Images
  '.jpg', '.jpeg', '.png', '.webp', '.gif', '.heic', '.heif', '.avif', '.svg',
  // Videos
  '.mp4', '.webm', '.mov', '.avi', '.mkv', '.m4v',
  // Audio
  '.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac',
  // Documents
  '.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.txt', '.csv',
  // Archives
  '.zip', '.rar'
];

function fileFilter(req, file, cb) {
  const mimeAllowed = ALLOWED_MIME.test(file.mimetype);
  const ext = file.originalname.toLowerCase().match(/\.[^.]+$/)?.[0];
  const extAllowed = ext && ALLOWED_EXTENSIONS.includes(ext);

  if (mimeAllowed || extAllowed) {
    cb(null, true);
  } else {
    cb(new Error(`Unsupported file type: ${file.mimetype || file.originalname}`));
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
<<<<<<< HEAD
    const resourceType = getCloudinaryResourceType({
      mimetype: file.mimetype,
      originalname: file.originalname,
    });

    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: resourceType,
=======
    const isVideo = file.mimetype && file.mimetype.startsWith("video");
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: isVideo ? "video" : "image",
        timeout: 120000, // 2-minute timeout for Cloudinary upload
>>>>>>> 5485422cd1314fbc07567fa8a0cf95d7e8516fd7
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
