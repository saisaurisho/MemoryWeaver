import { v2 as cloudinary } from "cloudinary";

// Ensure cloudinary is configured
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const DEFAULT_LINK_EXPIRY_SECONDS = 24 * 60 * 60; // 24 hours

export function isCloudinaryUrl(url) {
  return typeof url === "string" && (url.includes("res.cloudinary.com") || url.includes("api.cloudinary.com"));
}

export function parseCloudinaryMetadata(url) {
  if (!isCloudinaryUrl(url)) return null;

  try {
    const cleanUrl = url.split("?")[0].split("#")[0];
    // Pattern: /res.cloudinary.com/<cloud>/<resource_type>/<delivery_type>/(s--<sig>--/)?(transformation/)?(v<version>/)?<public_id>(.<ext>)?
    const match = cleanUrl.match(
      /https?:\/\/res\.cloudinary\.com\/[^/]+\/(image|video|raw)\/(upload|authenticated)\/(?:s--[^/]+--\/)?(?:v\d+\/)?(.+)$/
    );

    if (match) {
      const resourceType = match[1];
      const deliveryType = match[2];
      let pathPart = match[3];

      // If transformations exist before public_id, strip known patterns like c_fill,... or so_auto,...
      // In MemoryWeaver, public IDs always start with memoryweaver/
      const mwIndex = pathPart.indexOf("memoryweaver/");
      if (mwIndex !== -1) {
        pathPart = pathPart.substring(mwIndex);
      }

      // Strip file extension if image or video
      let format = "";
      const extMatch = pathPart.match(/\.([a-zA-Z0-9]+)$/);
      if (extMatch) {
        format = extMatch[1].toLowerCase();
        if (resourceType !== "raw") {
          pathPart = pathPart.replace(/\.[^.]+$/, "");
        }
      }

      return {
        resourceType,
        deliveryType,
        publicId: pathPart,
        format,
      };
    }
  } catch (err) {
    console.error("[cloudinarySecurity] Failed to parse Cloudinary URL:", err.message);
  }

  return null;
}

export function generateSignedMediaUrl({
  publicId,
  resourceType = "image",
  deliveryType = "authenticated",
  format = "",
  transformation = undefined,
  expiresSeconds = DEFAULT_LINK_EXPIRY_SECONDS,
} = {}) {
  if (!publicId) return "";

  // If Cloudinary credentials are not configured, fallback safely
  if (!process.env.CLOUDINARY_API_SECRET || !process.env.CLOUDINARY_CLOUD_NAME) {
    return "";
  }

  try {
    const options = {
      resource_type: resourceType,
      type: deliveryType,
      sign_url: true,
      secure: true,
    };

    if (format && resourceType !== "raw") {
      options.format = format;
    }

    if (transformation) {
      options.transformation = transformation;
    }

    const signedUrl = cloudinary.url(publicId, options);
    return signedUrl;
  } catch (err) {
    console.error(`[cloudinarySecurity] Error generating signed URL for ${publicId}:`, err.message);
    return "";
  }
}

export function generateSignedVideoPosterUrl({
  publicId,
  deliveryType = "authenticated",
  width = 800,
  height = 600,
} = {}) {
  if (!publicId) return "";

  return generateSignedMediaUrl({
    publicId: publicId.replace(/\.[^.]+$/, ""),
    resourceType: "video",
    deliveryType,
    format: "jpg",
    transformation: [
      { start_offset: "auto", width, height, crop: "fill" },
    ],
  });
}

export function generateExpiringDownloadUrl({
  publicId,
  format = "",
  resourceType = "raw",
  deliveryType = "authenticated",
  expiresSeconds = DEFAULT_LINK_EXPIRY_SECONDS,
} = {}) {
  if (!publicId || !process.env.CLOUDINARY_API_SECRET) return "";

  try {
    const expiresAt = Math.floor(Date.now() / 1000) + expiresSeconds;
    return cloudinary.utils.private_download_url(publicId, format, {
      resource_type: resourceType,
      type: deliveryType,
      expires_at: expiresAt,
    });
  } catch (err) {
    console.error(`[cloudinarySecurity] Error generating expiring download URL for ${publicId}:`, err.message);
    return "";
  }
}

