import { useState } from "react";
import {
  FileText, Bookmark, Image as ImageIcon, Eye, Sparkles,
  ExternalLink, RotateCcw, AlertTriangle, Users, MapPin, ChevronRight
} from "lucide-react";

/**
 * Parses markdown inline formatting (bold, citation tags) and returns React elements.
 */
export function renderFormattedContent(text, { onOpenDocument, onOpenImage, onOpenMemory, documents = [], images = [], memories = [] }) {
  if (!text) return null;

  // Split into paragraphs by double newlines
  const paragraphs = text.split(/\n{2,}/);

  return paragraphs.map((para, pIdx) => {
    // Check if paragraph is a list
    const lines = para.split("\n");
    const isList = lines.length > 1 && lines.every(l => l.trim().startsWith("- ") || l.trim().startsWith("* ") || /^\d+\.\s/.test(l.trim()));

    if (isList) {
      return (
        <ul key={pIdx} style={{ margin: "8px 0", paddingLeft: "20px", display: "flex", flexDirection: "column", gap: "6px" }}>
          {lines.map((line, lIdx) => {
            const cleanLine = line.trim().replace(/^[-*]\s+|\d+\.\s+/, "");
            return (
              <li key={lIdx} style={{ lineHeight: 1.5 }}>
                {renderInlineTokens(cleanLine, { onOpenDocument, onOpenImage, onOpenMemory, documents, images, memories })}
              </li>
            );
          })}
        </ul>
      );
    }

    return (
      <p key={pIdx} style={{ margin: pIdx === 0 ? "0" : "10px 0 0 0", lineHeight: 1.55 }}>
        {renderInlineTokens(para, { onOpenDocument, onOpenImage, onOpenMemory, documents, images, memories })}
      </p>
    );
  });
}

function renderInlineTokens(lineText, { onOpenDocument, onOpenImage, onOpenMemory, documents, images, memories }) {
  // Regex to match citation tags like [DOC:id:chunk], [IMG:id], [MEM:id] or bold **text**
  const regex = /(\[DOC:[^\]]+\]|\[IMG:[^\]]+\]|\[MEM:[^\]]+\]|\*\*[^*]+\*\*)/g;
  const parts = lineText.split(regex);

  return parts.map((part, idx) => {
    if (!part) return null;

    // Bold text: **text**
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }

    // Document citation: [DOC:docId:chunkIdx]
    if (part.startsWith("[DOC:") && part.endsWith("]")) {
      const match = part.slice(5, -1).split(":");
      const docId = match[0];
      const chunkIdx = match[1] != null ? parseInt(match[1], 10) : 0;
      const foundDoc = documents.find(d => (d.document_id === docId || d.documentId === docId) && (d.chunk_index == chunkIdx || d.chunkIndex == chunkIdx))
        || documents.find(d => d.document_id === docId || d.documentId === docId);

      const label = foundDoc
        ? `📄 ${foundDoc.document_name || foundDoc.documentName || "Document"}${foundDoc.page_start != null ? `, p.${foundDoc.page_start}` : ""}`
        : "📄 Document Source";

      return (
        <button
          key={idx}
          type="button"
          className="ai-citation-badge doc"
          title={`Open ${foundDoc?.document_name || "Document"}`}
          onClick={(e) => {
            e.stopPropagation();
            if (onOpenDocument) {
              onOpenDocument({
                id: foundDoc?.document_id || foundDoc?.documentId || docId,
                chunkIndex: foundDoc?.chunk_index ?? chunkIdx,
                page: foundDoc?.page_start || 1,
              });
            }
          }}
        >
          {label}
        </button>
      );
    }

    // Image citation: [IMG:imageId]
    if (part.startsWith("[IMG:") && part.endsWith("]")) {
      const imgId = part.slice(5, -1);
      const foundImg = images.find(img => img.imageId === imgId || img.id === imgId || img.citationId === part) || images[0];

      return (
        <button
          key={idx}
          type="button"
          className="ai-citation-badge img"
          title="View photo"
          onClick={(e) => {
            e.stopPropagation();
            if (onOpenImage && foundImg) {
              onOpenImage(foundImg);
            }
          }}
        >
          🖼️ Photo Source
        </button>
      );
    }

    // Memory citation: [MEM:memoryId]
    if (part.startsWith("[MEM:") && part.endsWith("]")) {
      const memId = part.slice(5, -1);
      const foundMem = memories.find(m => m.memoryId === memId || m.id === memId);
      const title = foundMem?.title || "Memory";

      return (
        <button
          key={idx}
          type="button"
          className="ai-citation-badge mem"
          title={`View "${title}"`}
          onClick={(e) => {
            e.stopPropagation();
            if (onOpenMemory && (foundMem?.memoryId || memId)) {
              onOpenMemory(foundMem?.memoryId || memId);
            }
          }}
        >
          📖 {title.length > 24 ? title.slice(0, 22) + "…" : title}
        </button>
      );
    }

    return part;
  });
}

