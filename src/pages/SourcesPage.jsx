import { useState } from "react";
import AppLayout from "../components/layout/AppLayout";
import SourceCard from "../components/memory/SourceCard";
import Toast from "../components/common/Toast";
import { MOCK_SOURCES } from "../data/sourcesData";

function SourcesPage() {
  const [sources, setSources] = useState(MOCK_SOURCES);
  const [toast, setToast] = useState(null);
  const [activeModalSource, setActiveModalSource] = useState(null);

  // File import flow states
  const [isDragging, setIsDragging] = useState(false);
  const [importStep, setImportStep] = useState("idle"); // idle -> uploading -> previewing -> saved
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [extractedMetadata, setExtractedMetadata] = useState(null);

  const handleSync = (sourceName) => {
    setToast({
      message: `${sourceName} synchronized successfully! Memory graph updated.`,
      type: "success"
    });
  };

  const handleConnectTrigger = (sourceName) => {
    setActiveModalSource(sourceName);
  };

  const handleConfirmConnect = () => {
    if (!activeModalSource) return;
    setSources((prev) =>
      prev.map((s) =>
        s.name === activeModalSource
          ? {
              ...s,
              status: "Connected",
              connectedAccount: "user.memory@gmail.com",
              itemsSynced: 84,
              lastSynced: "Just now",
              badgeColor: "success"
            }
          : s
      )
    );
    setToast({
      message: `${activeModalSource} connected successfully! Data ingestion queue started.`,
      type: "success"
    });
    setActiveModalSource(null);
  };

  // Mock upload simulations
  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      startUploadFlow(files[0]);
    }
  };

  const handleFileSelect = (e) => {
    const files = e.target.files;
    if (files.length > 0) {
      startUploadFlow(files[0]);
    }
  };

  const startUploadFlow = (file) => {
    setUploadedFile(file);
    setImportStep("uploading");
    setUploadProgress(0);

    let currentProgress = 0;
    const interval = setInterval(() => {
      currentProgress += 10;
      setUploadProgress(currentProgress);
      if (currentProgress >= 100) {
        clearInterval(interval);
        generateMockMetadata(file);
      }
    }, 150);
  };

  const generateMockMetadata = (file) => {
    const isZip = file.name.endsWith(".zip");
    
    // Simulate metadata extraction from EXIF or ZIP contents
    setTimeout(() => {
      setExtractedMetadata({
        title: isZip ? "Google Takeout Import" : file.name.split(".")[0],
        date: "July 24, 2026",
        location: isZip ? "Various Locations" : "Goa, India",
        description: isZip 
          ? "Imported bundle containing photos and location histories." 
          : "Local memory photo imported from device storage.",
        mediaCount: isZip ? 142 : 1,
        cameraInfo: isZip ? "Multiple Devices" : "iPhone 15 Pro, 24mm f/1.78",
        size: (file.size / (1024 * 1024)).toFixed(2) + " MB"
      });
      setImportStep("previewing");
    }, 400);
  };

  const handleSaveToLibrary = () => {
    // Add memory to global session simulation (using localStorage or just updating UI status)
    const stored = localStorage.getItem("custom_memories");
    const customList = stored ? JSON.parse(stored) : [];
    
    const newMemory = {
      id: `imported-${Date.now()}`,
      title: extractedMetadata.title,
      location: extractedMetadata.location,
      dateFormatted: extractedMetadata.date,
      description: extractedMetadata.description,
      coverImage: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=800&auto=format&fit=crop",
      mediaCount: extractedMetadata.mediaCount,
      peopleCount: 2,
      sources: [{ name: "Local Upload", count: extractedMetadata.mediaCount }]
    };

    customList.push(newMemory);
    localStorage.setItem("custom_memories", JSON.stringify(customList));

    // Also update sources counts
    setSources((prev) => 
      prev.map((s) => 
        s.id === "device_photos" || s.id === "google_takeout"
          ? {
              ...s,
              status: "Connected",
              itemsSynced: s.itemsSynced + extractedMetadata.mediaCount,
              lastSynced: "Just now",
              badgeColor: "success"
            }
          : s
      )
    );

    setToast({
      message: `Successfully imported "${extractedMetadata.title}" into memories library!`,
      type: "success"
    });
    
    setImportStep("saved");
    setTimeout(() => {
      setImportStep("idle");
      setUploadedFile(null);
      setExtractedMetadata(null);
    }, 2000);
  };

  return (
    <AppLayout title="Memory Sources & Connectors" subtitle="INGESTION & CONNECTOR LAYER">
      <div className="sources-intro-box">
        <div className="intro-text">
          <span className="sparkle-badge">✦ Modular Ingestion Architecture</span>
          <h2>Bring your memories together safely</h2>
          <p>
            Connect Google Photos, or upload files directly. Data processing occurs asynchronously with user consent and revocable permissions.
          </p>
        </div>
      </div>

      {/* CORE FILE UPLOADER SECTION */}
      <div className="upload-container-card" style={{ marginBottom: "2rem" }}>
        <h3 style={{ marginBottom: "1rem", fontSize: "1.2rem", fontWeight: "600" }}>Direct Upload & Archive Ingestion</h3>
        
        {importStep === "idle" && (
          <div 
            className={`drag-drop-zone ${isDragging ? "dragging" : ""}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <div className="upload-icon">📤</div>
            <p>Drag and drop <strong>Device Photos</strong> or <strong>Google Takeout ZIP</strong> archives here</p>
            <span>or</span>
            <label className="primary-button compact select-file-btn">
              Browse Files
              <input type="file" onChange={handleFileSelect} style={{ display: "none" }} accept=".zip,.jpg,.jpeg,.png" />
            </label>
          </div>
        )}

        {importStep === "uploading" && (
          <div className="upload-progress-state">
            <h4>Uploading and Ingesting {uploadedFile?.name}...</h4>
            <div className="sync-progress-bar-wrapper" style={{ margin: "1.5rem 0 0.5rem 0" }}>
              <div className="sync-progress-bar" style={{ width: `${uploadProgress}%` }}></div>
            </div>
            <p className="progress-text">{uploadProgress}% processed • Reading EXIF structures & JSON descriptors</p>
          </div>
        )}

        {importStep === "previewing" && extractedMetadata && (
          <div className="upload-preview-state">
            <div className="preview-header">
              <span className="preview-badge">✦ Metadata Extracted</span>
              <h4>Confirm Import Details</h4>
            </div>
            
            <div className="preview-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", margin: "1.5rem 0" }}>
              <div className="preview-field">
                <label>Memory Title</label>
                <input 
                  type="text" 
                  value={extractedMetadata.title} 
                  onChange={(e) => setExtractedMetadata({...extractedMetadata, title: e.target.value})} 
                  className="filter-select"
                  style={{ width: "100%", color: "var(--text-primary)", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "6px", padding: "0.5rem" }}
                />
              </div>
              <div className="preview-field">
                <label>Detected Date</label>
                <input 
                  type="text" 
                  value={extractedMetadata.date} 
                  onChange={(e) => setExtractedMetadata({...extractedMetadata, date: e.target.value})} 
                  className="filter-select"
                  style={{ width: "100%", color: "var(--text-primary)", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "6px", padding: "0.5rem" }}
                />
              </div>
              <div className="preview-field">
                <label>Detected Location</label>
                <input 
                  type="text" 
                  value={extractedMetadata.location} 
                  onChange={(e) => setExtractedMetadata({...extractedMetadata, location: e.target.value})} 
                  className="filter-select"
                  style={{ width: "100%", color: "var(--text-primary)", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "6px", padding: "0.5rem" }}
                />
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
              <textarea 
                value={extractedMetadata.description} 
                onChange={(e) => setExtractedMetadata({...extractedMetadata, description: e.target.value})} 
                className="filter-select"
                style={{ width: "100%", color: "var(--text-primary)", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "6px", padding: "0.5rem", minHeight: "60px" }}
              />
            </div>

            <div style={{ display: "flex", gap: "1rem", justifyContent: "flex-end" }}>
              <button className="secondary-button compact" onClick={() => setImportStep("idle")}>Cancel</button>
              <button className="primary-button compact" onClick={handleSaveToLibrary}>Save to Library</button>
            </div>
          </div>
        )}

        {importStep === "saved" && (
          <div className="upload-success-state" style={{ textAlign: "center", padding: "2rem" }}>
            <span style={{ fontSize: "3rem" }}>✅</span>
            <h4 style={{ margin: "1rem 0 0.5rem 0" }}>Memory Indexed Successfully!</h4>
            <p className="text-secondary">Added to your personal timeline and catalog.</p>
          </div>
        )}
      </div>

      <div className="sources-grid">
        {sources.map((source) => (
          <SourceCard
            key={source.id}
            source={source}
            onSync={handleSync}
            onConnect={handleConnectTrigger}
          />
        ))}
      </div>

      {/* CONNECT MOCK MODAL */}
      {activeModalSource && (
        <div className="search-modal-backdrop" onClick={() => setActiveModalSource(null)}>
          <div className="add-memory-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Connect {activeModalSource}</h2>
              <button className="toast-close" onClick={() => setActiveModalSource(null)}>
                ✕
              </button>
            </div>

            <div className="connect-modal-body">
              <p>
                MemoryWeaver will request read access to ingest exported metadata, timestamps, and media assets.
              </p>
              <div className="permission-checklist">
                <div>✓ Read photos & videos metadata</div>
                <div>✓ Extract timestamp & EXIF geolocation</div>
                <div>✓ Voluntary access (Revocable anytime)</div>
              </div>
            </div>

            <div className="modal-actions">
              <button className="secondary-button" onClick={() => setActiveModalSource(null)}>
                Cancel
              </button>
              <button className="primary-button" onClick={handleConfirmConnect}>
                Authorize & Connect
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
