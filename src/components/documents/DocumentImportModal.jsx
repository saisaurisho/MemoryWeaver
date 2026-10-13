import { useEffect, useRef, useState } from "react";
import { X, FileText, Loader2 } from "lucide-react";
import DocumentSourcePicker from "./DocumentSourcePicker";
import { DOCUMENT_ACCEPT } from "../../utils/documents";
import { documentsAPI } from "../../services/api";

function DocumentImportModal({ isOpen, onClose, memSpaceId, memoryId, initialFile, initialSourceInfo, onSaved }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(initialFile || null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [sourceInfo, setSourceInfo] = useState(initialSourceInfo || null);
  useEffect(() => { if (isOpen) { setFile(initialFile || null); setSourceInfo(initialSourceInfo || null); setStatus(""); setError(""); } }, [initialFile, initialSourceInfo, isOpen]);
  if (!isOpen) return null;

  const chooseFile = (event) => { const next = event.target.files?.[0]; if (next) { setFile(next); setError(""); } };
  const submit = async () => {
    if (!file) return;
    setStatus("Uploading"); setError("");
    try {
      const result = memoryId ? await documentsAPI.attachToMemory(memoryId, file, sourceInfo) : await documentsAPI.createDocumentMemory(file, memSpaceId, sourceInfo);
      onSaved?.(result); onClose();
    } catch (err) { setStatus("Failed"); setError(err.message || "Couldn't process this document."); }
  };
  return <div role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(15, 18, 35, .45)", display: "grid", placeItems: "center", zIndex: 50, padding: "20px" }}>
    <div style={{ background: "var(--bg-card)", borderRadius: "20px", width: "min(560px, 100%)", padding: "24px", boxShadow: "0 24px 80px rgba(0,0,0,.2)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}><div><h2 style={{ margin: 0, color: "var(--text-primary)" }}>{memoryId ? "Add Document" : "Add Document to Memories"}</h2><p style={{ margin: "6px 0 0", color: "var(--text-muted)", fontSize: "13px" }}>Upload documents to link and search them alongside your memories.</p></div><button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
      {!file ? <DocumentSourcePicker onLocal={() => { setSourceInfo(null); inputRef.current?.click(); }} onDrive={(selection) => { setFile(selection.file); setSourceInfo(selection); }} /> : <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "14px", background: "var(--bg-tertiary)", borderRadius: "12px" }}><FileText size={20} color="var(--accent-primary)" /><span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{file.name}</span><button type="button" className="text-button" onClick={() => { setFile(null); setSourceInfo(null); }}>Change</button></div>}
      <input ref={inputRef} type="file" accept={DOCUMENT_ACCEPT} onChange={chooseFile} style={{ display: "none" }} />
      {status && <p style={{ display: "flex", alignItems: "center", gap: "7px", color: status === "Failed" ? "#b42318" : "var(--text-muted)", fontSize: "13px" }}>{status !== "Failed" && <Loader2 size={14} className="spin" />}{status === "Failed" ? error : `${status} document...`}</p>}
      {error && status !== "Failed" && <p style={{ color: "#b42318", fontSize: "13px" }}>{error}</p>}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="button" className="primary-button" disabled={!file || !!status && status !== "Failed"} onClick={submit}>Save Document</button></div>
    </div>
  </div>;
}
export default DocumentImportModal;