/**
 * Target interpretation banner showing resolved people, mode, and places.
 */
export function TargetContextBanner({ targetContextResult, currentUserName = "" }) {
  if (!targetContextResult || !Array.isArray(targetContextResult.targets) || targetContextResult.targets.length === 0) {
    return null;
  }

  const { mode, targets } = targetContextResult;
  const userLower = (currentUserName || "").trim().toLowerCase();
  const isSelf = (t) => {
    if (typeof t === "object" && t.isSelf) return true;
    const n = (typeof t === "string" ? t : (t.name || t.relation || "")).toLowerCase();
    return n === "me" || n === "self" || (userLower && n === userLower);
  };

  const targetNames = targets.map((t) => {
    const rawName = typeof t === "string" ? t : (t.name || t.relation || "Person");
    const self = isSelf(t);
    return self ? "You" : (t.relation && t.relation !== rawName.toLowerCase() ? `${rawName} (${t.relation})` : rawName);
  });

  return (
    <div className="ai-target-feedback-card">
      <div className="ai-target-feedback-header">
        <Sparkles size={13} strokeWidth={2} style={{ color: "var(--accent-primary, #a855f7)" }} />
        <span>
          {mode === "relationship"
            ? `Target: ${targetNames.join(" + ")} (Relationship Mode)`
            : `Target Person: ${targetNames.join(", ")}`}
        </span>
      </div>
      <div className="ai-target-badges-row">
        {mode === "relationship" && (
          <span className="ai-target-badge mode">
            <Users size={12} /> Together
          </span>
        )}
        {targetNames.map((name, i) => (
          <span key={i} className="ai-target-badge">
            👤 {name}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Unified tabbed evidence panel for Photos, Documents, and Memories.
 */
export function GroundedEvidencePanel({
  documents = [],
  images = [],
  memories = [],
  onOpenDocument,
  onOpenImage,
  onOpenMemory,
}) {
  const hasDocs = documents.length > 0;
  const hasImages = images.length > 0;
  const hasMemories = memories.length > 0;

  if (!hasDocs && !hasImages && !hasMemories) return null;

  // Default active tab to whichever source is most prominent
  const [activeTab, setActiveTab] = useState(() => {
    if (hasImages && !hasDocs) return "images";
    if (hasDocs && !hasImages) return "docs";
    if (hasImages) return "images";
    if (hasDocs) return "docs";
    return "memories";
  });

  return (
    <div className="ai-evidence-container">
      <div className="ai-evidence-header">
        <div className="ai-evidence-title">
          <Sparkles size={14} color="var(--accent-primary)" />
          <span>Evidence from your vault</span>
        </div>

        <div className="ai-evidence-tabs">
          {hasImages && (
            <button
              type="button"
              className={`ai-evidence-tab ${activeTab === "images" ? "active" : ""}`}
              onClick={() => setActiveTab("images")}
            >
              <ImageIcon size={13} /> Photos ({images.length})
            </button>
          )}
          {hasDocs && (
            <button
              type="button"
              className={`ai-evidence-tab ${activeTab === "docs" ? "active" : ""}`}
              onClick={() => setActiveTab("docs")}
            >
              <FileText size={13} /> Documents ({documents.length})
            </button>
          )}
          {hasMemories && (
            <button
              type="button"
              className={`ai-evidence-tab ${activeTab === "memories" ? "active" : ""}`}
              onClick={() => setActiveTab("memories")}
            >
              <Bookmark size={13} /> Memories ({memories.length})
            </button>
          )}
        </div>
      </div>

      <div className="ai-evidence-body">
        {/* Photos Tab */}
        {activeTab === "images" && hasImages && (
          <div className="ai-evidence-photos-grid">
            {images.map((img, i) => (
              <div
                key={img.citationId || img.imageId || i}
                className="ai-evidence-photo-card"
                onClick={() => onOpenImage && onOpenImage(img, images)}
                title="Click to view photo in lightbox"
              >
                {img.imageUrl ? (
                  <img
                    src={img.imageUrl}
                    alt={img.caption || "Retrieved Photo"}
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                      const fallback = e.currentTarget.parentElement.querySelector('.ai-evidence-photo-fallback');
                      if (fallback) {
                        fallback.style.display = "flex";
                      }
                    }}
                  />
                ) : null}
                <div className="ai-evidence-photo-fallback" style={{ display: img.imageUrl ? "none" : "flex", width: "100%", height: "100%", background: "var(--bg-tertiary)", alignItems: "center", justifyContent: "center", color: "var(--text-muted)" }}>
                  <ImageIcon size={20} />
                </div>
                <div className="ai-evidence-photo-overlay">
                  <span className="ai-evidence-photo-caption">
                    {img.caption ? (img.caption.length > 25 ? img.caption.slice(0, 22) + "…" : img.caption) : "Photo"}
                  </span>
                  <Eye size={13} color="#ffffff" style={{ flexShrink: 0 }} />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Documents Tab */}
        {activeTab === "docs" && hasDocs && (
          <div className="ai-evidence-doc-list">
            {documents.map((doc, i) => (
              <div key={`${doc.document_id || doc.documentId}-${doc.chunk_index ?? i}`} className="ai-evidence-doc-card">
                <div className="ai-doc-card-info">
                  <FileText size={17} color="var(--accent-primary)" style={{ flexShrink: 0, marginTop: "2px" }} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="ai-doc-card-title">{doc.document_name || doc.documentName || "Document"}</div>
                    <div className="ai-doc-card-meta">
                      {doc.page_start != null && (
                        <span className="ai-doc-page-badge">
                          Page {doc.page_start}{doc.page_end && doc.page_end !== doc.page_start ? `–${doc.page_end}` : ""}
                        </span>
                      )}
                      <span>Chunk {doc.chunk_index ?? doc.chunkIndex ?? 0}</span>
                    </div>
                    {doc.snippet && (
                      <div className="ai-doc-card-snippet">
                        "{doc.snippet.length > 180 ? doc.snippet.slice(0, 175) + "…" : doc.snippet}"
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  className="secondary-button compact"
                  onClick={() => {
                    if (onOpenDocument) {
                      onOpenDocument({
                        id: doc.document_id || doc.documentId,
                        chunkIndex: doc.chunk_index ?? doc.chunkIndex ?? 0,
                        page: doc.page_start || 1,
                      });
                    }
                  }}
                  style={{ display: "inline-flex", alignItems: "center", gap: "5px", flexShrink: 0, fontSize: "11px", padding: "6px 10px" }}
                >
                  <Eye size={12} /> Open Document
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Memories Tab */}
        {activeTab === "memories" && hasMemories && (
          <div className="ai-evidence-mem-list">
            {memories.map((mem, i) => (
              <div
                key={mem.citationId || mem.memoryId || i}
                className="ai-evidence-mem-card"
                onClick={() => mem.memoryId && onOpenMemory && onOpenMemory(mem.memoryId)}
              >
                {mem.coverImage ? (
                  <img src={mem.coverImage} alt="" className="ai-mem-card-thumb" />
                ) : (
                  <div className="ai-mem-card-thumb-placeholder">
                    <Bookmark size={20} />
                  </div>
                )}
                <div className="ai-mem-card-content">
                  <div className="ai-mem-card-title">{mem.title || "Memory"}</div>
                  <div className="ai-mem-card-meta">
                    {mem.date && <span>📅 {mem.date}</span>}
                    {mem.location && <span>📍 {mem.location}</span>}
                    {mem.category === "DIRECT_SHARED" && <span style={{ color: "#10b981", fontWeight: 600 }}>• Both in photo</span>}
                    {mem.category === "SHARED_EVENT" && <span style={{ color: "var(--accent-primary)", fontWeight: 600 }}>• Shared event</span>}
                    {mem.category === "TARGET_CONTEXT" && <span style={{ color: "#3b82f6", fontWeight: 600 }}>• Joint context</span>}
                  </div>
                  {mem.snippet && (
                    <div className="ai-mem-card-snippet">
                      {mem.snippet.length > 150 ? mem.snippet.slice(0, 145) + "…" : mem.snippet}
                    </div>
                  )}
                </div>
                <ChevronRight size={16} color="var(--text-muted)" style={{ alignSelf: "center", flexShrink: 0 }} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Helpful empty results callout with query-specific suggestions and one-click prompts.
 */
export function NoContextCallout({ query, onSuggestedPrompt }) {
  return (
    <div className="ai-no-context-card">
      <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: "600", color: "#d97706", fontSize: "0.9rem" }}>
        <AlertTriangle size={16} />
        <span>No matching memories or documents found</span>
      </div>
      <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-secondary)", lineHeight: 1.45 }}>
        We searched your vault for <em>"{query}"</em> but couldn't find relevant content. Try rephrasing with specific names, places, or dates.
      </p>

      <div style={{ marginTop: "4px" }}>
        <div style={{ fontSize: "0.78rem", fontWeight: "600", color: "var(--text-muted)", marginBottom: "6px" }}>Try asking:</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
          <button
            type="button"
            className="ai-suggested-prompt"
            style={{ fontSize: "0.75rem", padding: "4px 10px", height: "auto" }}
            onClick={() => onSuggestedPrompt && onSuggestedPrompt("Show me photos of my sister")}
          >
            Show me photos of my sister
          </button>
          <button
            type="button"
            className="ai-suggested-prompt"
            style={{ fontSize: "0.75rem", padding: "4px 10px", height: "auto" }}
            onClick={() => onSuggestedPrompt && onSuggestedPrompt("Show me memories from Hyderabad")}
          >
            Show me memories from Hyderabad
          </button>
          <button
            type="button"
            className="ai-suggested-prompt"
            style={{ fontSize: "0.75rem", padding: "4px 10px", height: "auto" }}
            onClick={() => onSuggestedPrompt && onSuggestedPrompt("What does my uploaded document say about Flow Control?")}
          >
            Ask about Flow Control document
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Error callout with a one-click Retry button.
 */
export function ErrorCallout({ errorText, onRetry }) {
  return (
    <div className="ai-error-card">
      <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: "600", color: "#ef4444", fontSize: "0.88rem" }}>
        <AlertTriangle size={15} />
        <span>Memory-grounded answer unavailable</span>
      </div>
      <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--text-secondary)", lineHeight: 1.4 }}>
        {errorText || "Could not retrieve answer. Provider service may be busy or temporarily offline."}
      </p>
      {onRetry && (
        <button type="button" className="ai-retry-btn" onClick={onRetry}>
          <RotateCcw size={13} /> Retry Question
        </button>
      )}
    </div>
  );
}

export default GroundedEvidencePanel;
