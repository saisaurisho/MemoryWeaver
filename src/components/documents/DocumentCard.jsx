import { FileText, Loader2, AlertCircle, ArrowRight, RotateCcw } from "lucide-react";
import { formatFileSize, getDocumentStatus } from "../../utils/documents";

function DocumentCard({ document, onOpen, onRetry }) {
  const status = getDocumentStatus(document.processingStatus);
  return <article style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "16px", padding: "18px", minWidth: 0 }}>
    <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
      <div style={{ width: "42px", height: "42px", borderRadius: "12px", background: "var(--accent-transparent)", color: "var(--accent-primary)", display: "grid", placeItems: "center", flexShrink: 0 }}><FileText size={22} /></div>
      <div style={{ minWidth: 0, flex: 1 }}><strong title={document.name} style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--text-primary)" }}>{document.name}</strong><span style={{ color: "var(--text-muted)", fontSize: "12px" }}>{document.mimeType || "Document"}{formatFileSize(document.size) ? ` · ${formatFileSize(document.size)}` : ""}</span></div>
    </div>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "18px", gap: "8px" }}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "12px", color: status === "Failed" ? "#b42318" : "var(--text-muted)" }}>
        {status === "Processing" && <Loader2 size={13} className="spin" />}{status === "Failed" && <AlertCircle size={13} />}{status}
      </span>
      {status === "Failed" ? (onRetry ? <button type="button" className="text-button" onClick={() => onRetry(document)}><RotateCcw size={13} /> Retry</button> : <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>Retry unavailable</span>) : <button type="button" className="text-button" onClick={() => onOpen?.(document)}>Open <ArrowRight size={13} /></button>}
    </div>
  </article>;
}

export default DocumentCard;
