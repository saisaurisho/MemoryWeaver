import { useState } from "react";
import { Upload, CheckCircle, Sparkles, X, ArrowRight, Zap, Shield, RefreshCw, Info, PlugZap, Cloud, HardDrive, Package, FileText, Users } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import Toast from "../components/common/Toast";
import { MOCK_SOURCES } from "../services/mockData";
import { importsAPI } from "../services/api";

const SOURCE_ICONS = {
  google_photos: Cloud,
  device_photos: HardDrive,
  google_takeout: Package,
  documents_pdf: FileText,
  invite_contributor: Users,
};

const STATUS_CONFIG = {
  Connected:       { label: "Connected",        color: "var(--success-color, #22c55e)", bg: "rgba(34,197,94,0.1)" },
  "Ready to Import": { label: "Ready to Import",  color: "#f59e0b",                       bg: "rgba(245,158,11,0.1)" },
  "Not Connected": { label: "Not Connected",    color: "var(--text-muted)",             bg: "var(--bg-tertiary)" },
};

const tips = [
  { icon: Zap,      title: "Fastest Import",   body: "Upload a Google Takeout ZIP to bulk-ingest thousands of photos with full metadata in one shot." },
  { icon: Shield,   title: "Privacy First",    body: "All processing happens on your own server. No third-party cloud ever receives your raw media." },
  { icon: RefreshCw,title: "Stay in Sync",     body: "Reconnect Google Photos periodically so new albums and recent trips are automatically ingested." },
  { icon: Info,     title: "EXIF Geolocation", body: "Device photos carry GPS coordinates in their EXIF data — MemoryWeaver reads these to pin your memories on the map." },
];

function SourceCard({ source, onSync, onConnect }) {
  const Icon = SOURCE_ICONS[source.id] || PlugZap;
  const statusCfg = STATUS_CONFIG[source.status] || STATUS_CONFIG["Not Connected"];
  const isConnected = source.status === "Connected";

  return (
    <div className="source-hub-card">
      <div className="source-hub-card-top">
        <div className="source-hub-icon-wrap">
          <Icon size={22} strokeWidth={1.8} />
        </div>
        <span className="source-hub-badge" style={{ color: statusCfg.color, background: statusCfg.bg }}>
          {statusCfg.label}
        </span>
      </div>

      <h3 className="source-hub-name">{source.name}</h3>
      <p className="source-hub-category">{source.category}</p>
      <p className="source-hub-description">{source.description}</p>

      {isConnected && (
        <div className="source-hub-meta">
          <div className="source-hub-meta-row">
            <span className="source-hub-meta-label">Account</span>
            <span className="source-hub-meta-value">{source.connectedAccount}</span>
          </div>
          <div className="source-hub-meta-row">
            <span className="source-hub-meta-label">Items synced</span>
            <span className="source-hub-meta-value">{source.itemsSynced.toLocaleString()}</span>
          </div>
          <div className="source-hub-meta-row">
            <span className="source-hub-meta-label">Last synced</span>
            <span className="source-hub-meta-value">{source.lastSynced}</span>
          </div>
        </div>
      )}

      <div className="source-hub-types">
        {source.supportedTypes.map((t) => (
          <span key={t} className="source-hub-type-tag">{t}</span>
        ))}
      </div>

      <button
        className={isConnected ? "source-hub-sync-btn" : "source-hub-connect-btn"}
        onClick={() => isConnected ? onSync(source.name) : onConnect(source.name)}
      >
        {isConnected ? (
          <><RefreshCw size={14} strokeWidth={2} /> Sync Now</>
        ) : (
          <><PlugZap size={14} strokeWidth={2} /> Connect</>
        )}
      </button>
    </div>
  );
}

