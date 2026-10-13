export const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic", ".heif", ".avif", ".svg", ".bmp"];
export const VIDEO_EXTENSIONS = [".mp4", ".webm", ".mov", ".m4v", ".avi", ".mkv"];
export const AUDIO_EXTENSIONS = [".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac"];
export const DOCUMENT_EXTENSIONS = [".pdf", ".docx", ".pptx", ".xlsx", ".txt", ".csv"];
export const ARCHIVE_EXTENSIONS = [".zip", ".rar"];
export const ALL_MEDIA_EXTENSIONS = [
  ...IMAGE_EXTENSIONS,
  ...VIDEO_EXTENSIONS,
  ...AUDIO_EXTENSIONS,
  ...DOCUMENT_EXTENSIONS,
  ...ARCHIVE_EXTENSIONS,
];

const normalizeString = (value) => (value ?? "").toString().trim().toLowerCase();

const getDeclaredKind = (mimeType) => {
  if (!mimeType) return null;
  if (mimeType.startsWith("image/") || mimeType === "image") return "image";
  if (mimeType.startsWith("video/") || mimeType === "video") return "video";
  if (mimeType.startsWith("audio/") || mimeType === "audio") return "audio";
  if (mimeType.includes("pdf")) return "document";
  if (
    mimeType.includes("document") ||
    mimeType.includes("word") ||
    mimeType.includes("presentation") ||
    mimeType.includes("sheet") ||
    mimeType.includes("text") ||
    mimeType.includes("csv")
  ) {
    return "document";
  }
  if (mimeType.includes("zip") || mimeType.includes("rar") || mimeType.includes("archive")) return "archive";
  return null;
};

const getSearchBlob = (item = {}) => {
  const parts = [item.url, item.caption, item.name, item.filename, item.title, item.originalname]
    .filter(Boolean)
    .map(normalizeString);
  return parts.join(" ");
};

export const normalizeMimeType = (value) => normalizeString(value);

export const getMediaKind = (item = {}) => {
  const mimeType = normalizeMimeType(item.mimeType || item.resourceType);
  const blob = getSearchBlob(item);

  const declaredKind = getDeclaredKind(mimeType);
  if (declaredKind) {
    return declaredKind;
  }

  if (VIDEO_EXTENSIONS.some((ext) => blob.includes(ext))) {
    return "video";
  }

  if (IMAGE_EXTENSIONS.some((ext) => blob.includes(ext))) {
    return "image";
  }

  if (AUDIO_EXTENSIONS.some((ext) => blob.includes(ext))) {
    return "audio";
  }

  if (DOCUMENT_EXTENSIONS.some((ext) => blob.includes(ext))) {
    return "document";
  }

  if (ARCHIVE_EXTENSIONS.some((ext) => blob.includes(ext))) {
    return "archive";
  }

  return "other";
};

export const isImageMedia = (item) => getMediaKind(item) === "image";
export const isVideoMedia = (item) => getMediaKind(item) === "video";
export const isAudioMedia = (item) => getMediaKind(item) === "audio";
export const isDocumentMedia = (item) => getMediaKind(item) === "document";
export const isArchiveMedia = (item) => getMediaKind(item) === "archive";
export const isVisualMedia = (item) => ["image", "video"].includes(getMediaKind(item));

export const getMediaTypeLabel = (item) => {
  switch (getMediaKind(item)) {
    case "image":
      return "Image";
    case "video":
      return "Video";
    case "audio":
      return "Audio";
    case "document":
      return "Document";
    case "archive":
      return "Archive";
    default:
      return "File";
  }
};

