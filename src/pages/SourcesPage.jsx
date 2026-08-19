import { useState, useEffect } from "react";
import { Upload, CheckCircle, Sparkles, X, Zap, Shield, RefreshCw, Info, PlugZap, Cloud, HardDrive, Package, FileText, Users, AlertCircle } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import Toast from "../components/common/Toast";
import { importsAPI } from "../services/api";

const SOURCE_ICONS = {
  google_photos: Cloud,
  device_photos: HardDrive,
  google_takeout: Package,
  documents_pdf: FileText,
  invite_contributor: Users,
};

const STATUS_CONFIG = {
  Connected:       { label: "Connected",        color: "var(--color-success, #059669)", bg: "var(--color-success-bg)" },
  "Ready to Import": { label: "Ready to Import",  color: "#d97706",                       bg: "var(--color-warning-bg)" },
  "Not Connected": { label: "Not Connected",    color: "var(--text-muted)",             bg: "var(--bg-tertiary)" },
  Syncing:         { label: "Syncing",         color: "#3b82f6",                       bg: "var(--color-info-bg)" },
  "Sync Failed":   { label: "Sync Failed",     color: "var(--color-danger, #ef4444)",  bg: "var(--color-danger-bg)" },
  "Coming Soon":   { label: "Coming Soon",     color: "var(--text-muted)",             bg: "var(--bg-tertiary)" },
};

// Available source definitions (static configuration)
const AVAILABLE_SOURCES = [
  {
    id: "google_photos",
    name: "Google Photos",
    category: "Cloud Media",
    description: "Import photo libraries, geotags, faces, and album metadata directly.",
    supportedTypes: ["JPG", "PNG", "MP4", "EXIF Metadata"],
    actionType: "connect",
  },
  {
    id: "device_photos",
    name: "Device Photos",
    category: "Local Storage",
    description: "Direct folder import from phone, camera SD card, or computer drive.",
    supportedTypes: ["RAW", "JPEG", "HEIC", "MOV"],
    actionType: "import",
  },
  {
    id: "google_takeout",
    name: "Google Takeout ZIP",
    category: "ZIP Archive",
    description: "Ingest entire Google Takeout ZIP files. Extracts dates, camera descriptions, and metadata.",
    supportedTypes: ["ZIP", "JSON Metadata"],
    actionType: "upload",
  },
  {
    id: "documents_pdf",
    name: "Documents",
    category: "Files",
    description: "OCR flight tickets, hotel reservations, itineraries, and diary notes.",
    supportedTypes: ["PDF", "PNG Screenshots", "Docs"],
    actionType: "upload",
  },
  {
    id: "invite_contributor",
    name: "Invite Contributor",
    category: "Collaboration",
    description: "Enable friends or family members to sync or upload memories to your timelines.",
    supportedTypes: ["Co-author access"],
    actionType: "invite",
  },
];

