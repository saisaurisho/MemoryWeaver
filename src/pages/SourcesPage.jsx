import { useState } from "react";
import { Upload, CheckCircle, Info, AlertCircle } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import Toast from "../components/common/Toast";
import { useMemSpace } from "../context/MemSpaceContext";

function SourcesPage() {
  const { activeMemSpace } = useMemSpace();
  const [toast, setToast] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [importStep, setImportStep] = useState("idle");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedFile, setUploadedFile] = useState(null);
  const [extractedMetadata, setExtractedMetadata] = useState(null);
  const [uploadError, setUploadError] = useState(null);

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
    
    // Simulate upload progress (this would be replaced with real upload)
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
    
    // This would be replaced with actual metadata extraction from backend
    setTimeout(() => {
      setExtractedMetadata({
        title: isZip ? "Google Takeout Import" : file.name.split('.')[0],
        date: new Date().toISOString().split('T')[0],
        location: "Unknown",
        description: isZip
          ? "Imported bundle containing photos and metadata."
          : "Photo imported from device storage.",
        mediaCount: isZip ? 0 : 1, // Would be updated by backend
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
      
      // This would be replaced with actual file upload with FormData
      // const formData = new FormData();
      // formData.append("file", uploadedFile);
      // formData.append("metadata", JSON.stringify(extractedMetadata));
      // formData.append("memSpaceId", activeMemSpace?.id || activeMemSpace?._id);
      
      // Simulate upload for now
      await new Promise(resolve => setTimeout(resolve, 2000));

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

  return (
    <AppLayout title="Memory Sources" subtitle="WHERE YOUR MEMORIES COME FROM">

      {/* HERO BANNER */}
      <div style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border-color)",
        borderRadius: "20px",
        padding: "32px",
        marginBottom: "30px",
        boxShadow: "0 12px 35px rgba(0,0,0,0.04)"
      }}>
        <div style={{ marginBottom: "16px" }}>
          <span style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            fontSize: "0.75rem",
            fontWeight: "700",
            letterSpacing: "1px",
            color: "var(--accent-primary)",
            background: "var(--accent-transparent)",
            padding: "4px 10px",
            borderRadius: "20px",
            fontFamily: "Manrope, sans-serif"
          }}>
            <Info size={12} strokeWidth={2} /> DATA INGESTION
          </span>
        </div>
        <h2 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.75rem", color: "var(--text-primary)", fontWeight: "400", marginBottom: "8px" }}>
          Import your memories
        </h2>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem", lineHeight: "1.6", maxWidth: "600px" }}>
          Upload photos directly from your device or import Google Takeout archives to build your MemoryWeaver timeline.
          <strong style={{ color: "var(--text-primary)" }}> {activeMemSpace?.name || "current MemSpace"}</strong>
        </p>
      </div>

      {/* DIRECT UPLOAD */}
      <div style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border-color)",
        borderRadius: "20px",
        padding: "32px",
        marginBottom: "30px",
        boxShadow: "0 12px 35px rgba(0,0,0,0.04)"
      }}>
        <div style={{ marginBottom: "24px" }}>
          <h3 style={{ fontSize: "1.2rem", color: "var(--text-primary)", marginBottom: "8px" }}>Direct Upload</h3>
          <p style={{ fontSize: "0.9rem", color: "var(--text-secondary)" }}>
            Upload individual photos or Google Takeout ZIP archives
          </p>
        </div>

        {importStep === "idle" && (
          <div
            style={{
              border: "2px dashed var(--border-color)",
              borderRadius: "16px",
              padding: "48px 32px",
              textAlign: "center",
              background: isDragging ? "var(--bg-tertiary)" : "transparent",
              transition: "all 0.2s ease",
              cursor: "pointer"
            }}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <div style={{ marginBottom: "16px" }}>
              <Upload size={48} strokeWidth={1.5} style={{ color: "var(--accent-primary)" }} />
            </div>
            <p style={{ fontSize: "1.1rem", color: "var(--text-primary)", marginBottom: "8px" }}>
              Drag & drop files here
            </p>
            <p style={{ fontSize: "0.9rem", color: "var(--text-secondary)", marginBottom: "16px" }}>
              or click to browse
            </p>
            <label style={{
              display: "inline-block",
              padding: "10px 20px",
              background: "var(--accent-primary)",
              color: "white",
              borderRadius: "8px",
              cursor: "pointer",
              fontSize: "0.9rem",
              fontWeight: "600",
              transition: "background 0.2s"
            }}>
              Browse Files
              <input 
                type="file" 
                onChange={handleFileSelect} 
                style={{ display: "none" }} 
                accept=".zip,.jpg,.jpeg,.png,.heic" 
              />
            </label>
            <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "16px" }}>
              Supports JPG, PNG, HEIC, ZIP archives up to 5 GB
            </p>
            {uploadError && (
              <div style={{ 
                marginTop: "16px", 
                padding: "12px", 
                background: "rgba(239,68,68,0.1)", 
                border: "1px solid rgba(239,68,68,0.2)", 
                borderRadius: "8px",
                color: "#ef4444",
                fontSize: "0.85rem",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                justifyContent: "center"
              }}>
                <AlertCircle size={16} />
                {uploadError}
              </div>
            )}
          </div>
        )}

        {importStep === "uploading" && (
          <div style={{ textAlign: "center", padding: "32px" }}>
            <h4 style={{ fontSize: "1.1rem", color: "var(--text-primary)", marginBottom: "16px" }}>
              Uploading {uploadedFile?.name}…
            </h4>
            <div style={{ 
              width: "100%", 
              maxWidth: "400px", 
              height: "8px", 
              background: "var(--bg-tertiary)", 
              borderRadius: "4px", 
              margin: "0 auto 12px",
              overflow: "hidden"
            }}>
              <div style={{ 
                width: `${uploadProgress}%`, 
                height: "100%", 
                background: "var(--accent-primary)", 
                transition: "width 0.3s ease" 
              }} />
            </div>
            <p style={{ fontSize: "0.9rem", color: "var(--text-secondary)" }}>
              {uploadProgress}% — Processing file
            </p>
          </div>
        )}

        {importStep === "previewing" && extractedMetadata && (
          <div style={{ maxWidth: "600px", margin: "0 auto" }}>
            <div style={{ marginBottom: "20px", paddingBottom: "16px", borderBottom: "1px solid var(--border-color)" }}>
              <span style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "0.75rem",
                fontWeight: "700",
                color: "var(--accent-primary)",
                background: "var(--accent-transparent)",
                padding: "4px 10px",
                borderRadius: "10px"
              }}>
                <CheckCircle size={12} strokeWidth={2} /> Metadata Extracted
              </span>
              <h4 style={{ fontSize: "1.1rem", color: "var(--text-primary)", marginTop: "12px" }}>
                Confirm Import Details
              </h4>
            </div>
            
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "16px" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "6px" }}>
                  Memory Title
                </label>
                <input 
                  type="text" 
                  value={extractedMetadata.title} 
                  onChange={(e) => setExtractedMetadata({ ...extractedMetadata, title: e.target.value })} 
                  style={{ 
                    width: "100%", 
                    color: "var(--text-primary)", 
                    background: "var(--bg-tertiary)", 
                    border: "1px solid var(--border-color)", 
                    borderRadius: "8px", 
                    padding: "10px",
                    fontSize: "0.9rem"
                  }} 
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "6px" }}>
                  Detected Date
                </label>
                <input 
                  type="text" 
                  value={extractedMetadata.date} 
                  onChange={(e) => setExtractedMetadata({ ...extractedMetadata, date: e.target.value })} 
                  style={{ 
                    width: "100%", 
                    color: "var(--text-primary)", 
                    background: "var(--bg-tertiary)", 
                    border: "1px solid var(--border-color)", 
                    borderRadius: "8px", 
                    padding: "10px",
                    fontSize: "0.9rem"
                  }} 
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "6px" }}>
                  Detected Location
                </label>
                <input 
                  type="text" 
                  value={extractedMetadata.location} 
                  onChange={(e) => setExtractedMetadata({ ...extractedMetadata, location: e.target.value })} 
                  style={{ 
                    width: "100%", 
                    color: "var(--text-primary)", 
                    background: "var(--bg-tertiary)", 
                    border: "1px solid var(--border-color)", 
                    borderRadius: "8px", 
                    padding: "10px",
                    fontSize: "0.9rem"
                  }} 
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "6px" }}>
                  Media Assets Found
                </label>
                <div style={{ 
                  padding: "10px", 
                  background: "var(--bg-tertiary)", 
                  border: "1px solid var(--border-color)", 
                  borderRadius: "8px",
                  fontSize: "0.9rem"
                }}>
                  <strong>{extractedMetadata.mediaCount} items</strong> ({extractedMetadata.size})
                </div>
              </div>
            </div>
            
            <div style={{ marginBottom: "20px" }}>
              <label style={{ display: "block", fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "6px" }}>
                Story Notes / Description
              </label>
              <textarea 
                value={extractedMetadata.description} 
                onChange={(e) => setExtractedMetadata({ ...extractedMetadata, description: e.target.value })} 
                style={{ 
                  width: "100%", 
                  color: "var(--text-primary)", 
                  background: "var(--bg-tertiary)", 
                  border: "1px solid var(--border-color)", 
                  borderRadius: "8px", 
                  padding: "10px",
                  minHeight: "80px",
                  fontSize: "0.9rem",
                  resize: "vertical"
                }} 
              />
            </div>
            
            <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
              <button 
                className="secondary-button compact" 
                onClick={handleCancelUpload}
                style={{ padding: "10px 20px" }}
              >
                Cancel
              </button>
              <button 
                className="primary-button compact" 
                onClick={handleSaveToLibrary}
                style={{ padding: "10px 20px" }}
              >
                Save to Library
              </button>
            </div>
          </div>
        )}

        {importStep === "saved" && (
          <div style={{ textAlign: "center", padding: "48px 32px" }}>
            <CheckCircle size={64} strokeWidth={1.5} style={{ color: "#059669", marginBottom: "16px" }} />
            <h4 style={{ fontSize: "1.3rem", color: "var(--text-primary)", marginBottom: "8px" }}>
              Memory Indexed Successfully!
            </h4>
            <p style={{ fontSize: "0.95rem", color: "var(--text-secondary)" }}>
              Added to your {activeMemSpace?.name || "MemSpace"} timeline and catalog.
            </p>
          </div>
        )}
      </div>

      {/* INFO NOTICE */}
      <div style={{
        background: "rgba(59, 130, 246, 0.1)",
        border: "1px solid rgba(59, 130, 246, 0.2)",
        borderRadius: "12px",
        padding: "16px",
        display: "flex",
        gap: "12px",
        alignItems: "flex-start"
      }}>
        <Info size={20} strokeWidth={2} style={{ color: "#3b82f6", flexShrink: 0, marginTop: "2px" }} />
        <div>
          <h4 style={{ fontSize: "0.95rem", color: "var(--text-primary)", marginBottom: "4px", fontWeight: "600" }}>
            Additional integrations coming soon
          </h4>
          <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", lineHeight: "1.5", margin: 0 }}>
            Cloud service integrations (Google Photos, Google Drive, etc.) will be available in future updates. 
            For now, use direct upload to add your memories to MemoryWeaver.
          </p>
        </div>
      </div>

      <Toast message={toast?.message} type={toast?.type} onClose={() => setToast(null)} />
    </AppLayout>
  );
}

export default SourcesPage;
