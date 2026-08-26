const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".gif", ".heic", ".heif", ".avif", ".svg", ".bmp"];
const VIDEO_EXTENSIONS = [".mp4", ".webm", ".mov", ".m4v", ".avi", ".mkv"];
const AUDIO_EXTENSIONS = [".mp3", ".wav", ".m4a", ".aac", ".ogg", ".flac"];
const DOCUMENT_EXTENSIONS = [".pdf", ".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx", ".txt", ".csv"];
const ARCHIVE_EXTENSIONS = [".zip", ".rar"];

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
    mediaCount: typeof memory.mediaCount === "number" ? memory.mediaCount : media.length,
    coverMedia,
  };
};