// Format date to human-readable format
const formatLastSync = (dateString) => {
  if (!dateString || dateString === "Never") return "Never synced";
  
  try {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
    
    return date.toLocaleDateString('en-US', { 
      day: 'numeric', 
      month: 'short', 
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  } catch {
    return dateString;
  }
};

const tips = [
  { icon: Zap,      title: "Fastest Import",   body: "Upload a Google Takeout ZIP to bulk-ingest photos with metadata in one shot." },
  { icon: Shield,   title: "Privacy First",    body: "Your data stays in your MemSpace. Media processing and storage happen on your own infrastructure." },
  { icon: RefreshCw,title: "Manual Sync",     body: "Connect to cloud services and sync manually when you want to import new content." },
  { icon: Info,     title: "EXIF Support",    body: "Imported photos can retain EXIF data including timestamps and location information when available." },
];

function SourceCard({ source, onAction, isProcessing }) {
  const Icon = SOURCE_ICONS[source.id] || PlugZap;
  const statusCfg = STATUS_CONFIG[source.status] || STATUS_CONFIG["Not Connected"];
  const isConnected = source.status === "Connected";
  const isSyncing = source.status === "Syncing";
  
  // Determine button text and action based on source type and status
  const getButtonConfig = () => {
    if (isSyncing) {
      return { text: "Syncing...", icon: RefreshCw, disabled: true };
    }
    
    if (isConnected) {
      return { text: "Sync Now", icon: RefreshCw, disabled: false };
    }
    
    // Not connected - action depends on source type
    switch (source.actionType) {
      case "import":
        return { text: "Import", icon: Upload, disabled: false };
      case "upload":
        return { text: "Upload", icon: Upload, disabled: false };
      case "invite":
        return { text: "Invite Contributor", icon: Users, disabled: false };
      case "connect":
      default:
        return { text: "Connect", icon: PlugZap, disabled: false };
    }
  };
  
  const buttonConfig = getButtonConfig();
  const ButtonIcon = buttonConfig.icon;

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

      {isConnected && source.connectedAccount && (
        <div className="source-hub-meta">
          <div className="source-hub-meta-row">
            <span className="source-hub-meta-label">Account</span>
            <span className="source-hub-meta-value">{source.connectedAccount}</span>
          </div>
          {source.itemsSynced > 0 && (
            <div className="source-hub-meta-row">
              <span className="source-hub-meta-label">Items synced</span>
              <span className="source-hub-meta-value">{source.itemsSynced.toLocaleString()}</span>
            </div>
          )}
          <div className="source-hub-meta-row">
            <span className="source-hub-meta-label">Last synced</span>
            <span className="source-hub-meta-value">{formatLastSync(source.lastSynced)}</span>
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
        onClick={() => onAction(source.id, source.actionType)}
        disabled={buttonConfig.disabled || isProcessing}
      >
        <ButtonIcon size={14} strokeWidth={2} /> {buttonConfig.text}
      </button>
    </div>
  );
}

function SourcesPage() {
  const [sources, setSources] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [activeModalSource, setActiveModalSource] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const [isDragging, setIsDragging] = useState(false);
  const [importStep, setImportStep] = useState("idle");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [extractedMetadata, setExtractedMetadata] = useState(null);
  const [uploadError, setUploadError] = useState(null);

  // Load sources on mount
  useEffect(() => {
    loadSources();
  }, []);

  const loadSources = async () => {
    try {
      setIsLoading(true);
      // TODO: Replace with actual API call when backend source endpoints are available
      // const response = await fetch(`${API_URL}/sources`, {
      //   headers: { Authorization: `Bearer ${getToken()}` }
      // });
      // const data = await handleResponse(response);
      
      // For now, initialize with empty state (no fake data)
      const initializedSources = AVAILABLE_SOURCES.map(source => ({
        ...source,
        status: "Not Connected",
        connectedAccount: null,
        lastSynced: null,
        itemsSynced: 0,
      }));
      
      setSources(initializedSources);
    } catch (error) {
      console.error("Failed to load sources:", error);
      setToast({ message: "Failed to load sources. Please refresh the page.", type: "error" });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSync = async (sourceId) => {
    const source = sources.find(s => s.id === sourceId);
    if (!source) return;

    try {
      setIsProcessing(true);
      setSources(prev => prev.map(s => 
        s.id === sourceId ? { ...s, status: "Syncing" } : s
      ));

      // TODO: Implement actual sync API call
      // await fetch(`${API_URL}/sources/${sourceId}/sync`, {
      //   method: "POST",
      //   headers: { Authorization: `Bearer ${getToken()}` }
      // });

      // Simulate sync delay for now (remove when real API is implemented)
      await new Promise(resolve => setTimeout(resolve, 2000));

      setToast({ message: `${source.name} sync completed. No new items found.`, type: "info" });
      
      // Update last sync time
      setSources(prev => prev.map(s => 
        s.id === sourceId ? { ...s, status: "Connected", lastSynced: new Date().toISOString() } : s
      ));
    } catch (error) {
      console.error("Sync failed:", error);
      setSources(prev => prev.map(s => 
        s.id === sourceId ? { ...s, status: "Sync Failed" } : s
      ));
      setToast({ message: `Failed to sync ${source.name}. Please try again.`, type: "error" });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConnect = (sourceId) => {
    const source = sources.find(s => s.id === sourceId);
    if (!source) return;

    if (source.actionType === "invite") {
      // Handle invite contributor flow
      setActiveModalSource(sourceId);
    } else if (source.actionType === "upload" || source.actionType === "import") {
      // Scroll to upload section
      document.querySelector('.sources-upload-card')?.scrollIntoView({ behavior: 'smooth' });
    } else {
      // Handle connect flow for cloud services
      setActiveModalSource(sourceId);
    }
  };

  const handleConfirmConnect = async () => {
    if (!activeModalSource) return;
    
    try {
      setIsProcessing(true);
      
      // TODO: Implement actual OAuth/connection flow
      // For Google Photos, this would redirect to Google OAuth
      // const response = await fetch(`${API_URL}/sources/${activeModalSource}/connect`, {
      //   method: "POST",
      //   headers: { Authorization: `Bearer ${getToken()}` }
      // });
      
      // Simulate connection for now (remove when real OAuth is implemented)
      await new Promise(resolve => setTimeout(resolve, 1500));

      setToast({ 
        message: `${activeModalSource} connection not yet implemented. This feature requires backend OAuth integration.`, 
        type: "info" 
      });
      setActiveModalSource(null);
    } catch (error) {
      console.error("Connection failed:", error);
      setToast({ message: `Failed to connect to ${activeModalSource}. Please try again.`, type: "error" });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDisconnect = async (sourceId) => {
    const source = sources.find(s => s.id === sourceId);
    if (!source) return;

    try {
      setIsProcessing(true);
      
      // TODO: Implement actual disconnect API call
      // await fetch(`${API_URL}/sources/${sourceId}/disconnect`, {
      //   method: "POST",
      //   headers: { Authorization: `Bearer ${getToken()}` }
      // });

      setSources(prev => prev.map(s => 
        s.id === sourceId ? { 
          ...s, 
          status: "Not Connected", 
          connectedAccount: null, 
          itemsSynced: 0, 
          lastSynced: null 
        } : s
      ));

      setToast({ message: `${source.name} disconnected successfully.`, type: "success" });
    } catch (error) {
      console.error("Disconnect failed:", error);
      setToast({ message: `Failed to disconnect ${source.name}. Please try again.`, type: "error" });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSourceAction = (sourceId, actionType) => {
    const source = sources.find(s => s.id === sourceId);
    if (!source) return;

    switch (actionType) {
      case "connect":
        if (source.status === "Connected") {
          handleSync(sourceId);
        } else {
          handleConnect(sourceId);
        }
        break;
      case "import":
      case "upload":
        // Scroll to upload section
        document.querySelector('.sources-upload-card')?.scrollIntoView({ behavior: 'smooth' });
        break;
      case "invite":
        handleConnect(sourceId);
        break;
      default:
        handleConnect(sourceId);
    }
  };

  const handleDragOver = (e) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = () => setIsDragging(false);
  
  const handleDrop = (e) => {
    e.preventDefault(); 
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      validateAndStartUpload(files[0]);
    }
  };
  
  const handleFileSelect = (e) => {
    const files = e.target.files;
    if (files.length > 0) {
      validateAndStartUpload(files[0]);
    }
  };

  const validateAndStartUpload = (file) => {
    setUploadError(null);
    
    // File type validation
    const allowedTypes = ['.jpg', '.jpeg', '.png', '.heic', '.zip'];
    const fileExtension = '.' + file.name.split('.').pop().toLowerCase();
    
    if (!allowedTypes.includes(fileExtension)) {
      setUploadError(`Unsupported file type: ${fileExtension}. Please upload JPG, PNG, HEIC, or ZIP files.`);
      return;
    }
    
    // File size validation (5GB limit)
    const maxSize = 5 * 1024 * 1024 * 1024; // 5GB in bytes
    if (file.size > maxSize) {
      setUploadError(`File too large. Maximum size is 5GB. Your file is ${(file.size / (1024 * 1024 * 1024)).toFixed(2)}GB.`);
      return;
    }
    
    startUploadFlow(file);
  };

  const startUploadFlow = (file) => {
    setUploadedFile(file);
    setImportStep("uploading");
    setUploadProgress(0);
    setUploadError(null);
    
    // Simulate upload progress (replace with real upload when implemented)
    let cur = 0;
    const iv = setInterval(() => {
      cur += 5;
      setUploadProgress(cur);
      if (cur >= 100) { 
        clearInterval(iv); 
        generateMetadata(file);
      }
    }, 100);
  };

  const generateMetadata = (file) => {
    const isZip = file.name.endsWith(".zip");
    
    // TODO: Replace with actual metadata extraction from backend
    setTimeout(() => {
      setExtractedMetadata({
        title: isZip ? "Google Takeout Import" : file.name.split('.')[0],
        date: new Date().toISOString().split('T')[0],
        location: "Unknown",
        description: isZip
          ? "Imported bundle containing photos and metadata."
          : "Photo imported from device storage.",
        mediaCount: isZip ? 0 : 1, // Will be updated by backend
        size: (file.size / (1024 * 1024)).toFixed(2) + " MB"
      });
      setImportStep("previewing");
    }, 500);
  };

  const handleSaveToLibrary = async () => {
    if (!uploadedFile || !extractedMetadata) return;

    try {
      setImportStep("uploading");
      setUploadProgress(0);
      
      const isZip = uploadedFile.name.endsWith(".zip");
      
      // TODO: Implement actual file upload with FormData
      // const formData = new FormData();
      // formData.append("file", uploadedFile);
      // formData.append("metadata", JSON.stringify(extractedMetadata));
      
      // const response = await fetch(`${API_URL}/imports/upload`, {
      //   method: "POST",
      //   headers: { Authorization: `Bearer ${getToken()}` },
      //   body: formData
      // });
      
      // Simulate upload for now
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Update sources state to reflect the import
      setSources(prev => prev.map(s => {
        if (s.id === "device_photos" && !isZip) {
          return { 
            ...s, 
            status: "Connected", 
            itemsSynced: s.itemsSynced + (extractedMetadata.mediaCount || 1), 
            lastSynced: new Date().toISOString() 
          };
        }
        if (s.id === "google_takeout" && isZip) {
          return { 
            ...s, 
            status: "Connected", 
            itemsSynced: s.itemsSynced + (extractedMetadata.mediaCount || 0), 
            lastSynced: new Date().toISOString() 
          };
        }
        return s;
      }));

      setToast({ message: `Successfully imported "${extractedMetadata.title}" into memories library!`, type: "success" });
      setImportStep("saved");
      
      setTimeout(() => { 
        setImportStep("idle"); 
        setUploadedFile(null); 
        setExtractedMetadata(null); 
      }, 2000);
    } catch (err) {
      console.error("Upload failed:", err);
      setToast({ message: `Failed to import file: ${err.message || "Unknown error"}`, type: "error" });
      setImportStep("idle");
    }
  };

  const handleCancelUpload = () => {
    setImportStep("idle");
    setUploadedFile(null);
    setExtractedMetadata(null);
    setUploadError(null);
  };

  // Calculate statistics
  const totalItemsIndexed = sources.reduce((sum, s) => sum + (s.itemsSynced || 0), 0);
  const connectedSources = sources.filter(s => s.status === "Connected" || s.status === "Syncing");
  const availableSources = sources.filter(s => s.status === "Not Connected" || s.status === "Ready to Import");

  if (isLoading) {
    return (
      <AppLayout title="Memory Sources" subtitle="INGESTION HUB">
        <div style={{ padding: "40px", textAlign: "center" }}>
          <p>Loading sources...</p>
        </div>
      </AppLayout>
    );
  }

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
            <span className="sources-stat-value">{totalItemsIndexed.toLocaleString()}</span>
            <span className="sources-stat-label">Items Indexed</span>
          </div>
          <div className="sources-stat-divider" />
          <div className="sources-stat">
            <span className="sources-stat-value">{connectedSources.length}</span>
            <span className="sources-stat-label">Active Sources</span>
          </div>
          <div className="sources-stat-divider" />
          <div className="sources-stat">
            <span className="sources-stat-value">{availableSources.length}</span>
            <span className="sources-stat-label">Available</span>
          </div>
        </div>
      </div>

      {/* EMPTY STATE */}
      {connectedSources.length === 0 && availableSources.length === 0 && (
        <section className="sources-section">
          <div className="sources-empty-state">
            <div className="sources-empty-icon">
              <PlugZap size={32} strokeWidth={1.5} />
            </div>
            <h3 style={{ fontSize: "var(--text-xl)", fontWeight: 600, color: "var(--text-primary)", marginBottom: "12px" }}>
              No sources configured
            </h3>
            <p style={{ fontSize: "var(--text-base)", color: "var(--text-secondary)", marginBottom: "24px", maxWidth: "400px", margin: "0 auto 24px" }}>
              Connect a source or upload your memories to start building your MemoryWeaver timeline.
            </p>
            <div style={{ display: "flex", gap: "12px", justifyContent: "center", flexWrap: "wrap" }}>
              <button 
                className="primary-button compact"
                onClick={() => document.querySelector('.source-hub-grid')?.scrollIntoView({ behavior: 'smooth' })}
              >
                Browse Sources
              </button>
              <button 
                className="secondary-button compact"
                onClick={() => document.querySelector('.sources-upload-card')?.scrollIntoView({ behavior: 'smooth' })}
              >
                Upload Files
              </button>
            </div>
          </div>
        </section>
      )}

      {/* CONNECTED SOURCES */}
      {connectedSources.length > 0 && (
        <section className="sources-section">
          <div className="sources-section-header">
            <h3 className="sources-section-title">Active Sources</h3>
            <span className="sources-section-badge">{connectedSources.length} connected</span>
          </div>
          <div className="source-hub-grid">
            {connectedSources.map(s => (
              <SourceCard key={s.id} source={s} onAction={handleSourceAction} isProcessing={isProcessing} />
            ))}
          </div>
        </section>
      )}

      {/* AVAILABLE SOURCES */}
      {availableSources.length > 0 && (
        <section className="sources-section">
          <div className="sources-section-header">
            <h3 className="sources-section-title">Available Sources</h3>
            <span className="sources-section-badge neutral">{availableSources.length} available</span>
          </div>
          <div className="source-hub-grid">
            {availableSources.map(s => (
              <SourceCard key={s.id} source={s} onAction={handleSourceAction} isProcessing={isProcessing} />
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
                <input type="file" onChange={handleFileSelect} style={{ display: "none" }} accept=".zip,.jpg,.jpeg,.png,.heic" />
              </label>
              <p className="upload-hint">Supports JPG, PNG, HEIC, ZIP archives up to 5 GB</p>
              {uploadError && (
                <div style={{ 
                  marginTop: "16px", 
                  padding: "12px", 
                  background: "var(--color-danger-bg)", 
                  border: "var(--border-thin) solid var(--color-danger-border)", 
                  borderRadius: "var(--radius-sm)",
                  color: "var(--color-danger)",
                  fontSize: "var(--text-sm)",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px"
                }}>
                  <AlertCircle size={16} />
                  {uploadError}
                </div>
              )}
            </div>
          )}

          {importStep === "uploading" && (
            <div className="upload-progress-state">
              <h4>Uploading {uploadedFile?.name}…</h4>
              <div className="sync-progress-bar-wrapper" style={{ margin: "1.5rem 0 0.5rem" }}>
                <div className="sync-progress-bar" style={{ width: `${uploadProgress}%` }} />
              </div>
              <p className="progress-text">{uploadProgress}% — Processing file</p>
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
                <button className="secondary-button compact" onClick={handleCancelUpload}>Cancel</button>
                <button className="primary-button compact" onClick={handleSaveToLibrary}>Save to Library</button>
              </div>
            </div>
          )}

          {importStep === "saved" && (
            <div className="upload-success-state" style={{ textAlign: "center", padding: "3rem" }}>
              <CheckCircle size={52} strokeWidth={1.5} style={{ color: "var(--color-success, #059669)", marginBottom: "1rem" }} />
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
              <h2>
                {activeModalSource === "invite_contributor" ? "Invite Contributor" : `Connect ${activeModalSource}`}
              </h2>
              <button className="toast-close" onClick={() => setActiveModalSource(null)} style={{ background: "transparent", border: "none", padding: "6px", cursor: "pointer" }}>
                <X size={18} strokeWidth={2} />
              </button>
            </div>
            
            {activeModalSource === "invite_contributor" ? (
              <div className="connect-modal-body">
                <p>Invite someone to contribute memories to this MemSpace. They'll be able to upload and organize content based on their access level.</p>
                <div className="preview-field" style={{ marginBottom: "16px" }}>
                  <label>Email Address</label>
                  <input 
                    type="email" 
                    placeholder="friend@example.com"
                    className="filter-select" 
                    style={{ width: "100%", color: "var(--text-primary)", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "6px", padding: "0.5rem" }} 
                  />
                </div>
                <div className="preview-field" style={{ marginBottom: "16px" }}>
                  <label>Access Level</label>
                  <select 
                    className="filter-select" 
                    style={{ width: "100%", color: "var(--text-primary)", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", borderRadius: "6px", padding: "0.5rem" }}
                  >
                    <option value="viewer">Viewer - Can view memories only</option>
                    <option value="editor">Editor - Can add and edit memories</option>
                    <option value="admin">Admin - Full access to this MemSpace</option>
                  </select>
                </div>
                <div className="permission-checklist">
                  <div>📧 Invitation will be sent to their email</div>
                  <div>🔑 They can accept or decline the invitation</div>
                  <div>⚙️ You can revoke access at any time</div>
                </div>
              </div>
            ) : (
              <div className="connect-modal-body">
                <p>MemoryWeaver will request read access to ingest exported metadata, timestamps, and media assets.</p>
                <div className="permission-checklist">
                  <div>✓ Read photos &amp; videos metadata</div>
                  <div>✓ Extract timestamp &amp; EXIF geolocation</div>
                  <div>✓ Voluntary access (Revocable anytime)</div>
                </div>
                <div style={{ 
                  marginTop: "16px", 
                  padding: "12px", 
                  background: "var(--color-info-bg)", 
                  border: "var(--border-thin) solid var(--color-info-border)", 
                  borderRadius: "var(--radius-sm)",
                  fontSize: "var(--text-sm)",
                  color: "var(--text-secondary)"
                }}>
                  <strong style={{ color: "var(--color-info)" }}>Note:</strong> This connection requires backend OAuth integration. The actual connection flow will be implemented when the backend OAuth endpoints are available.
                </div>
              </div>
            )}
            
            <div className="modal-actions">
              <button className="secondary-button" onClick={() => setActiveModalSource(null)} disabled={isProcessing}>
                Cancel
              </button>
              <button className="primary-button" onClick={handleConfirmConnect} disabled={isProcessing}>
                {isProcessing ? (
                  <>Processing...</>
                ) : activeModalSource === "invite_contributor" ? (
                  <><Users size={15} strokeWidth={2} /> Send Invitation</>
                ) : (
                  <><PlugZap size={15} strokeWidth={2} /> Authorize &amp; Connect</>
                )}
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
