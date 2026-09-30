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

const getSearchBlob = (file = {}) => {
  return [file.originalname, file.mimetype, file.caption, file.url, file.name, file.filename, file.title]
    .filter(Boolean)
    .map(normalizeString)
    .join(" ");
};

export const normalizeMimeType = (value) => normalizeString(value);

export const getMediaKind = (file = {}) => {
  const mimeType = normalizeMimeType(file.mimeType || file.resourceType || file.mimetype);
  const blob = getSearchBlob(file);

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

export const getCloudinaryResourceType = (file = {}) => {
  const kind = getMediaKind(file);
  if (kind === "image") return "image";
  if (kind === "video" || kind === "audio") return "video";
  return "raw";
};

export const getMediaItems = (memory = {}) => {
  const items = [];
  const seen = new Set();
  const pushItem = (media, fallbackSource) => {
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

  (memory.media || []).forEach((media) => pushItem(media, "media"));
  (memory.timeline || []).forEach((event) => {
    (event.media || []).forEach((media) => pushItem(media, "timeline"));
  });

  if (items.length === 0 && memory.coverImage) {
    pushItem(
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

export const selectBestCoverMedia = (memory = {}) => {
  const items = getMediaItems(memory);
  if (items.length === 0) {
    if (memory.coverImage) {
      return {
        id: "cover-image",
        url: memory.coverImage,
        mimeType: memory.coverMimeType || "",
        resourceType: memory.coverMimeType || "",
        caption: memory.title || "Cover image",
      };
    }
    return null;
  }

  const explicit = items.find((item) => item.url && memory.coverImage && item.url === memory.coverImage);
  if (explicit) return explicit;

  const image = items.find((item) => getMediaKind(item) === "image");
  if (image) return image;

  const video = items.find((item) => getMediaKind(item) === "video");
  if (video) return video;

  return items[0];
};

export const countUniqueMediaItems = (memory = {}) => getMediaItems(memory).length;
