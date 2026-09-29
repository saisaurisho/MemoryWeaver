import { FileText, Loader2, AlertCircle, ArrowRight, RotateCcw, FileSpreadsheet, Presentation, FileCode, CheckCircle2, Layers } from "lucide-react";
import { formatFileSize, getDocumentStatus, getDocumentFormatInfo } from "../../utils/documents";

const FORMAT_THEMES = {
  pdf: {
    bgGradient: "linear-gradient(135deg, rgba(239, 68, 68, 0.12) 0%, rgba(220, 38, 38, 0.04) 100%)",
    accentColor: "#ef4444",
    borderColor: "rgba(239, 68, 68, 0.25)",
    badgeBg: "rgba(239, 68, 68, 0.12)",
    badgeColor: "#ef4444",
    icon: FileText,
  },
  docx: {
    bgGradient: "linear-gradient(135deg, rgba(59, 130, 246, 0.12) 0%, rgba(37, 99, 235, 0.04) 100%)",
    accentColor: "#3b82f6",
    borderColor: "rgba(59, 130, 246, 0.25)",
    badgeBg: "rgba(59, 130, 246, 0.12)",
    badgeColor: "#3b82f6",
    icon: FileText,
  },
  pptx: {
    bgGradient: "linear-gradient(135deg, rgba(249, 115, 22, 0.12) 0%, rgba(234, 88, 12, 0.04) 100%)",
    accentColor: "#f97316",
    borderColor: "rgba(249, 115, 22, 0.25)",
    badgeBg: "rgba(249, 115, 22, 0.12)",
    badgeColor: "#f97316",
    icon: Presentation,
  },
  xlsx: {
    bgGradient: "linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(5, 150, 105, 0.04) 100%)",
    accentColor: "#10b981",
    borderColor: "rgba(16, 185, 129, 0.25)",
    badgeBg: "rgba(16, 185, 129, 0.12)",
    badgeColor: "#10b981",
    icon: FileSpreadsheet,
  },
  csv: {
    bgGradient: "linear-gradient(135deg, rgba(20, 184, 166, 0.12) 0%, rgba(13, 148, 136, 0.04) 100%)",
    accentColor: "#14b8a6",
    borderColor: "rgba(20, 184, 166, 0.25)",
    badgeBg: "rgba(20, 184, 166, 0.12)",
    badgeColor: "#14b8a6",
    icon: FileSpreadsheet,
  },
  txt: {
    bgGradient: "linear-gradient(135deg, rgba(148, 163, 184, 0.12) 0%, rgba(100, 116, 139, 0.04) 100%)",
    accentColor: "#94a3b8",
    borderColor: "rgba(148, 163, 184, 0.25)",
    badgeBg: "rgba(148, 163, 184, 0.12)",
    badgeColor: "#94a3b8",
    icon: FileCode,
  },
  doc: {
    bgGradient: "linear-gradient(135deg, rgba(99, 102, 241, 0.12) 0%, rgba(79, 70, 229, 0.04) 100%)",
    accentColor: "#6366f1",
    borderColor: "rgba(99, 102, 241, 0.25)",
    badgeBg: "rgba(99, 102, 241, 0.12)",
    badgeColor: "#6366f1",
    icon: FileText,
  }
};

