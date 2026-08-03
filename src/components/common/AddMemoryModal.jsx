import { useState } from "react";
import { X, UploadCloud, Loader2, Check, AlertCircle } from "lucide-react";
import { notificationsAPI } from "../../services/api";

// TODO: point this at your actual API base URL (env var, or reuse whatever
// base URL your services/api.js axios instance already uses)
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

// Dynamically load Google Identity Services and Google API scripts
const loadGoogleScripts = () => {
  return new Promise((resolve) => {
    let gisReady = false;
    let gapiReady = false;

    const checkComplete = () => {
      if (gisReady && gapiReady) resolve(true);
    };

    if (window.google?.accounts?.oauth2) {
      gisReady = true;
    } else {
      const script1 = document.createElement("script");
      script1.src = "https://accounts.google.com/gsi/client";
      script1.async = true;
      script1.defer = true;
      script1.onload = () => { gisReady = true; checkComplete(); };
      script1.onerror = () => { gisReady = false; checkComplete(); };
      document.head.appendChild(script1);
    }

    if (window.gapi) {
      gapiReady = true;
    } else {
      const script2 = document.createElement("script");
      script2.src = "https://apis.google.com/js/api.js";
      script2.async = true;
      script2.defer = true;
      script2.onload = () => {
        window.gapi.load("picker", () => {
          gapiReady = true;
          checkComplete();
        });
      };
      script2.onerror = () => { gapiReady = false; checkComplete(); };
      document.head.appendChild(script2);
    }

    if (gisReady && gapiReady) resolve(true);
  });
};