export const getMemoryMediaItems = (memory = {}) => {
  const items = [];
  const seen = new Set();
  const addItem = (media, fallbackSource) => {
    if (!media) return;
    const normalized = {
      ...media,
      id: media.id || media._id || `${fallbackSource}-${items.length}`,
    };
    const key = [normalized.id, normalized.url, normalized.publicId].filter(Boolean).join("|");
    if (seen.has(key)) return;
    seen.add(key);
    items.push(normalized);
  };

  (memory.media || []).forEach((media) => addItem(media, "media"));
  (memory.timeline || []).forEach((event) => {
    (event.media || []).forEach((media) => addItem(media, "timeline"));
  });

  if (items.length === 0 && memory.coverImage) {
    addItem(
      {
        id: "cover-image",
        url: memory.coverImage,
        mimeType: memory.coverMimeType || "",
        resourceType: memory.coverMimeType || "",
        caption: memory.title || "Cover image",
      },
      "cover"
    );
  }

  return items;
};

export const selectMemoryCoverMedia = (memory = {}) => {
  const items = getMemoryMediaItems(memory);
  if (items.length === 0) {
    if (memory.coverImage) {
      return {
        id: "cover-image",
        url: memory.coverImage,
        mimeType: memory.coverMimeType || memory.coverMime || "",
        resourceType: memory.coverMimeType || "",
        caption: memory.title || "Cover image",
      };
    }
    return null;
  }

  const explicitCover = items.find((item) => item.url && memory.coverImage && item.url === memory.coverImage);
  if (explicitCover) return explicitCover;

  const image = items.find((item) => isImageMedia(item));
  if (image) return image;

  const video = items.find((item) => isVideoMedia(item));
  if (video) return video;

  return items[0];
};

export const normalizeMemoryRecord = (memory = {}) => {
  const media = getMemoryMediaItems(memory);
  const coverMedia = selectMemoryCoverMedia({ ...memory, media });

  return {
    ...memory,
    id: memory.id || memory._id,
    favorite: memory.favorite ?? memory.isFavorite ?? false,
    archived: memory.archived ?? memory.isArchived ?? false,
    media,
    // Derive this from the same deduplicated media list used by the memory
    // detail/library views. Stored mediaCount can be stale on older imports.
    mediaCount: media.length,
    coverMedia,
  };
};

