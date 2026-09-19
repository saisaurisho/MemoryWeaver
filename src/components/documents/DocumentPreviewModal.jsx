import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GlobalWorkerOptions, getDocument } from "pdfjs-dist";
import { AlertCircle, Download, FileText, Loader2, Minus, Plus, X, Maximize2, FileSpreadsheet, Presentation, FileCode, Layers } from "lucide-react";
import { documentsAPI } from "../../services/api";
import { getDocumentFormatInfo, getDocumentStatus, formatFileSize } from "../../utils/documents";

GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

const isOfficeDocument = (name = "", mime = "") =>
  /\.(docx?|pptx?|xlsx?)$/i.test(name) || /(word|presentation|powerpoint|sheet|excel)/i.test(mime);

function DocumentPreviewModal({ documentId, memSpaceId, initialDocument = null, initialPage = null, onClose }) {
  const [document, setDocument] = useState(initialDocument);
  const [loading, setLoading] = useState(!initialDocument);
  const [previewError, setPreviewError] = useState(null);
  const [pdf, setPdf] = useState(null);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const canvasRefs = useRef([]);
  const viewportRef = useRef(null);
  const objectUrlRef = useRef(null);

  const docName = document?.name || document?.caption || document?.filename || "Document";
  const mime = (document?.mimeType || "").toLowerCase();
  const isPdf = mime.includes("pdf") || /\.pdf$/i.test(docName);
  const isText = mime.includes("text/plain") || /\.txt$/i.test(docName);
  const isCsv = mime.includes("csv") || /\.csv$/i.test(docName);
  const isDocx = mime.includes("word") || mime.includes("document") || /\.docx?$/i.test(docName);
  const isXlsx = mime.includes("sheet") || mime.includes("excel") || /\.xlsx?$/i.test(docName);
  const isPptx = mime.includes("presentation") || /\.pptx?$/i.test(docName);

  const needsPdfPreview = isPdf || isOfficeDocument(docName, mime);
  const format = useMemo(() => getDocumentFormatInfo(document || {}), [document]);

  useEffect(() => {
    let active = true;
    documentsAPI
      .get(documentId, memSpaceId)
      .then((v) => active && setDocument(v))
      .catch((e) => active && setPreviewError(e.message || "Unable to load document."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [documentId, memSpaceId]);

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  useEffect(() => () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
  }, []);

  useEffect(() => {
    let active = true;
    if (!document || !needsPdfPreview) return undefined;
    setPreviewError(null);

    documentsAPI
      .getPreviewBlob(document._id || document.id || documentId, memSpaceId)
      .then(async ({ blob }) => {
        const url = URL.createObjectURL(blob);
        if (!active) return URL.revokeObjectURL(url);
        if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = url;

        const loaded = await getDocument({ data: await blob.arrayBuffer() }).promise;
        if (!active) return loaded.destroy();
        setPdf(loaded);
        setPageCount(loaded.numPages);
        setCurrentPage(Math.min(Math.max(Number(initialPage) || 1, 1), loaded.numPages));
      })
      .catch((e) => {
        if (active) {
          // If server does not have LibreOffice, we gracefully fallback to structured document reader
          setPreviewError(e.message || "Render fallback");
        }
      });

    return () => {
      active = false;
    };
  }, [document, documentId, initialPage, memSpaceId, needsPdfPreview]);

  useEffect(() => {
    let cancelled = false;
    async function renderPages() {
      if (!pdf || !viewportRef.current) return;
      const availableWidth = Math.max(280, viewportRef.current.clientWidth - 72);
      for (let num = 1; num <= pdf.numPages; num += 1) {
        if (cancelled) return;
        const page = await pdf.getPage(num);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(2.5, Math.max(0.5, (availableWidth / base.width) * zoom)) });
        const canvas = canvasRefs.current[num - 1];
        if (!canvas) continue;
        const ctx = canvas.getContext("2d", { alpha: false });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        await page.render({ canvasContext: ctx, viewport }).promise;
      }
    }
    renderPages();
    return () => {
      cancelled = true;
    };
  }, [pdf, zoom]);

  const scrollToPage = useCallback(
    (page) => {
      const next = Math.min(Math.max(page, 1), pageCount || 1);
      setCurrentPage(next);
      canvasRefs.current[next - 1]?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    [pageCount]
  );

  const onScroll = () => {
    const root = viewportRef.current;
    if (!root) return;
    let visible = 1;
    for (let i = 0; i < canvasRefs.current.length; i += 1) {
      if (canvasRefs.current[i]?.offsetTop <= root.scrollTop + 80) visible = i + 1;
    }
    setCurrentPage(visible);
  };

  const download = async () => {
    try {
      const { blob } = await documentsAPI.getFileBlob(document._id || document.id || documentId, memSpaceId);
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement("a");
      link.href = url;
      link.download = docName;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setPreviewError("Unable to download the original document.");
    }
  };

  const renderStructuredDoc = () => {
    const raw = document?.extractedText || "";
    const pages = document?.pages || [];

    if (isCsv || isXlsx) {
      const rows = raw.split("\n").filter(Boolean).map((r) => r.split(","));
      return (
        <div style={{ padding: "24px", maxWidth: "900px", margin: "0 auto", width: "100%" }}>
          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-color)",
              borderRadius: "14px",
              overflow: "auto",
              boxShadow: "0 12px 35px rgba(0,0,0,0.06)",
              maxHeight: "75vh",
            }}
          >
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
              <tbody>
                {rows.map((row, r) => (
                  <tr key={r} style={{ borderBottom: "1px solid var(--border-color)", background: r === 0 ? "var(--bg-tertiary)" : "transparent" }}>
                    {row.map((cell, c) =>
                      r === 0 ? (
                        <th key={c} style={{ padding: "10px 14px", textAlign: "left", fontWeight: 600, color: "var(--text-primary)" }}>
                          {cell.trim()}
                        </th>
                      ) : (
                        <td key={c} style={{ padding: "8px 14px", color: "var(--text-secondary)" }}>
                          {cell.trim()}
                        </td>
                      )
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    }

    if (pages.length > 0) {
      return (
        <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "20px", alignItems: "center" }}>
          {pages.map((p, idx) => (
            <div
              key={idx}
              style={{
                width: "100%",
                maxWidth: "800px",
                background: "var(--bg-card)",
                border: "1px solid var(--border-color)",
                borderRadius: "12px",
                padding: "40px",
                boxShadow: "0 12px 35px rgba(0,0,0,0.06)",
                minHeight: "500px",
                position: "relative",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--border-color)", paddingBottom: "12px", marginBottom: "20px" }}>
                <span style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase" }}>
                  {format.label} · Page {p.pageNumber || idx + 1}
                </span>
                <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>{p.origin === "ocr" ? "OCR Extracted" : "Digital Text"}</span>
              </div>
              <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.7, fontSize: "14px", color: "var(--text-primary)", fontFamily: "system-ui, -apple-system, sans-serif" }}>
                {p.text}
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (raw) {
      return (
        <div style={{ padding: "24px", display: "flex", justifyContent: "center" }}>
          <div
            style={{
              width: "100%",
              maxWidth: "800px",
              background: "var(--bg-card)",
              border: "1px solid var(--border-color)",
              borderRadius: "12px",
              padding: "40px",
              boxShadow: "0 12px 35px rgba(0,0,0,0.06)",
              minHeight: "400px",
            }}
          >
            <div style={{ borderBottom: "1px solid var(--border-color)", paddingBottom: "12px", marginBottom: "20px" }}>
              <span style={{ fontSize: "12px", color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase" }}>
                {format.label} Document View
              </span>
            </div>
            <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.7, fontSize: "14px", color: "var(--text-primary)", fontFamily: isText ? "monospace" : "inherit" }}>
              {raw}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="preview-unavailable" style={{ textAlign: "center", padding: "60px 20px" }}>
        <AlertCircle size={40} style={{ color: "var(--accent-primary)", marginBottom: "16px" }} />
        <h3 style={{ fontSize: "18px", margin: "0 0 8px 0", color: "var(--text-primary)" }}>Document Content Ready</h3>
        <p style={{ fontSize: "14px", color: "var(--text-secondary)", margin: "0 0 20px 0" }}>
          This file is indexed in MemoryWeaver RAG and ready for Ask queries.
        </p>
        <button className="primary-button compact" onClick={download}>
          <Download size={14} /> Download Original File
        </button>
      </div>
    );
  };

  return (
    <div className="document-viewer-backdrop" role="dialog" aria-modal="true" aria-labelledby="doc-preview-title" onClick={onClose}>
      <section className="document-viewer" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "1100px", width: "95vw" }}>
        <header className="document-viewer-header">
          <div className="document-viewer-title">
            <FileText aria-hidden="true" />
            <div>
              <h2 id="doc-preview-title" title={docName}>
                {docName}
              </h2>
              <span>
                {format.fullBadge} · {getDocumentStatus(document?.status || "ready")} {formatFileSize(document?.size) ? `· ${formatFileSize(document?.size)}` : ""}
              </span>
            </div>
          </div>
          <div className="document-viewer-actions">
            <button className="secondary-button compact" onClick={download}>
              <Download size={15} />
              <span>Download</span>
            </button>
            <button className="icon-button" onClick={onClose} aria-label="Close document preview" title="Close preview">
              <X size={19} />
            </button>
          </div>
        </header>

        {pdf && (
          <div className="document-viewer-toolbar">
            <button className="icon-button" onClick={() => scrollToPage(currentPage - 1)} disabled={currentPage <= 1} aria-label="Previous page">
              ‹
            </button>
            <span>{pageCount ? `${currentPage} / ${pageCount}` : "Loading pages…"}</span>
            <button className="icon-button" onClick={() => scrollToPage(currentPage + 1)} disabled={currentPage >= pageCount} aria-label="Next page">
              ›
            </button>
            <i />
            <button className="icon-button" onClick={() => setZoom((v) => Math.max(0.6, v - 0.15))} aria-label="Zoom out">
              <Minus size={16} />
            </button>
            <span>{Math.round(zoom * 100)}%</span>
            <button className="icon-button" onClick={() => setZoom((v) => Math.min(2, v + 0.15))} aria-label="Zoom in">
              <Plus size={16} />
            </button>
            <button className="icon-button" onClick={() => setZoom(1)} aria-label="Fit width" title="Fit width">
              <Maximize2 size={16} />
            </button>
          </div>
        )}

        <main className="document-viewer-workspace" ref={viewportRef} onScroll={onScroll}>
          {loading ? (
            <div className="preview-loading">
              <Loader2 className="spin" /> Loading document…
            </div>
          ) : pdf ? (
            <div className="pdf-pages">
              {Array.from({ length: pageCount }, (_, i) => (
                <canvas
                  key={i}
                  ref={(el) => {
                    canvasRefs.current[i] = el;
                  }}
                  aria-label={`Page ${i + 1} of ${pageCount}`}
                />
              ))}
            </div>
          ) : (
            renderStructuredDoc()
          )}
        </main>
      </section>
    </div>
  );
}

export default DocumentPreviewModal;
