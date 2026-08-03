import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Root: <project-root>/uploads/memories
const UPLOAD_ROOT = path.join(__dirname, "..", "uploads", "memories");

// Turns "Summer Vacation 2026!" into "summer-vacation-2026" so it's safe
// to use as a folder name on disk and in a URL.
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

// Every user's albums live under their own folder, so two different users
// can both have an album called "Goa Trip" without colliding:
//   uploads/memories/<userId>/<album-slug>/<file>
export function getAlbumFolder(userId, album) {
  return path.join(UPLOAD_ROOT, String(userId), slugifyAlbum(album));
}

// Same path, but as a URL-friendly relative string (forward slashes,
// no leading slash) — used to build the public URL for each file.
export function getAlbumUrlPath(userId, album) {
  return `${userId}/${slugifyAlbum(album)}`;
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      const userId = req.user?._id;
      if (!userId) {
        // protect middleware should always run before upload — if this
        // fires, check the middleware order in routes/memories.js
        return cb(new Error("No authenticated user found for this upload"));
      }

      // IMPORTANT: this only works because the frontend appends the
      // "album" text field to FormData BEFORE appending any files.
      // Multer/busboy parses multipart fields in order, so req.body.album
      // is already populated by the time a file part is processed.
      const album = req.body?.album;
      if (!album || !album.trim()) {
        return cb(new Error("Album name is required before uploading media"));
      }

      const dir = getAlbumFolder(userId, album);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    } catch (err) {
      cb(err);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    cb(null, safeName);
  },
});

// Basic guardrails: images + videos only, 100MB per file cap
const ALLOWED_MIME = /^(image|video)\//;

function fileFilter(req, file, cb) {
  if (ALLOWED_MIME.test(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Unsupported file type: ${file.mimetype}`));
  }
}

export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB
  },
});

export { UPLOAD_ROOT };