function DocumentCard({ document, onOpen, onRetry }) {
  const status = getDocumentStatus(document.processingStatus || document.status);
  const formatInfo = getDocumentFormatInfo(document);
  const theme = FORMAT_THEMES[formatInfo.iconType] || FORMAT_THEMES.doc;
  const IconComponent = theme.icon;

  const previewSnippet = document.extractedText || document.snippet || "";
  const pageCount = document.pageCount || (document.pages ? document.pages.length : null);
  const chunkCount = document.indexedChunkCount || (document.chunks ? document.chunks.length : null);

  return (
    <article
      style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border-color)",
        borderRadius: "20px",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        boxShadow: "0 8px 24px rgba(0,0,0,0.04)",
        transition: "transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease",
        position: "relative",
      }}
      className="document-card-item"
    >
      {/* Visual Header / Thumbnail Art */}
      <div
        style={{
          height: "120px",
          background: theme.bgGradient,
          borderBottom: `1px solid ${theme.borderColor}`,
          padding: "16px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Subtle decorative background icon */}
        <div
          style={{
            position: "absolute",
            right: "-10px",
            bottom: "-15px",
            opacity: 0.12,
            color: theme.accentColor,
            pointerEvents: "none",
          }}
        >
          <IconComponent size={90} />
        </div>

        {/* Top Badges */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", zIndex: 1 }}>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              padding: "4px 10px",
              borderRadius: "8px",
              background: theme.badgeBg,
              color: theme.badgeColor,
              fontSize: "11px",
              fontWeight: 600,
              letterSpacing: "0.5px",
              textTransform: "uppercase",
            }}
          >
            <IconComponent size={12} />
            {formatInfo.extension}
          </span>

          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              fontSize: "11px",
              fontWeight: 500,
              padding: "4px 8px",
              borderRadius: "6px",
              background: status === "Failed" ? "rgba(239, 68, 68, 0.15)" : status === "Processing" ? "rgba(245, 158, 11, 0.15)" : "rgba(16, 185, 129, 0.15)",
              color: status === "Failed" ? "#ef4444" : status === "Processing" ? "#f59e0b" : "#10b981",
            }}
          >
            {status === "Processing" && <Loader2 size={11} className="spin" />}
            {status === "Failed" && <AlertCircle size={11} />}
            {status === "Ready" && <CheckCircle2 size={11} />}
            {status}
          </span>
        </div>

        {/* Page / Size Stats */}
        <div style={{ display: "flex", gap: "10px", alignItems: "center", zIndex: 1 }}>
          {pageCount && (
            <span style={{ fontSize: "11px", color: "var(--text-secondary)", display: "inline-flex", alignItems: "center", gap: "4px", background: "var(--bg-card)", padding: "2px 8px", borderRadius: "6px", border: "1px solid var(--border-color)" }}>
              <Layers size={11} /> {pageCount} {pageCount === 1 ? "page" : "pages"}
            </span>
          )}
          {formatFileSize(document.size) && (
            <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
              {formatFileSize(document.size)}
            </span>
          )}
        </div>
      </div>

      {/* Body Information */}
      <div style={{ padding: "16px", flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div>
          <h4
            title={document.name}
            style={{
              fontSize: "14px",
              fontWeight: 600,
              color: "var(--text-primary)",
              margin: "0 0 6px 0",
              lineHeight: 1.3,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {document.name}
          </h4>

          {previewSnippet ? (
            <p
              style={{
                fontSize: "12px",
                color: "var(--text-secondary)",
                margin: "0 0 12px 0",
                lineHeight: 1.4,
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
                opacity: 0.85,
              }}
            >
              {previewSnippet}
            </p>
          ) : (
            <p style={{ fontSize: "12px", color: "var(--text-muted)", margin: "0 0 12px 0", fontStyle: "italic" }}>
              {formatInfo.label}
            </p>
          )}
        </div>

        {/* Card Footer Actions */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingTop: "12px",
            borderTop: "1px solid var(--border-color)",
          }}
        >
          <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
            {chunkCount ? `${chunkCount} semantic chunks` : formatInfo.label}
          </span>

          {status === "Failed" ? (
            onRetry ? (
              <button
                type="button"
                className="text-button"
                onClick={() => onRetry(document)}
                style={{ fontSize: "12px", color: "var(--accent-primary)", display: "inline-flex", alignItems: "center", gap: "4px" }}
              >
                <RotateCcw size={13} /> Retry
              </button>
            ) : (
              <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>Failed</span>
            )
          ) : (
            <button
              type="button"
              className="text-button"
              onClick={() => onOpen?.(document)}
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color: "var(--accent-primary)",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                background: "transparent",
                border: "none",
                cursor: "pointer",
                padding: "4px 8px",
                borderRadius: "6px",
              }}
            >
              Preview <ArrowRight size={13} />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export default DocumentCard;