export function signMediaItem(item, defaultDeliveryType = "authenticated") {
  if (!item) return item;
  const rawItem = typeof item.toObject === "function" ? item.toObject() : { ...item };

  let publicId = rawItem.publicId;
  let resourceType = rawItem.resourceType;
  let deliveryType = defaultDeliveryType;

  if (rawItem.url && isCloudinaryUrl(rawItem.url)) {
    const meta = parseCloudinaryMetadata(rawItem.url);
    if (meta) {
      if (!publicId) publicId = meta.publicId;
      if (!resourceType) resourceType = meta.resourceType;
      deliveryType = meta.deliveryType;
    }
  }

  // Normalize resourceType
  if (!resourceType) {
    if (rawItem.mimeType?.startsWith("video/") || /\.(mp4|mov|webm|mkv)$/i.test(rawItem.url || "")) {
      resourceType = "video";
    } else if (rawItem.mimeType?.startsWith("image/") || /\.(jpg|jpeg|png|webp|gif|heic)$/i.test(rawItem.url || "")) {
      resourceType = "image";
    } else {
      resourceType = "raw";
    }
  }

  if (!publicId) {
    // If not a Cloudinary asset (e.g. local /uploads/ or external unsplash), return as-is
    return rawItem;
  }

  // Generate signed primary media URL
  const signedUrl = generateSignedMediaUrl({
    publicId,
    resourceType,
    deliveryType,
  });

  if (signedUrl) {
    rawItem.url = signedUrl;
  }

  // Generate signed video poster thumbnail if it's a video
  if (resourceType === "video") {
    const signedPoster = generateSignedVideoPosterUrl({
      publicId,
      deliveryType,
    });
    if (signedPoster) {
      rawItem.thumbnailUrl = signedPoster;
    }
  }

  return rawItem;
}

export function signMemoryRecord(memory, defaultDeliveryType = "authenticated") {
  if (!memory) return memory;
  const rawMem = typeof memory.toObject === "function" ? memory.toObject() : { ...memory };

  if (Array.isArray(rawMem.media)) {
    rawMem.media = rawMem.media.map((item) => signMediaItem(item, defaultDeliveryType));
  }

  if (Array.isArray(rawMem.timeline)) {
    rawMem.timeline = rawMem.timeline.map((event) => {
      const ev = { ...event };
      if (Array.isArray(ev.media)) {
        ev.media = ev.media.map((item) => signMediaItem(item, defaultDeliveryType));
      }
      return ev;
    });
  }

  if (rawMem.coverImage && isCloudinaryUrl(rawMem.coverImage)) {
    const meta = parseCloudinaryMetadata(rawMem.coverImage);
    if (meta?.publicId) {
      const signedCover = generateSignedMediaUrl({
        publicId: meta.publicId,
        resourceType: meta.resourceType,
        deliveryType: meta.deliveryType || defaultDeliveryType,
      });
      if (signedCover) {
        rawMem.coverImage = signedCover;
      }
    }
  }

  return rawMem;
}

export function signDocumentRecord(doc, defaultDeliveryType = "authenticated") {
  if (!doc) return doc;
  const rawDoc = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };

  if (rawDoc.url && isCloudinaryUrl(rawDoc.url)) {
    const meta = parseCloudinaryMetadata(rawDoc.url);
    const publicId = rawDoc.publicId || meta?.publicId;
    const deliveryType = meta?.deliveryType || defaultDeliveryType;

    if (publicId) {
      const signedUrl = generateSignedMediaUrl({
        publicId,
        resourceType: "raw",
        deliveryType,
      });
      if (signedUrl) {
        rawDoc.url = signedUrl;
      }
    }
  }

  return rawDoc;
}

export { cloudinary };
