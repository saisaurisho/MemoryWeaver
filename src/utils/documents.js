import { getMediaKind } from "./media";

export const DOCUMENT_ACCEPT = ".pdf,.docx,.pptx,.xlsx,.txt,.csv";
export const DOCUMENT_EXTENSIONS = [".pdf", ".docx", ".pptx", ".xlsx", ".txt", ".csv"];

export const isGoogleDriveAvailable = () => Boolean(
  import.meta.env.VITE_GOOGLE_CLIENT_ID && import.meta.env.VITE_GOOGLE_API_KEY
);

export const formatFileSize = (bytes) => {
  if (typeof bytes !== "number" || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = units[0];
  for (let i = 1; value >= 1024 && i < units.length; i += 1) {
    value /= 1024;
    unit = units[i];
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${unit}`;
};

export const getDocumentFormatInfo = (item = {}) => {
  const name = (item.name || item.filename || item.caption || item.originalname || "").toLowerCase();
  const mime = (item.mimeType || item.resourceType || "").toLowerCase();

  if (mime.includes("pdf") || name.endsWith(".pdf")) {
    return { label: "PDF Document", extension: "PDF", iconType: "pdf", fullBadge: "PDF Document · PDF" };
  }
  if (mime.includes("word") || mime.includes("document") || name.endsWith(".docx") || name.endsWith(".doc")) {
    return { label: "Microsoft Word", extension: "DOCX", iconType: "docx", fullBadge: "Microsoft Word · DOCX" };
  }
  if (mime.includes("presentation") || mime.includes("powerpoint") || name.endsWith(".pptx") || name.endsWith(".ppt")) {
    return { label: "PowerPoint", extension: "PPTX", iconType: "pptx", fullBadge: "PowerPoint · PPTX" };
  }
  if (mime.includes("sheet") || mime.includes("excel") || name.endsWith(".xlsx") || name.endsWith(".xls")) {
    return { label: "Excel Spreadsheet", extension: "XLSX", iconType: "xlsx", fullBadge: "Excel Spreadsheet · XLSX" };
  }
  if (mime.includes("csv") || name.endsWith(".csv")) {
    return { label: "CSV Spreadsheet", extension: "CSV", iconType: "csv", fullBadge: "CSV Spreadsheet · CSV" };
  }
  if (mime.includes("text/plain") || name.endsWith(".txt")) {
    return { label: "Text Document", extension: "TXT", iconType: "txt", fullBadge: "Text Document · TXT" };
  }
  return { label: "Document", extension: "DOC", iconType: "doc", fullBadge: "Document · DOC" };
};

export const getDocumentItems = (memories = []) => memories.flatMap((memory) =>
  (memory.media || []).filter((media) => getMediaKind(media) === "document").map((media) => {
    const rawSource = media.source || media.provider || memory.source || memory.sources?.[0];
    const source = typeof rawSource === "object" ? (rawSource?.name || "Upload") : rawSource;
    return {
      ...media,
      id: media.id || media._id,
      memoryId: memory.id || memory._id,
      memoryTitle: memory.title,
      processingStatus: memory.status,
      source: source || "Upload",
      name: media.name || media.filename || media.originalname || media.caption || "Document",
    };
  })
);

export const getDocumentStatus = (status) => {
  if (status === "Failed" || status === "failed") return "Failed";
  if (status === "Ready" || status === "ready" || !status) return "Ready";
  return "Processing";
};