export const getVideoPosterUrl = (item = {}) => {
  if (!item || !item.url) return "";
  
  // Return existing thumbnailUrl if it exists and appears valid
  if (item.thumbnailUrl && typeof item.thumbnailUrl === 'string' && item.thumbnailUrl.length > 0) {
    return item.thumbnailUrl;
  }
  
  const url = item.url;
  // If the URL is already an authenticated / signed Cloudinary URL, preserve it
  if (url.includes("/authenticated/")) {
    return item.thumbnailUrl || url;
  }
  
  // Handle Cloudinary video URLs with proper transformation
  if (url.includes("res.cloudinary.com")) {
    try {
      // Check if it's already a video upload URL
      if (url.includes("/video/upload/")) {
        // Extract the base URL and add transformation to get a frame at auto seconds
        // Cloudinary format: https://res.cloudinary.com/<cloud>/video/upload/v<version>/<public_id>.mp4
        // Transform to: https://res.cloudinary.com/<cloud>/video/upload/so_auto,w_800,h_600,c_fill/<public_id>.jpg
        
        const urlParts = url.split("/video/upload/");
        if (urlParts.length === 2) {
          const baseUrl = urlParts[0];
          const pathPart = urlParts[1];
          
          // Remove version prefix if present (e.g., v1690000000/)
          const pathWithoutVersion = pathPart.replace(/^v\d+\//, "");
          
          // Remove file extension
          const publicId = pathWithoutVersion.replace(/\.[^.]+$/, "");
          
          // Generate proper Cloudinary video-to-image transformation
          // so_auto = select a representative non-black frame, w_800 = width 800px, h_600 = height 600px, c_fill = fill mode
          return `${baseUrl}/video/upload/so_auto,w_800,h_600,c_fill/${publicId}.jpg`;
        }
      }
      
      // Fallback for non-video Cloudinary URLs or if parsing fails
      // This handles edge cases but shouldn't be the primary path
      return url.replace(/\.[^.]+$/, ".jpg");
    } catch (err) {
      console.error("Error generating Cloudinary poster URL:", err);
      // Return original URL as fallback
      return url;
    }
  }
  
  // For non-Cloudinary URLs, return as-is (browser will handle it)
  return url;
};

export const isMemoryReady = (memory = {}) => {
  return !memory.status || memory.status === "Ready";
};

export const parseDateFromFilename = (filename) => {
  if (!filename) return null;
  // Match standard YYYYMMDD sequence starting with 200X to 203X
  const match8Digits = filename.match(/(20[0-3]\d)(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/);
  if (match8Digits) {
    const year = parseInt(match8Digits[1], 10);
    const month = parseInt(match8Digits[2], 10) - 1; // 0-indexed in JS Date
    const day = parseInt(match8Digits[3], 10);
    const parsed = new Date(year, month, day);
    if (!isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  
  // Match YYYY-MM-DD
  const matchDashes = filename.match(/(20[0-3]\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])/);
  if (matchDashes) {
    const year = parseInt(matchDashes[1], 10);
    const month = parseInt(matchDashes[2], 10) - 1;
    const day = parseInt(matchDashes[3], 10);
    const parsed = new Date(year, month, day);
    if (!isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return null;
};

export const getBestMemoryDate = (memory = {}) => {
  // 1. media[].creationTime / capturedAt
  const mediaItems = memory.media || [];
  let earliestMediaDate = null;
  mediaItems.forEach(item => {
    const dateVal = item.creationTime || item.capturedAt;
    if (dateVal) {
      const parsed = new Date(dateVal);
      if (!isNaN(parsed.getTime())) {
        if (!earliestMediaDate || parsed < earliestMediaDate) {
          earliestMediaDate = parsed;
        }
      }
    } else {
      // Fallback: try parsing date from original filename/caption (e.g. Screenshot_20260819...)
      const parsedFromFilename = parseDateFromFilename(item.caption || item.originalname || item.url);
      if (parsedFromFilename) {
        if (!earliestMediaDate || parsedFromFilename < earliestMediaDate) {
          earliestMediaDate = parsedFromFilename;
        }
      }
    }
  });
  if (earliestMediaDate) return earliestMediaDate;

  // 2. memory.date
  if (memory.date) {
    const parsed = new Date(memory.date);
    if (!isNaN(parsed.getTime())) return parsed;
  }

  // 3. memory.dateFormatted (if valid date string)
  if (memory.dateFormatted && memory.dateFormatted !== "Recently Added" && memory.dateFormatted !== "Date unavailable") {
    const parsed = new Date(memory.dateFormatted);
    if (!isNaN(parsed.getTime())) return parsed;
  }

  // 4. memory.createdAt
  if (memory.createdAt) {
    const parsed = new Date(memory.createdAt);
    if (!isNaN(parsed.getTime())) return parsed;
  }

  // 5. memory.importedAt
  if (memory.importedAt) {
    const parsed = new Date(memory.importedAt);
    if (!isNaN(parsed.getTime())) return parsed;
  }

  return null;
};

export const formatMemoryDate = (dateInput, options = {}) => {
  const fallback = options?.fallback ?? "Date unavailable";
  if (!dateInput) return fallback;
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return fallback;
  const { fallback: _f, ...intlOptions } = options;
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    ...intlOptions,
  });
};

export const formatMemoryDateTime = (dateInput) => {
  if (!dateInput) return "Date unavailable";
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return "Date unavailable";
  const formattedDate = date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const formattedTime = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
  return `${formattedDate} · ${formattedTime}`;
};

export const formatRelativeDate = (dateInput) => {
  if (!dateInput) return "Date unavailable";
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return "Date unavailable";
  
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const compareDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  const formattedTime = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });

  if (compareDate.getTime() === today.getTime()) {
    return `Today · ${formattedTime}`;
  } else if (compareDate.getTime() === yesterday.getTime()) {
    return `Yesterday · ${formattedTime}`;
  } else {
    return formatMemoryDateTime(date);
  }
};

export const formatTimelineTime = (timeStr) => {
  if (!timeStr) return "";
  // Check if it is an ISO date string
  if (timeStr.includes("-") && timeStr.includes("T")) {
    const date = new Date(timeStr);
    if (!isNaN(date.getTime())) {
      return date.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      });
    }
  }
  return timeStr;
};