function SourcesPage() {
  const [sources, setSources] = useState(MOCK_SOURCES);
  const [toast, setToast] = useState(null);
  const [activeModalSource, setActiveModalSource] = useState(null);

  const [isDragging, setIsDragging] = useState(false);
  const [importStep, setImportStep] = useState("idle");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [extractedMetadata, setExtractedMetadata] = useState(null);

  const handleSync = (sourceName) => {
    setToast({ message: `${sourceName} synchronized successfully! Memory graph updated.`, type: "success" });
  };

  const handleConnectTrigger = (sourceName) => setActiveModalSource(sourceName);

  const handleConfirmConnect = () => {
    if (!activeModalSource) return;
    setSources((prev) =>
      prev.map((s) =>
        s.name === activeModalSource
          ? { ...s, status: "Connected", connectedAccount: "user.memory@gmail.com", itemsSynced: 84, lastSynced: "Just now", badgeColor: "success" }
          : s
      )
    );
    setToast({ message: `${activeModalSource} connected successfully! Data ingestion queue started.`, type: "success" });
    setActiveModalSource(null);
  };

  const handleDragOver = (e) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = () => setIsDragging(false);
  const handleDrop = (e) => {
    e.preventDefault(); setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files.length > 0) startUploadFlow(files[0]);
  };
  const handleFileSelect = (e) => {
    const files = e.target.files;
    if (files.length > 0) startUploadFlow(files[0]);
  };

  const startUploadFlow = (file) => {
    setUploadedFile(file);
    setImportStep("uploading");
    setUploadProgress(0);
    let cur = 0;
    const iv = setInterval(() => {
      cur += 10;
      setUploadProgress(cur);
      if (cur >= 100) { clearInterval(iv); generateMockMetadata(file); }
    }, 150);
  };

  const generateMockMetadata = (file) => {
    const isZip = file.name.endsWith(".zip");
    setTimeout(() => {
      setExtractedMetadata({
        title: isZip ? "Google Takeout Import" : file.name.split(".")[0],
        date: "July 24, 2026",
        location: isZip ? "Various Locations" : "Goa, India",
        description: isZip
          ? "Imported bundle containing photos and location histories."
          : "Local memory photo imported from device storage.",
        mediaCount: isZip ? 142 : 1,
        size: (file.size / (1024 * 1024)).toFixed(2) + " MB"
      });
      setImportStep("previewing");
    }, 400);
  };

  const handleSaveToLibrary = async () => {
    try {
      const isZip = uploadedFile.name.endsWith(".zip");
      await importsAPI.upload(uploadedFile.name, uploadedFile.size, isZip ? "zip" : "image", "personal");
      setSources((prev) =>
        prev.map((s) =>
          s.id === "device_photos" || s.id === "google_takeout"
            ? { ...s, status: "Connected", itemsSynced: s.itemsSynced + extractedMetadata.mediaCount, lastSynced: "Just now", badgeColor: "success" }
            : s
        )
      );
      setToast({ message: `Successfully imported "${extractedMetadata.title}" into memories library!`, type: "success" });
      setImportStep("saved");
      setTimeout(() => { setImportStep("idle"); setUploadedFile(null); setExtractedMetadata(null); }, 2000);
    } catch (err) {
      setToast({ message: `Failed to save imported memory: ${err.message}`, type: "error" });
      setImportStep("idle");
    }
  };

  const connected = sources.filter(s => s.status === "Connected");
  const notConnected = sources.filter(s => s.status !== "Connected");

  return (
    <AppLayout title="Memory Sources" subtitle="INGESTION HUB">

      {/* HERO BANNER */}
      <div className="sources-hero-banner">
        <div className="sources-hero-text">
          <span className="sources-hero-eyebrow">
            <Sparkles size={12} strokeWidth={2.5} /> Modular Ingestion Architecture
          </span>
          <h2>Bring every memory home</h2>
          <p>
            Connect cloud services, import from device, or upload archives. MemoryWeaver ingests your data,
            extracts metadata, and weaves everything into a unified timeline — without ever leaving your server.
          </p>
        </div>
        <div className="sources-hero-stats">
          <div className="sources-stat">
            <span className="sources-stat-value">{sources.reduce((a, s) => a + s.itemsSynced, 0).toLocaleString()}</span>
            <span className="sources-stat-label">Items Indexed</span>
          </div>
          <div className="sources-stat-divider" />
          <div className="sources-stat">
            <span className="sources-stat-value">{connected.length}</span>
            <span className="sources-stat-label">Active Sources</span>
          </div>
          <div className="sources-stat-divider" />
          <div className="sources-stat">
            <span className="sources-stat-value">{sources.length}</span>
            <span className="sources-stat-label">Available</span>
          </div>
        </div>
      </div>

      {/* CONNECTED SOURCES */}
      {connected.length > 0 && (
        <section className="sources-section">
          <div className="sources-section-header">
            <h3 className="sources-section-title">Active Sources</h3>
            <span className="sources-section-badge">{connected.length} connected</span>
          </div>
          <div className="source-hub-grid">
            {connected.map(s => (
              <SourceCard key={s.id} source={s} onSync={handleSync} onConnect={handleConnectTrigger} />
            ))}
          </div>
        </section>
      )}

      {/* AVAILABLE SOURCES */}
      {notConnected.length > 0 && (
        <section className="sources-section">
          <div className="sources-section-header">
            <h3 className="sources-section-title">Available Sources</h3>
            <span className="sources-section-badge neutral">{notConnected.length} available</span>
          </div>
          <div className="source-hub-grid">
            {notConnected.map(s => (
              <SourceCard key={s.id} source={s} onSync={handleSync} onConnect={handleConnectTrigger} />
            ))}
          </div>
        </section>
      )}

      {/* DIRECT UPLOAD */}
      <section className="sources-section">
        <div className="sources-section-header">
          <h3 className="sources-section-title">Direct Upload</h3>
          <span className="sources-section-badge neutral">Photos &amp; Archives</span>
        </div>

        <div className="sources-upload-card">
          {importStep === "idle" && (
            <div
              className={`drag-drop-zone ${isDragging ? "dragging" : ""}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <div className="upload-icon"><Upload size={26} strokeWidth={1.8} /></div>
              <p>Drag &amp; drop <strong>Device Photos</strong> or a <strong>Google Takeout ZIP</strong> here</p>
              <span>or</span>
              <label className="primary-button compact select-file-btn">
                Browse Files
                <input type="file" onChange={handleFileSelect} style={{ display: "none" }} accept=".zip,.jpg,.jpeg,.png" />
              </label>
              <p className="upload-hint">Supports JPG, PNG, HEIC, ZIP archives up to 5 GB</p>
            </div>
          )}

          {importStep === "uploading" && (
            <div className="upload-progress-state">
              <h4>Uploading {uploadedFile?.name}…</h4>
              <div className="sync-progress-bar-wrapper" style={{ margin: "1.5rem 0 0.5rem" }}>
                <div className="sync-progress-bar" style={{ width: `${uploadProgress}%` }} />
              </div>
              <p className="progress-text">{uploadProgress}% — Reading EXIF structures &amp; JSON descriptors</p>
            </div>
          )}

          {importStep === "previewing" && extractedMetadata && (
            <div className="upload-preview-state">
              <div className="preview-header">
                <span className="preview-badge"><Sparkles size={14} /> Metadata Extracted</span>
                <h4>Confirm Import Details</h4>
              </div>
              <div className="preview-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", margin: "1.5rem 0" }}>
                <div className="preview-field">
                  <label>Memory Title</label>
                  <input type="text" value={extractedMetadata.title} onChange={(e) => setExtractedMetadata({ ...extractedMetadata, title: e.target.value })} className="filter-select" style={{ width: "100%", color: "var(--text-primary)", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "6px", padding: "0.5rem" }} />
                </div>
                <div className="preview-field">
                  <label>Detected Date</label>
                  <input type="text" value={extractedMetadata.date} onChange={(e) => setExtractedMetadata({ ...extractedMetadata, date: e.target.value })} className="filter-select" style={{ width: "100%", color: "var(--text-primary)", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "6px", padding: "0.5rem" }} />
                </div>
                <div className="preview-field">
                  <label>Detected Location</label>
                  <input type="text" value={extractedMetadata.location} onChange={(e) => setExtractedMetadata({ ...extractedMetadata, location: e.target.value })} className="filter-select" style={{ width: "100%", color: "var(--text-primary)", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "6px", padding: "0.5rem" }} />
                </div>
                <div className="preview-field">
                  <label>Media Assets Found</label>
                  <div style={{ padding: "0.5rem", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "6px" }}>
                    <strong>{extractedMetadata.mediaCount} items</strong> ({extractedMetadata.size})
                  </div>
                </div>
              </div>
              <div className="preview-field" style={{ marginBottom: "1.5rem" }}>
                <label>Story Notes / Description</label>
                <textarea value={extractedMetadata.description} onChange={(e) => setExtractedMetadata({ ...extractedMetadata, description: e.target.value })} className="filter-select" style={{ width: "100%", color: "var(--text-primary)", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "6px", padding: "0.5rem", minHeight: "60px" }} />
              </div>
              <div style={{ display: "flex", gap: "1rem", justifyContent: "flex-end" }}>
                <button className="secondary-button compact" onClick={() => setImportStep("idle")}>Cancel</button>
                <button className="primary-button compact" onClick={handleSaveToLibrary}>Save to Library</button>
              </div>
            </div>
          )}

          {importStep === "saved" && (
            <div className="upload-success-state" style={{ textAlign: "center", padding: "3rem" }}>
              <CheckCircle size={52} strokeWidth={1.5} style={{ color: "var(--success-color, #22c55e)", marginBottom: "1rem" }} />
              <h4>Memory Indexed Successfully!</h4>
              <p className="text-secondary">Added to your personal timeline and catalog.</p>
            </div>
          )}
        </div>
      </section>

      {/* TIPS */}
      <section className="sources-section">
        <div className="sources-section-header">
          <h3 className="sources-section-title">Helpful Tips</h3>
        </div>
        <div className="sources-tips-grid">
          {tips.map((tip) => {
            const Icon = tip.icon;
            return (
              <div key={tip.title} className="sources-tip-card">
                <div className="sources-tip-icon"><Icon size={18} strokeWidth={2} /></div>
                <div>
                  <strong className="sources-tip-title">{tip.title}</strong>
                  <p className="sources-tip-body">{tip.body}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* CONNECT MODAL */}
      {activeModalSource && (
        <div className="search-modal-backdrop" onClick={() => setActiveModalSource(null)}>
          <div className="add-memory-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Connect {activeModalSource}</h2>
              <button className="toast-close" onClick={() => setActiveModalSource(null)} style={{ background: "transparent", border: "none", padding: "6px", cursor: "pointer" }}>
                <X size={18} strokeWidth={2} />
              </button>
            </div>
            <div className="connect-modal-body">
              <p>MemoryWeaver will request read access to ingest exported metadata, timestamps, and media assets.</p>
              <div className="permission-checklist">
                <div>✓ Read photos &amp; videos metadata</div>
                <div>✓ Extract timestamp &amp; EXIF geolocation</div>
                <div>✓ Voluntary access (Revocable anytime)</div>
              </div>
            </div>
            <div className="modal-actions">
              <button className="secondary-button" onClick={() => setActiveModalSource(null)}>Cancel</button>
              <button className="primary-button" onClick={handleConfirmConnect}>
                <PlugZap size={15} strokeWidth={2} /> Authorize &amp; Connect
              </button>
            </div>
          </div>
        </div>
      )}

      <Toast message={toast?.message} type={toast?.type} onClose={() => setToast(null)} />
    </AppLayout>
  );
}

export default SourcesPage;
