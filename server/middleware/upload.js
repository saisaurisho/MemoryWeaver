import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import { getCloudinaryResourceType, ALL_MEDIA_EXTENSIONS } from "../utils/media.js";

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
const ALLOWED_EXTENSIONS = ALL_MEDIA_EXTENSIONS;

const LEGACY_DOCUMENT_EXTENSIONS = ['.doc', '.ppt', '.xls'];

function fileFilter(req, file, cb) {
  const ext = file.originalname?.toLowerCase().match(/\.[^.]+$/)?.[0];
  if (ext && LEGACY_DOCUMENT_EXTENSIONS.includes(ext)) {
    return cb(new Error(`Legacy Office format (${ext}) is not supported. Please convert to modern OpenXML (.docx, .pptx, .xlsx) or PDF before uploading.`));
  }

  const mimeAllowed = ALLOWED_MIME.test(file.mimetype);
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
// Defaults to authenticated delivery type for protected user media.
export function uploadBufferToCloudinary(file, folder, options = {}) {
  return new Promise((resolve, reject) => {
    const resourceType = options.resource_type || getCloudinaryResourceType({
      mimetype: file.mimetype,
      originalname: file.originalname,
    });
    const deliveryType = options.type || "authenticated";

    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: resourceType,
        type: deliveryType,
        timeout: 120000, // 2-minute timeout for Cloudinary upload
        ...options,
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