function AddMemoryModal({ isOpen, onClose, onAdd }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [album, setAlbum] = useState("");

  // Drag and drop / Google Photos integration states
  // Every entry here now carries a real `file` (File/Blob) once ready to upload,
  // regardless of whether it came from the device or Google Photos.
  const [mediaFiles, setMediaFiles] = useState([]);
  const [keepPrivate, setKeepPrivate] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Google Photos Picker API state
  const [pickerStatus, setPickerStatus] = useState("idle"); // idle | waiting | downloading | done | error
  const [pickerStatusMsg, setPickerStatusMsg] = useState("");

  if (!isOpen) return null;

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
    const files = Array.from(e.dataTransfer.files);
    addFiles(files);
  };

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files);
    addFiles(files);
  };

  const addFiles = (files) => {
    const newFiles = files.map(file => ({
      id: `file-${Date.now()}-${Math.random()}`,
      file,
      url: URL.createObjectURL(file),
      name: file.name,
      source: "Device",
    }));
    setMediaFiles(prev => [...prev, ...newFiles]);
  };

  const removeFile = (id) => {
    setMediaFiles(prev => {
      const fileToRem = prev.find(f => f.id === id);
      if (fileToRem?.url?.startsWith("blob:")) {
        URL.revokeObjectURL(fileToRem.url);
      }
      return prev.filter(f => f.id !== id);
    });
  };

  // ── Google Photos Picker API flow ──────────────────────────────────────────
  const handleGooglePhotosImportClick = async () => {
    setIsImporting(true);
    setPickerStatus("idle");
    setPickerStatusMsg("");

    await loadGoogleScripts();
    const clientId = import.meta?.env?.VITE_GOOGLE_CLIENT_ID;
    if (!clientId || !window.google?.accounts?.oauth2) {
      setIsImporting(false);
      setPickerStatus("error");
      setPickerStatusMsg("Google Client ID is not configured. Please set VITE_GOOGLE_CLIENT_ID in your .env file.");
      return;
    }

    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      // Picker API scope — works with Google Photos Picker API
      scope: "https://www.googleapis.com/auth/photospicker.mediaitems.readonly",
      callback: async (response) => {
        setIsImporting(false);
        if (response.error) {
          setPickerStatus("error");
          setPickerStatusMsg(
            response.error === "access_denied"
              ? `Access denied. Make sure your email is added as a Test User in Google Cloud Console → OAuth Consent Screen.`
              : `OAuth error: ${response.error_description || response.error}`
          );
          return;
        }

        const token = response.access_token;
        await launchPickerSession(token);
      },
    });

    tokenClient.requestAccessToken({ prompt: "" });
  };

  const launchPickerSession = async (token) => {
    try {
      setPickerStatus("waiting");
      setPickerStatusMsg("Opening Google Photos picker…");

      // 1. Create a Picker session
      const sessionRes = await fetch("https://photospicker.googleapis.com/v1/sessions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });

      if (!sessionRes.ok) {
        const errText = await sessionRes.text();
        console.error("Picker session error:", sessionRes.status, errText);
        setPickerStatus("error");
        setPickerStatusMsg(
          `Failed to start Google Photos Picker session (${sessionRes.status}). ` +
          `Make sure 'Google Photos Picker API' is enabled in Google Cloud Console.`
        );
        return;
      }

      const session = await sessionRes.json();
      const { id: sessionId, pickerUri } = session;

      // 2. Open the Google-hosted picker UI in a popup
      const popup = window.open(pickerUri, "GooglePhotosPicker", "width=900,height=700,left=200,top=100");
      if (!popup) {
        setPickerStatus("error");
        setPickerStatusMsg("Popup was blocked. Please allow popups for this site and try again.");
        return;
      }

      setPickerStatusMsg("Waiting for you to select photos in the Google Photos window… (it may take a moment to load)");

      // 3. Poll the session every 2 seconds until mediaItemsSet = true
      const pollInterval = setInterval(async () => {
        try {
          const pollRes = await fetch(`https://photospicker.googleapis.com/v1/sessions/${sessionId}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!pollRes.ok) { clearInterval(pollInterval); return; }

          const pollData = await pollRes.json();

          if (pollData.mediaItemsSet) {
            clearInterval(pollInterval);
            try { popup.close(); } catch (_) {}

            setPickerStatus("downloading");
            setPickerStatusMsg("Fetching your selected photos…");

            // 4. Fetch the picked media items' metadata
            const itemsRes = await fetch(
              `https://photospicker.googleapis.com/v1/mediaItems?sessionId=${sessionId}&pageSize=100`,
              { headers: { Authorization: `Bearer ${token}` } }
            );

            if (!itemsRes.ok) {
              setPickerStatus("error");
              setPickerStatusMsg("Failed to fetch selected photos from Google Photos.");
              return;
            }

            const itemsData = await itemsRes.json();
            const pickedItems = itemsData.mediaItems || [];

            if (pickedItems.length === 0) {
              setPickerStatus("idle");
              setPickerStatusMsg("");
              void notificationsAPI.send("No photos were selected.", "info");
              return;
            }

            // 5. Download the ACTUAL bytes for each picked item now, while the
            // access token is still valid. This turns each Google Photos pick
            // into a real File object, same as a device upload, so it can be
            // sent straight to our own backend later instead of relying on a
            // short-lived Google-hosted URL.
            const downloadedFiles = [];
            for (const item of pickedItems) {
              const baseUrl = item.mediaFile?.baseUrl;
              if (!baseUrl) continue;

              try {
                // "=d" requests the original full-resolution bytes
                const bytesRes = await fetch(`${baseUrl}=d`, {
                  headers: { Authorization: `Bearer ${token}` },
                });
                if (!bytesRes.ok) {
                  console.warn("Failed to download media item:", item.id, bytesRes.status);
                  continue;
                }
                const blob = await bytesRes.blob();
                const filename = item.mediaFile?.filename || `google-photo-${item.id}`;
                const file = new File([blob], filename, { type: blob.type });

                downloadedFiles.push({
                  id: `gpicker-${item.id}`,
                  file,
                  url: URL.createObjectURL(blob),
                  name: filename,
                  source: "Google Photos",
                });
              } catch (downloadErr) {
                console.warn("Error downloading media item:", item.id, downloadErr);
              }
            }

            if (downloadedFiles.length === 0) {
              setPickerStatus("error");
              setPickerStatusMsg("Photos were selected, but none could be downloaded. Please try again.");
              return;
            }

            setMediaFiles((prev) => [...prev, ...downloadedFiles]);
            setPickerStatus("done");
            setPickerStatusMsg("");
            void notificationsAPI.send(
              `Successfully imported ${downloadedFiles.length} photo${downloadedFiles.length !== 1 ? "s" : ""} from Google Photos!`,
              "success"
            );
          }
        } catch (pollErr) {
          console.warn("Polling error:", pollErr);
        }
      }, 2000);

      // Stop polling after 5 minutes
      setTimeout(() => {
        clearInterval(pollInterval);
        if (pickerStatus === "waiting") {
          setPickerStatus("idle");
          setPickerStatusMsg("");
        }
      }, 5 * 60 * 1000);

    } catch (err) {
      console.error("Picker session launch error:", err);
      setPickerStatus("error");
      setPickerStatusMsg("Something went wrong launching Google Photos: " + err.message);
    }
  };
  // ───────────────────────────────────────────────────────────────────────────

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!album.trim()) return;
    setIsSubmitting(true);
    setSubmitError("");

    try {
      // Build the sources summary the same way the old mock did
      const googleCount = mediaFiles.filter(f => f.source === "Google Photos").length;
      const deviceCount = mediaFiles.filter(f => f.source === "Device").length;
      const sources = [];
      if (googleCount > 0) {
        sources.push({ name: keepPrivate ? "Private Google Photos" : "Google Photos", count: googleCount });
      }
      if (deviceCount > 0) {
        sources.push({ name: "Device Upload", count: deviceCount });
      }

      const formData = new FormData();
      formData.append("album", album);
      formData.append("keepPrivate", String(keepPrivate));
      formData.append("memSpaceId", "personal");
      formData.append("tags", JSON.stringify(["Google Photos"].filter(() => googleCount > 0)));

      // Backend distinguishes source by field name: "media" = device uploads,
      // "googleMedia" = files pulled in from Google Photos.
      mediaFiles.forEach((mf) => {
        if (!mf.file) return;
        if (mf.source === "Google Photos") {
          formData.append("googleMedia", mf.file, mf.name);
        } else {
          formData.append("media", mf.file, mf.name);
        }
      });

      // TODO: swap localStorage key/lookup for however your app actually
      // stores the JWT returned from /api/auth/login /register /google
      const token = localStorage.getItem("token");

      const res = await fetch(`${API_BASE_URL}/api/memories/upload`, {
        method: "POST",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: formData,
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.message || `Upload failed (${res.status})`);
      }

      const savedMemory = await res.json();

      onAdd({
        id: savedMemory._id,
        title: savedMemory.title,
        location: savedMemory.location,
        dateFormatted: savedMemory.dateFormatted,
        description: savedMemory.description,
        coverImage: savedMemory.coverImage,
        mediaCount: savedMemory.mediaCount,
        peopleCount: savedMemory.peopleIds?.length || 0,
        sources: savedMemory.sources,
        memSpaceId: savedMemory.memSpaceId,
        tags: savedMemory.tags,
        peopleIds: savedMemory.peopleIds,
        favorite: savedMemory.isFavorite,
        archived: savedMemory.isArchived,
      });

      setIsSubmitting(false);
      onClose();
      // Reset form fields
      setAlbum("");
      setMediaFiles([]);
      setKeepPrivate(false);
      void notificationsAPI.send(`Memory "${album}" created successfully!`, "success");
    } catch (err) {
      console.error("Failed to create memory:", err);
      setIsSubmitting(false);
      setSubmitError(err.message || "Something went wrong while uploading. Please try again.");
    }
  };

  return (
    <div className="search-modal-backdrop" onClick={onClose} style={{ background: "rgba(250, 245, 239, 0.82)", backdropFilter: "blur(4px)", zIndex: 1000 }}>
      <div className="add-memory-modal" onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: "520px", borderRadius: "20px",  maxHeight: "90vh",  background: "var(--bg-card)", border: "1px solid var(--border-color)", boxShadow: "var(--shadow-soft)", backdropFilter: "blur(10px)", overflowY: "auto",           // 👈 change from "hidden" to "auto"
  overflowX: "hidden"}}>

        {/* Main Modal Header */}
        <div className="modal-header" style={{ padding: "20px", borderBottom: "1px solid var(--border-color)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ margin: 0, fontSize: "20px", fontWeight: "700", color: "var(--text-primary)" }}>Create New Memory</h2>
          <button className="toast-close" onClick={onClose} style={{ background: "transparent", border: "none", color: "var(--text-secondary)", cursor: "pointer", padding: "6px" }}>
            <X size={18} strokeWidth={2} />
          </button>
        </div>

        {/* Main Form */}
        <form onSubmit={handleSubmit} className="add-memory-form" style={{ padding: "20px" }}>
          <div className="form-group" style={{ marginBottom: "15px" }}>
            <label style={{ display: "block", marginBottom: "6px", fontWeight: "600", fontSize: "14px", color: "var(--text-primary)" }}>Album Name</label>
            <input
              type="text"
              placeholder="e.g. Summer Vacations, Family Reunion"
              value={album}
              onChange={(e) => setAlbum(e.target.value)}
              required
              style={{ width: "100%", padding: "10px", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "6px" }}
              />
            </div>

            {/* DRAG & DROP MEDIA UPLOADER & GOOGLE PHOTOS INTEGRATION */}
            <div className="form-group" style={{ marginBottom: "20px" }}>
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "600", fontSize: "14px", color: "var(--text-primary)" }}>
                Photos &amp; Videos
              </label>

              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                style={{
                  width: "100%",
                  padding: "24px 16px",
                  background: isDragging ? "var(--bg-secondary)" : "var(--bg-tertiary)",
                  border: isDragging ? "2px dashed var(--accent-primary)" : "2px dashed var(--border-color)",
                  borderRadius: "12px",
                  textAlign: "center",
                  cursor: "pointer",
                  transition: "all 0.2s ease-in-out",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  position: "relative",
                  boxShadow: isDragging ? "0 0 12px rgba(124, 58, 237, 0.15)" : "none"
                }}
                onClick={() => document.getElementById("media-file-input").click()}
              >
                <input
                  id="media-file-input"
                  type="file"
                  multiple
                  accept="image/*,video/*"
                  onChange={handleFileSelect}
                  style={{ display: "none" }}
                />
                <UploadCloud size={28} style={{ color: "var(--accent-primary)" }} />
                <p style={{ margin: 0, fontSize: "13px", color: "var(--text-primary)", fontWeight: "500" }}>
                  Drag &amp; drop photos/videos here or <span style={{ color: "var(--accent-primary)", textDecoration: "underline" }}>browse files</span>
                </p>
                <p style={{ margin: 0, fontSize: "11px", color: "var(--text-muted)" }}>
                  Supports PNG, JPG, JPEG, MP4
                </p>
              </div>

              {/* OR divider */}
              <div style={{ display: "flex", alignItems: "center", gap: "12px", margin: "16px 0 12px" }}>
                <div style={{ flex: 1, height: "1px", background: "var(--border-color)" }} />
                <span style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-muted)", letterSpacing: "0.05em" }}>OR</span>
                <div style={{ flex: 1, height: "1px", background: "var(--border-color)" }} />
              </div>

              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
                <button
                  type="button"
                  onClick={handleGooglePhotosImportClick}
                  disabled={isImporting}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "12px",
                    padding: "12px 24px 12px 16px",
                    width: "100%",
                    background: "#FFFFFF",
                    color: "#3c4043",
                    border: "1px solid #dadce0",
                    borderRadius: "8px",
                    cursor: isImporting ? "wait" : "pointer",
                    fontFamily: "'Google Sans', Roboto, Arial, sans-serif",
                    fontWeight: "500",
                    fontSize: "15px",
                    letterSpacing: "0.25px",
                    boxShadow: "0 1px 3px rgba(60,64,67,0.15)",
                    transition: "all 0.2s ease",
                    opacity: isImporting ? 0.8 : 1
                  }}
                >
                  {isImporting ? (
                    <>
                      <Loader2 size={20} style={{ animation: "spin 1s linear infinite", color: "#4285F4" }} />
                      Opening Google Account Sign-In...
                    </>
                  ) : (
                    <>
                      <svg width="22" height="22" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
                        <path fill="#4285F4" d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84c-.51 2.75-2.06 5.08-4.39 6.64v5.52h7.11c4.16-3.83 6.56-9.47 6.56-16.17z"/>
                        <path fill="#34A853" d="M24 46c5.94 0 10.92-1.97 14.56-5.33l-7.11-5.52c-1.97 1.32-4.49 2.1-7.45 2.1-5.73 0-10.58-3.87-12.31-9.07H4.34v5.7C7.96 41.07 15.4 46 24 46z"/>
                        <path fill="#FBBC05" d="M11.69 28.18C11.25 26.86 11 25.45 11 24s.25-2.86.69-4.18v-5.7H4.34C2.85 17.09 2 20.45 2 24c0 3.55.85 6.91 2.34 9.88l7.35-5.7z"/>
                        <path fill="#EA4335" d="M24 10.75c3.23 0 6.13 1.11 8.41 3.29l6.31-6.31C34.91 4.18 29.93 2 24 2 15.4 2 7.96 6.93 4.34 14.12l7.35 5.7c1.73-5.2 6.58-9.07 12.31-9.07z"/>
                        <path fill="none" d="M2 2h44v44H2z"/>
                      </svg>
                      Import from Google Photos
                    </>
                  )}
                </button>

                {/* Picker status feedback */}
                {(pickerStatus === "waiting" || pickerStatus === "downloading") && (
                  <div style={{ background: "rgba(66,133,244,0.08)", border: "1px solid rgba(66,133,244,0.3)", borderRadius: "10px", padding: "12px 14px", display: "flex", alignItems: "center", gap: "10px", width: "100%" }}>
                    <Loader2 size={18} style={{ animation: "spin 1s linear infinite", color: "#4285F4", flexShrink: 0 }} />
                    <div style={{ fontSize: "12px", color: "var(--text-primary)" }}>
                      {pickerStatus === "waiting" ? (
                        <>
                          <strong>Google Photos is open in a new window.</strong><br />
                          <span style={{ color: "var(--text-muted)" }}>Select your photos there, then click <em>Done</em> — they'll appear here automatically.</span>
                        </>
                      ) : (
                        <strong>Downloading selected photos…</strong>
                      )}
                    </div>
                  </div>
                )}
                {pickerStatus === "error" && (
                  <div style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)", borderRadius: "10px", padding: "12px 14px", display: "flex", alignItems: "flex-start", gap: "10px", width: "100%" }}>
                    <AlertCircle size={16} style={{ color: "#ef4444", flexShrink: 0, marginTop: "1px" }} />
                    <div style={{ fontSize: "12px", color: "#ef4444" }}>{pickerStatusMsg}</div>
                  </div>
                )}
                {pickerStatus === "done" && (
                  <div style={{ background: "rgba(52,168,83,0.08)", border: "1px solid rgba(52,168,83,0.3)", borderRadius: "10px", padding: "10px 14px", display: "flex", alignItems: "center", gap: "10px", width: "100%" }}>
                    <Check size={16} style={{ color: "#34A853", flexShrink: 0 }} />
                    <span style={{ fontSize: "12px", color: "#34A853", fontWeight: "600" }}>Photos imported from Google Photos! ✓</span>
                  </div>
                )}

                <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "12px", color: "var(--text-secondary)", fontWeight: "600", userSelect: "none" }}>
                  <input
                    type="checkbox"
                    checked={keepPrivate}
                    onChange={(e) => {
                      setKeepPrivate(e.target.checked);
                      void notificationsAPI.send(
                        e.target.checked ? "Private mode enabled for Google Photos import" : "Private mode disabled",
                        "info"
                      );
                    }}
                    style={{
                      width: "16px",
                      height: "16px",
                      accentColor: "var(--accent-primary)",
                      cursor: "pointer"
                    }}
                  />
                  Keep private in your Google Photos
                </label>
              </div>

              {/* Thumbnails grid */}
              {mediaFiles.length > 0 && (
                <div style={{ marginTop: "16px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                    <span style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)" }}>
                      Selected Photos ({mediaFiles.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setMediaFiles([])}
                      style={{ background: "none", border: "none", color: "var(--text-muted)", fontSize: "11px", cursor: "pointer" }}
                    >
                      Clear All
                    </button>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", width: "100%" }}>
                    {mediaFiles.map(file => (
                      <div key={file.id} style={{ position: "relative", width: "70px", height: "70px", borderRadius: "8px", overflow: "hidden", border: "1px solid var(--border-color)" }}>
                        <img
                          src={file.url}
                          alt={file.name}
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                        {file.source === "Google Photos" && (
                          <div style={{ position: "absolute", bottom: "2px", left: "2px", background: "rgba(0,0,0,0.6)", borderRadius: "4px", padding: "1px 4px", fontSize: "9px", color: "#fff", display: "flex", alignItems: "center", gap: "2px" }}>
                            GPhotos
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); removeFile(file.id); }}
                          style={{
                            position: "absolute",
                            top: "2px",
                            right: "2px",
                            background: "rgba(0, 0, 0, 0.6)",
                            border: "none",
                            borderRadius: "50%",
                            width: "18px",
                            height: "18px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "white",
                            cursor: "pointer",
                            padding: "0"
                          }}
                        >
                          <X size={12} strokeWidth={2.5} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {submitError && (
              <div style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)", borderRadius: "10px", padding: "10px 14px", display: "flex", alignItems: "flex-start", gap: "10px", marginBottom: "15px" }}>
                <AlertCircle size={16} style={{ color: "#ef4444", flexShrink: 0, marginTop: "1px" }} />
                <span style={{ fontSize: "12px", color: "#ef4444" }}>{submitError}</span>
              </div>
            )}

            <div style={{ borderTop: "1px solid var(--border-color)", paddingTop: "15px" }}>
              <button
                type="submit"
                className="primary-button"
                disabled={isSubmitting}
                style={{ width: "100%", padding: "13px", fontSize: "15px", fontWeight: "700", borderRadius: "8px", cursor: isSubmitting ? "not-allowed" : "pointer" }}
              >
                {isSubmitting ? "Uploading..." : "Upload Memory"}
              </button>
            </div>
        </form>
      </div>
    </div>
  );
}

export default AddMemoryModal;
