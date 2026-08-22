import { useState, useEffect, useCallback, useRef } from "react";
import {
  X, UploadCloud, Loader2, AlertCircle, ChevronLeft, ChevronRight,
  Calendar, MapPin, Users, BookOpen, CheckCircle2, Trash2, Plus
} from "lucide-react";
import { notificationsAPI, eventsAPI, getToken } from "../../services/api";
import { useMemSpace } from "../../context/MemSpaceContext";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
const DRAFT_KEY = "mw_draft_memory";

const STEPS = [
  { id: 1, label: "Media" },
  { id: 2, label: "Details" },
  { id: 3, label: "People" },
  { id: 4, label: "Space" },
  { id: 5, label: "Review" },
];

// ── Google Identity / Picker scripts ─────────────────────────────────────────
const loadGoogleScripts = () =>
  new Promise((resolve) => {
    let gisReady = !!window.google?.accounts?.oauth2;
    let gapiReady = !!window.gapi;
    const checkComplete = () => { if (gisReady && gapiReady) resolve(true); };
    if (!gisReady) {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = s.defer = true;
      s.onload = () => { gisReady = true; checkComplete(); };
      s.onerror = () => { gisReady = false; checkComplete(); };
      document.head.appendChild(s);
    }
    if (!gapiReady) {
      const s2 = document.createElement("script");
      s2.src = "https://apis.google.com/js/api.js";
      s2.async = s2.defer = true;
      s2.onload = () => { window.gapi.load("picker", () => { gapiReady = true; checkComplete(); }); };
      s2.onerror = () => { gapiReady = false; checkComplete(); };
      document.head.appendChild(s2);
    }
    if (gisReady && gapiReady) resolve(true);
  });

function AddMemoryModal({ isOpen, onClose, onAdd }) {
  const { activeMemSpaceId, memSpaces } = useMemSpace();

  const [step, setStep] = useState(1);
  const [showDraftPrompt, setShowDraftPrompt] = useState(false);
  const [showDiscardPrompt, setShowDiscardPrompt] = useState(false);

  const [mediaFiles, setMediaFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [pickerStatus, setPickerStatus] = useState("idle");
  const [pickerError, setPickerError] = useState("");
  const [mediaError, setMediaError] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [location, setLocation] = useState("");
  const [titleError, setTitleError] = useState("");

  const [eventName, setEventName] = useState("");
  const [isNewEvent, setIsNewEvent] = useState(false);
  const [availableEvents, setAvailableEvents] = useState([]);
  const [eventSuggestions, setEventSuggestions] = useState([]);

  const [selectedMemSpaceId, setSelectedMemSpaceId] = useState(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const fileInputRef = useRef(null);

  const hasAnyData = useCallback(() =>
    mediaFiles.length > 0 || title.trim() || description.trim() || date || location || eventName,
    [mediaFiles, title, description, date, location, eventName]
  );

  const saveDraft = useCallback(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        title, description, date, time, location, eventName, isNewEvent,
        memSpaceId: selectedMemSpaceId,
        mediaNames: mediaFiles.map(f => ({ name: f.name, source: f.source })),
      }));
    } catch { /* ignore */ }
  }, [title, description, date, time, location, eventName, isNewEvent, selectedMemSpaceId, mediaFiles]);

  const clearDraft = () => localStorage.removeItem(DRAFT_KEY);

  const hasSavedDraft = () => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      return !!(d.title?.trim() || d.description?.trim() || d.date || d.location || d.eventName || (d.mediaNames && d.mediaNames.length > 0));
    } catch { return false; }
  };

  const restoreDraft = () => {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}");
      if (d.title)       setTitle(d.title);
      if (d.description) setDescription(d.description);
      if (d.date)        setDate(d.date);
      if (d.time)        setTime(d.time);
      if (d.location)    setLocation(d.location);
      if (d.eventName)   setEventName(d.eventName);
      if (d.isNewEvent)  setIsNewEvent(d.isNewEvent);
      if (d.memSpaceId)  setSelectedMemSpaceId(d.memSpaceId);
    } catch { /* ignore */ }
  };

  const resetAllFields = useCallback(() => {
    setStep(1); setMediaFiles([]); setIsDragging(false); setIsImporting(false);
    setPickerStatus("idle"); setPickerError(""); setMediaError("");
    setTitle(""); setDescription(""); setDate(""); setTime(""); setLocation(""); setTitleError("");
    setEventName(""); setIsNewEvent(false); setSelectedMemSpaceId(null);
    setIsSubmitting(false); setSubmitError(""); setSubmitSuccess(false);
    setAvailableEvents([]); setEventSuggestions([]);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (hasSavedDraft()) { setShowDraftPrompt(true); } else { resetAllFields(); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (step !== 3) return;
    eventsAPI.list().then(ev => setAvailableEvents(ev || [])).catch(() => setAvailableEvents([]));
  }, [step]);

  useEffect(() => {
    if (!isOpen || showDraftPrompt) return;
    saveDraft();
  }, [isOpen, showDraftPrompt, saveDraft]);


  if (!isOpen) return null;

  const handleResumeDraft = () => { restoreDraft(); setShowDraftPrompt(false); setStep(1); };
  const handleStartNew    = () => { clearDraft(); resetAllFields(); setShowDraftPrompt(false); };

  const handleRequestClose = () => {
    if (showDraftPrompt || showDiscardPrompt) {
      setShowDraftPrompt(false); setShowDiscardPrompt(false); onClose(); return;
    }
    if (hasAnyData()) { setShowDiscardPrompt(true); }
    else { clearDraft(); resetAllFields(); onClose(); }
  };

  const handleConfirmDiscard = () => {
    clearDraft(); resetAllFields(); setShowDiscardPrompt(false); onClose();
  };

  const addFiles = (files) => {
    setMediaError("");
    setMediaFiles(prev => [
      ...prev,
      ...files.map(file => ({
        id: `file-${Date.now()}-${Math.random()}`,
        file, url: URL.createObjectURL(file), name: file.name, source: "Device",
      })),
    ]);
  };

  const removeFile = (id) => {
    setMediaFiles(prev => {
      const f = prev.find(x => x.id === id);
      if (f?.url?.startsWith("blob:")) URL.revokeObjectURL(f.url);
      return prev.filter(x => x.id !== id);
    });
  };

  const handleDragOver   = (e) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave  = ()  => setIsDragging(false);
  const handleDrop       = (e) => { e.preventDefault(); setIsDragging(false); addFiles(Array.from(e.dataTransfer.files)); };
  const handleFileSelect = (e) => addFiles(Array.from(e.target.files));

  const handleGooglePhotosClick = async () => {
    setIsImporting(true); setPickerStatus("idle"); setPickerError("");
    await loadGoogleScripts();
    const clientId = import.meta?.env?.VITE_GOOGLE_CLIENT_ID;
    if (!clientId || !window.google?.accounts?.oauth2) {
      setIsImporting(false); setPickerStatus("error");
      setPickerError("Google Client ID not configured. Set VITE_GOOGLE_CLIENT_ID.");
      return;
    }
    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: "https://www.googleapis.com/auth/photospicker.mediaitems.readonly",
      callback: async (response) => {
        setIsImporting(false);
        if (response.error) {
          setPickerStatus("error");
          setPickerError(response.error === "access_denied"
            ? "Access denied. Add your email as a Test User in Google Cloud Console."
            : `OAuth error: ${response.error_description || response.error}`);
          return;
        }
        await launchPickerSession(response.access_token);
      },
    });
    tokenClient.requestAccessToken({ prompt: "" });
  };

  const launchPickerSession = async (token) => {
    try {
      setPickerStatus("waiting");
      const sessionRes = await fetch("https://photospicker.googleapis.com/v1/sessions", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!sessionRes.ok) {
        setPickerStatus("error");
        setPickerError(`Failed to start Google Photos session (${sessionRes.status}).`);
        return;
      }
      const { id: sessionId, pickerUri } = await sessionRes.json();
      const popup = window.open(pickerUri, "GooglePhotosPicker", "width=900,height=700,left=200,top=100");
      if (!popup) { setPickerStatus("error"); setPickerError("Popup blocked. Please allow popups."); return; }

      const pollInterval = setInterval(async () => {
        try {
          const pollRes = await fetch(`https://photospicker.googleapis.com/v1/sessions/${sessionId}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!pollRes.ok) { clearInterval(pollInterval); return; }
          const pollData = await pollRes.json();
          if (!pollData.mediaItemsSet) return;
          clearInterval(pollInterval);
          try { popup.close(); } catch { /* ignore */ }
          setPickerStatus("downloading");
          const itemsRes = await fetch(
            `https://photospicker.googleapis.com/v1/mediaItems?sessionId=${sessionId}&pageSize=100`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          if (!itemsRes.ok) { setPickerStatus("error"); setPickerError("Failed to fetch selected photos."); return; }
          const { mediaItems = [] } = await itemsRes.json();
          if (mediaItems.length === 0) { setPickerStatus("idle"); return; }
          const downloaded = [];
          for (const item of mediaItems) {
            const baseUrl = item.mediaFile?.baseUrl;
            if (!baseUrl) continue;
            try {
              const bRes = await fetch(`${baseUrl}=d`, { headers: { Authorization: `Bearer ${token}` } });
              if (!bRes.ok) continue;
              const blob = await bRes.blob();
              const filename = item.mediaFile?.filename || `google-photo-${item.id}`;
              downloaded.push({
                id: `gpicker-${item.id}`,
                file: new File([blob], filename, { type: blob.type }),
                url: URL.createObjectURL(blob),
                name: filename, source: "Google Photos",
              });
            } catch { /* skip */ }
          }
          if (downloaded.length === 0) {
            setPickerStatus("error"); setPickerError("Photos selected but none could be downloaded."); return;
          }
          setMediaFiles(prev => [...prev, ...downloaded]);
          setPickerStatus("idle"); setMediaError("");
        } catch { /* polling error */ }
      }, 2000);
      setTimeout(() => {
        clearInterval(pollInterval);
        setPickerStatus(s => (s === "waiting" || s === "downloading") ? "idle" : s);
      }, 5 * 60 * 1000);
    } catch (err) {
      setPickerStatus("error"); setPickerError("Something went wrong: " + err.message);
    }
  };

  const validateStep = (s) => {
    if (s === 1 && mediaFiles.length === 0) { setMediaError("Please add at least one photo or video."); return false; }
    if (s === 2 && !title.trim()) { setTitleError("Title is required."); return false; }
    return true;
  };
  const goNext = () => { if (validateStep(step)) setStep(s => Math.min(s + 1, 5)); };
  const goBack = () => setStep(s => Math.max(s - 1, 1));

  const handleEventInput = (val) => {
    setEventName(val); setIsNewEvent(false);
    if (!val.trim()) { setEventSuggestions([]); return; }
    const q = val.toLowerCase();
    setEventSuggestions(availableEvents.filter(e => (e.name || e.title || "").toLowerCase().includes(q)).slice(0, 5));
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true); setSubmitError(""); setSubmitSuccess(false);
    try {
      const memSpaceId = selectedMemSpaceId || activeMemSpaceId;
      
      if (!memSpaceId) {
        throw new Error("Please select a memory space before creating a memory.");
      }
      
      const googleCount = mediaFiles.filter(f => f.source === "Google Photos").length;
      const formData = new FormData();
      formData.append("album", title.trim()); formData.append("title", title.trim());
      formData.append("description", description.trim());
      formData.append("date", date); formData.append("time", time);
      formData.append("location", location.trim());
      formData.append("eventName", eventName.trim());
      formData.append("isNewEvent", String(isNewEvent));
      formData.append("memSpaceId", memSpaceId);
      formData.append("tags", JSON.stringify(["Google Photos"].filter(() => googleCount > 0)));
      mediaFiles.forEach(mf => {
        if (!mf.file) return;
        formData.append(mf.source === "Google Photos" ? "googleMedia" : "media", mf.file, mf.name);
      });
      const token = getToken();
      const res = await fetch(`${API_BASE_URL}/api/memories/upload`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.message || `Upload failed (${res.status})`);
      }
      const saved = await res.json();
      setSubmitSuccess(true);
      onAdd({
        id: saved._id, title: saved.title, location: saved.location,
        dateFormatted: saved.dateFormatted, description: saved.description,
        coverImage: saved.coverImage, mediaCount: saved.mediaCount,
        peopleCount: saved.peopleIds?.length || 0, sources: saved.sources,
        memSpaceId: saved.memSpaceId, tags: saved.tags, peopleIds: saved.peopleIds,
        favorite: saved.isFavorite, archived: saved.isArchived,
      });
      clearDraft();
      void notificationsAPI.send(`Memory "${title}" created successfully!`, "success");
      setTimeout(() => { resetAllFields(); onClose(); }, 800);
    } catch (err) {
      setIsSubmitting(false); setSubmitSuccess(false);
      setSubmitError(err.message || "Something went wrong. Please try again.");
    }
  };

  const inputStyle = {
    width: "100%", padding: "10px 12px",
    background: "var(--bg-tertiary)", color: "var(--text-primary)",
    border: "1px solid var(--border-color)", borderRadius: "8px",
    fontSize: "14px", outline: "none", boxSizing: "border-box",
  };
  const labelStyle = {
    display: "block", marginBottom: "6px",
    fontWeight: "600", fontSize: "13px", color: "var(--text-secondary)",
  };
  const errStyle = { marginTop: "4px", fontSize: "12px", color: "#ef4444", display: "flex", alignItems: "center", gap: "4px" };

  // Draft prompt
  if (showDraftPrompt) {
    return (
      <div className="search-modal-backdrop" onClick={handleRequestClose}
        style={{ background: "rgba(0,0,0,0.55)", backdropFilter: "blur(4px)", zIndex: 1000 }}>
        <div onClick={e => e.stopPropagation()} style={{
          background: "var(--bg-card)", border: "1px solid var(--border-color)",
          borderRadius: "20px", boxShadow: "var(--shadow-soft)",
          padding: "32px 28px", maxWidth: "420px", width: "90%",
        }}>
          <h2 style={{ margin: "0 0 8px", fontSize: "20px", fontWeight: "700", color: "var(--text-primary)" }}>Resume draft?</h2>
          <p style={{ margin: "0 0 24px", fontSize: "14px", color: "var(--text-secondary)", lineHeight: 1.5 }}>
            You have an unfinished memory in progress. Resume it or start fresh?
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <button onClick={handleResumeDraft} className="primary-button"
              style={{ padding: "12px", borderRadius: "10px", fontWeight: "700", fontSize: "15px" }}>
              Resume Draft
            </button>
            <button onClick={handleStartNew} style={{
              padding: "12px", borderRadius: "10px", fontWeight: "600", fontSize: "14px",
              background: "transparent", border: "1px solid var(--border-color)",
              color: "var(--text-secondary)", cursor: "pointer",
            }}>
              Start New Memory
            </button>
            <button onClick={() => { clearDraft(); resetAllFields(); onClose(); }} style={{
              padding: "8px", background: "none", border: "none",
              color: "var(--text-muted)", fontSize: "13px", cursor: "pointer",
            }}>
              Discard draft &amp; close
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Discard prompt
  if (showDiscardPrompt) {
    return (
      <div className="search-modal-backdrop" onClick={() => setShowDiscardPrompt(false)}
        style={{ background: "rgba(0,0,0,0.55)", backdropFilter: "blur(4px)", zIndex: 1000 }}>
        <div onClick={e => e.stopPropagation()} style={{
          background: "var(--bg-card)", border: "1px solid var(--border-color)",
          borderRadius: "20px", boxShadow: "var(--shadow-soft)",
          padding: "28px", maxWidth: "380px", width: "90%",
        }}>
          <h3 style={{ margin: "0 0 8px", fontSize: "18px", fontWeight: "700", color: "var(--text-primary)" }}>Discard changes?</h3>
          <p style={{ margin: "0 0 20px", fontSize: "14px", color: "var(--text-secondary)", lineHeight: 1.5 }}>
            You have unsaved changes. Your draft will be removed.
          </p>
          <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
            <button onClick={() => setShowDiscardPrompt(false)} style={{
              padding: "9px 18px", borderRadius: "8px", background: "transparent",
              border: "1px solid var(--border-color)", color: "var(--text-secondary)",
              cursor: "pointer", fontWeight: "600", fontSize: "13px",
            }}>Keep editing</button>
            <button onClick={handleConfirmDiscard} style={{
              padding: "9px 18px", borderRadius: "8px", background: "#ef4444",
              border: "none", color: "#fff", cursor: "pointer", fontWeight: "700", fontSize: "13px",
            }}>Discard</button>
          </div>
        </div>
      </div>
    );
  }

  // Step 1
  const renderStep1 = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        style={{
          padding: "28px 16px",
          background: isDragging ? "var(--bg-secondary)" : "var(--bg-tertiary)",
          border: isDragging ? "2px dashed var(--accent-primary)" : "2px dashed var(--border-color)",
          borderRadius: "12px", textAlign: "center", cursor: "pointer",
          transition: "all 0.2s ease", display: "flex", flexDirection: "column",
          alignItems: "center", gap: "8px",
          boxShadow: isDragging ? "0 0 12px rgba(124,58,237,0.15)" : "none",
        }}>
        <input ref={fileInputRef} id="media-file-input" type="file" multiple
          accept="image/*,video/*" onChange={handleFileSelect} style={{ display: "none" }} />
        <UploadCloud size={30} style={{ color: "var(--accent-primary)" }} />
        <p style={{ margin: 0, fontSize: "14px", fontWeight: "600", color: "var(--text-primary)" }}>
          Drag &amp; drop photos/videos or{" "}
          <span style={{ color: "var(--accent-primary)", textDecoration: "underline" }}>browse</span>
        </p>
        <p style={{ margin: 0, fontSize: "12px", color: "var(--text-muted)" }}>PNG, JPG, JPEG, MP4 supported</p>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <div style={{ flex: 1, height: "1px", background: "var(--border-color)" }} />
        <span style={{ fontSize: "11px", fontWeight: "700", color: "var(--text-muted)", letterSpacing: "0.08em" }}>OR</span>
        <div style={{ flex: 1, height: "1px", background: "var(--border-color)" }} />
      </div>

      <button type="button" onClick={handleGooglePhotosClick}
        disabled={isImporting || pickerStatus === "waiting" || pickerStatus === "downloading"}
        style={{
          display: "flex", alignItems: "center", justifyContent: "center", gap: "12px",
          padding: "12px 24px 12px 16px", width: "100%",
          background: "#FFFFFF", color: "#3c4043",
          border: "1px solid #dadce0", borderRadius: "8px",
          cursor: (isImporting || pickerStatus === "waiting" || pickerStatus === "downloading") ? "wait" : "pointer",
          fontFamily: "'Google Sans', Roboto, Arial, sans-serif", fontWeight: "500",
          fontSize: "14px", letterSpacing: "0.25px",
          boxShadow: "0 1px 3px rgba(60,64,67,0.15)", transition: "all 0.2s ease",
          opacity: (isImporting || pickerStatus === "waiting" || pickerStatus === "downloading") ? 0.8 : 1,
        }}>
        {(isImporting || pickerStatus === "waiting" || pickerStatus === "downloading") ? (
          <>
            <Loader2 size={20} style={{ animation: "spin 1s linear infinite", color: "#4285F4" }} />
            {pickerStatus === "downloading" ? "Downloading photos\u2026" : "Opening Google Photos\u2026"}
          </>
        ) : (
          <>
            <svg width="20" height="20" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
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

      {pickerStatus === "error" && pickerError && (
        <div style={{
          background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)",
          borderRadius: "10px", padding: "12px 14px", display: "flex", alignItems: "flex-start", gap: "8px",
        }}>
          <AlertCircle size={15} style={{ color: "#ef4444", flexShrink: 0, marginTop: "1px" }} />
          <span style={{ fontSize: "12px", color: "#ef4444" }}>{pickerError}</span>
        </div>
      )}

      {mediaError && <div style={errStyle}><AlertCircle size={13} />{mediaError}</div>}

      {mediaFiles.length > 0 && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
            <span style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)" }}>
              {mediaFiles.length} file{mediaFiles.length !== 1 ? "s" : ""} selected
            </span>
            <button type="button" onClick={() => setMediaFiles([])} style={{
              background: "none", border: "none", color: "var(--text-muted)",
              fontSize: "11px", cursor: "pointer", display: "flex", alignItems: "center", gap: "4px",
            }}>
              <Trash2 size={12} /> Clear all
            </button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {mediaFiles.map(f => (
              <div key={f.id} style={{
                position: "relative", width: "72px", height: "72px",
                borderRadius: "8px", overflow: "hidden", border: "1px solid var(--border-color)", flexShrink: 0,
              }}>
                <img src={f.url} alt={f.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                {f.source === "Google Photos" && (
                  <div style={{
                    position: "absolute", bottom: "2px", left: "2px",
                    background: "rgba(0,0,0,0.65)", borderRadius: "3px",
                    padding: "1px 4px", fontSize: "8px", color: "#fff",
                  }}>GP</div>
                )}
                <button type="button" onClick={e => { e.stopPropagation(); removeFile(f.id); }}
                  aria-label="Remove" style={{
                    position: "absolute", top: "3px", right: "3px",
                    background: "rgba(0,0,0,0.65)", border: "none", borderRadius: "50%",
                    width: "18px", height: "18px", display: "flex",
                    alignItems: "center", justifyContent: "center",
                    color: "#fff", cursor: "pointer", padding: 0,
                  }}>
                  <X size={11} strokeWidth={2.5} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  // Step 2
  const renderStep2 = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div>
        <label style={labelStyle} htmlFor="mem-title">Memory Title *</label>
        <input id="mem-title" type="text" placeholder="e.g. Summer Vacation 2025"
          value={title}
          onChange={e => { setTitle(e.target.value); if (e.target.value.trim()) setTitleError(""); }}
          style={{ ...inputStyle, borderColor: titleError ? "#ef4444" : "var(--border-color)" }} />
        {titleError && <div style={errStyle}><AlertCircle size={13} />{titleError}</div>}
      </div>
      <div>
        <label style={labelStyle} htmlFor="mem-desc">Description</label>
        <textarea id="mem-desc" placeholder="What is this memory about?" value={description}
          onChange={e => setDescription(e.target.value)} rows={3}
          style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
        <div>
          <label style={labelStyle} htmlFor="mem-date">
            <Calendar size={12} style={{ display: "inline", marginRight: "4px" }} />Date
          </label>
          <input id="mem-date" type="date" value={date} onChange={e => setDate(e.target.value)} style={inputStyle} />
        </div>
        <div>
          <label style={labelStyle} htmlFor="mem-time">Time</label>
          <input id="mem-time" type="time" value={time} onChange={e => setTime(e.target.value)} style={inputStyle} />
        </div>
      </div>
      <div>
        <label style={labelStyle} htmlFor="mem-location">
          <MapPin size={12} style={{ display: "inline", marginRight: "4px" }} />Location
        </label>
        <input id="mem-location" type="text" placeholder="e.g. Paris, France"
          value={location} onChange={e => setLocation(e.target.value)} style={inputStyle} />
      </div>
    </div>
  );

  // Step 3
  const renderStep3 = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div>
        <label style={labelStyle}>
          <Users size={13} style={{ display: "inline", marginRight: "4px" }} />
          People <span style={{ fontWeight: "400", fontSize: "11px" }}>(coming soon)</span>
        </label>
        <div style={{
          padding: "14px", background: "var(--bg-tertiary)", borderRadius: "10px",
          border: "1px dashed var(--border-color)", fontSize: "13px",
          color: "var(--text-muted)", textAlign: "center",
        }}>
          Tagging people from your contacts will be available soon.
        </div>
      </div>
      <div style={{ position: "relative" }}>
        <label style={labelStyle} htmlFor="mem-event">
          <BookOpen size={13} style={{ display: "inline", marginRight: "4px" }} />Event
        </label>
        <input id="mem-event" type="text"
          placeholder="Search or type an event name\u2026"
          value={eventName} onChange={e => handleEventInput(e.target.value)} style={inputStyle} />
        {eventSuggestions.length > 0 && (
          <div style={{
            position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0, zIndex: 10,
            background: "var(--bg-card)", border: "1px solid var(--border-color)",
            borderRadius: "8px", boxShadow: "var(--shadow-soft)", overflow: "hidden",
          }}>
            {eventSuggestions.map(ev => (
              <button key={ev._id || ev.id} type="button"
                onClick={() => { setEventName(ev.name || ev.title); setIsNewEvent(false); setEventSuggestions([]); }}
                style={{
                  width: "100%", textAlign: "left", padding: "10px 14px",
                  background: "transparent", border: "none",
                  color: "var(--text-primary)", fontSize: "13px", cursor: "pointer",
                  borderBottom: "1px solid var(--border-color-subtle)",
                }}>
                {ev.name || ev.title}
              </button>
            ))}
          </div>
        )}
        {eventName.trim() && !isNewEvent && !availableEvents.some(e => (e.name || e.title) === eventName) && (
          <button type="button" onClick={() => setIsNewEvent(true)} style={{
            marginTop: "6px", display: "flex", alignItems: "center", gap: "6px",
            background: "none", border: "none", color: "var(--accent-primary)",
            fontSize: "12px", cursor: "pointer", fontWeight: "600",
          }}>
            <Plus size={13} /> Create &ldquo;{eventName}&rdquo; as a new event
          </button>
        )}
        {isNewEvent && (
          <p style={{ margin: "4px 0 0", fontSize: "12px", color: "var(--accent-primary)" }}>
            A new event will be created with this name.
          </p>
        )}
      </div>
    </div>
  );

  // Step 4
  const renderStep4 = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      <p style={{ margin: "0 0 4px", fontSize: "14px", color: "var(--text-secondary)", lineHeight: 1.5 }}>
        Which Memory Space should this memory belong to?
      </p>
      {memSpaces.map(space => {
        const sid = space._id || space.id;
        const active = (selectedMemSpaceId || activeMemSpaceId) === sid;
        return (
          <button key={sid} type="button" onClick={() => setSelectedMemSpaceId(sid)} style={{
            display: "flex", alignItems: "center", gap: "12px",
            padding: "12px 16px", borderRadius: "12px",
            background: active ? "rgba(124,58,237,0.08)" : "var(--bg-tertiary)",
            border: active ? "2px solid var(--accent-primary)" : "1px solid var(--border-color)",
            color: "var(--text-primary)", cursor: "pointer",
            transition: "all 0.15s ease", textAlign: "left",
          }}>
            <span style={{ fontSize: "22px", lineHeight: 1 }}>{space.icon || "\uD83D\uDCC1"}</span>
            <div>
              <div style={{ fontWeight: "700", fontSize: "14px" }}>{space.name}</div>
              {space.description && (
                <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "2px" }}>{space.description}</div>
              )}
            </div>
            {active && <CheckCircle2 size={18} style={{ marginLeft: "auto", color: "var(--accent-primary)" }} />}
          </button>
        );
      })}
    </div>
  );

  // Step 5
  const renderStep5 = () => {
    const chosenSpace = memSpaces.find(s => (s._id || s.id) === (selectedMemSpaceId || activeMemSpaceId));
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <div style={{ background: "var(--bg-tertiary)", borderRadius: "12px", border: "1px solid var(--border-color)", overflow: "hidden" }}>
          {mediaFiles.length > 0 && (
            <div style={{ display: "flex", gap: "4px", padding: "12px", overflowX: "auto" }}>
              {mediaFiles.slice(0, 5).map(f => (
                <img key={f.id} src={f.url} alt={f.name}
                  style={{ width: "64px", height: "64px", objectFit: "cover", borderRadius: "6px", flexShrink: 0 }} />
              ))}
              {mediaFiles.length > 5 && (
                <div style={{
                  width: "64px", height: "64px", borderRadius: "6px", flexShrink: 0,
                  background: "var(--bg-secondary)", display: "flex",
                  alignItems: "center", justifyContent: "center",
                  fontSize: "13px", fontWeight: "700", color: "var(--text-muted)",
                }}>+{mediaFiles.length - 5}</div>
              )}
            </div>
          )}
          {[
            ["Title", title || "\u2014"],
            ["Description", description || "\u2014"],
            ["Date & Time", [date, time].filter(Boolean).join(" \u00B7 ") || "\u2014"],
            ["Location", location || "\u2014"],
            ["Event", eventName ? `${eventName}${isNewEvent ? " (new)" : ""}` : "\u2014"],
            ["Memory Space", chosenSpace ? `${chosenSpace.icon || "\uD83D\uDCC1"} ${chosenSpace.name}` : "\u2014"],
            ["Media", `${mediaFiles.length} file${mediaFiles.length !== 1 ? "s" : ""}`],
          ].map(([k, v]) => (
            <div key={k} style={{ display: "flex", gap: "12px", padding: "10px 14px", borderTop: "1px solid var(--border-color-subtle)" }}>
              <span style={{ fontWeight: "600", fontSize: "12px", color: "var(--text-muted)", minWidth: "100px" }}>{k}</span>
              <span style={{ fontSize: "13px", color: "var(--text-primary)", flex: 1, wordBreak: "break-word" }}>{v}</span>
            </div>
          ))}
        </div>
        {submitError && !submitSuccess && (
          <div style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.3)", borderRadius: "10px", padding: "12px 14px", display: "flex", alignItems: "flex-start", gap: "8px" }}>
            <AlertCircle size={15} style={{ color: "#ef4444", flexShrink: 0, marginTop: "1px" }} />
            <span style={{ fontSize: "12px", color: "#ef4444" }}>{submitError}</span>
          </div>
        )}
        {submitSuccess && (
          <div style={{ background: "rgba(52,168,83,0.1)", border: "1px solid rgba(52,168,83,0.35)", borderRadius: "10px", padding: "12px 14px", display: "flex", alignItems: "center", gap: "8px" }}>
            <CheckCircle2 size={16} style={{ color: "#34A853", flexShrink: 0 }} />
            <span style={{ fontSize: "13px", color: "#34A853", fontWeight: "600" }}>Memory saved! Closing\u2026</span>
          </div>
        )}
      </div>
    );
  };

  const renderStepIndicator = () => (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", padding: "8px 0" }}>
      {STEPS.map((s, i) => (
        <div key={s.id} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <div style={{
            width: "28px", height: "28px", borderRadius: "50%",
            display: "flex", alignItems: "center", justifyContent: "center",
            background: s.id <= step ? "var(--accent-primary)" : "var(--bg-tertiary)",
            border: s.id <= step ? "none" : "1px solid var(--border-color)",
            fontSize: "11px", fontWeight: "700",
            color: s.id <= step ? "#fff" : "var(--text-muted)",
            transition: "all 0.2s ease", flexShrink: 0,
          }}>
            {s.id < step ? "\u2713" : s.id}
          </div>
          {i < STEPS.length - 1 && (
            <div style={{ width: "24px", height: "2px", background: s.id < step ? "var(--accent-primary)" : "var(--border-color)", borderRadius: "1px", transition: "background 0.2s ease" }} />
          )}
        </div>
      ))}
    </div>
  );

  const renderFooter = () => (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 20px", borderTop: "1px solid var(--border-color)", background: "var(--bg-card)", flexShrink: 0 }}>
      <button type="button" onClick={handleRequestClose} style={{
        padding: "9px 16px", background: "transparent",
        border: "1px solid var(--border-color)", borderRadius: "8px",
        color: "var(--text-secondary)", cursor: "pointer", fontSize: "13px", fontWeight: "600",
      }}>Cancel</button>
      <div style={{ display: "flex", gap: "8px" }}>
        {step > 1 && (
          <button type="button" onClick={goBack} style={{
            display: "flex", alignItems: "center", gap: "4px",
            padding: "9px 14px", background: "transparent",
            border: "1px solid var(--border-color)", borderRadius: "8px",
            color: "var(--text-secondary)", cursor: "pointer", fontSize: "13px", fontWeight: "600",
          }}>
            <ChevronLeft size={14} /> Back
          </button>
        )}
        {step < 5 ? (
          <button type="button" onClick={goNext} className="primary-button" style={{
            display: "flex", alignItems: "center", gap: "4px",
            padding: "9px 18px", borderRadius: "8px", fontSize: "13px", fontWeight: "700", cursor: "pointer",
          }}>
            Continue <ChevronRight size={14} />
          </button>
        ) : (
          <button type="button" onClick={handleSubmit}
            disabled={isSubmitting || submitSuccess} className="primary-button" style={{
              display: "flex", alignItems: "center", gap: "8px",
              padding: "9px 20px", borderRadius: "8px", fontSize: "13px", fontWeight: "700",
              cursor: (isSubmitting || submitSuccess) ? "not-allowed" : "pointer",
              opacity: (isSubmitting || submitSuccess) ? 0.8 : 1,
            }}>
            {isSubmitting ? <><Loader2 size={15} style={{ animation: "spin 1s linear infinite" }} /> Saving\u2026</> : "Save Memory"}
          </button>
        )}
      </div>
    </div>
  );

  const stepLabels = ["Add Media", "Details", "People & Event", "Memory Space", "Review & Save"];

  return (
    <div className="search-modal-backdrop" onClick={handleRequestClose}
      onKeyDown={e => { if (e.key === "Escape") handleRequestClose(); }}
      tabIndex={-1}
      style={{ background: "rgba(0,0,0,0.55)", backdropFilter: "blur(4px)", zIndex: 1000 }}>
      <div className="add-memory-modal" onClick={e => e.stopPropagation()}
        role="dialog" aria-modal="true" aria-label="Create New Memory"
        style={{
          width: "100%", maxWidth: "540px",
          maxHeight: "min(90vh, 740px)",
          borderRadius: "20px", background: "var(--bg-card)",
          border: "1px solid var(--border-color)", boxShadow: "var(--shadow-soft)",
          backdropFilter: "blur(10px)", display: "flex", flexDirection: "column", overflow: "hidden",
        }}>
        <div style={{ padding: "18px 20px 12px", borderBottom: "1px solid var(--border-color)", display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexShrink: 0, background: "var(--bg-card)" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "18px", fontWeight: "700", color: "var(--text-primary)" }}>Create New Memory</h2>
            <p style={{ margin: "2px 0 0", fontSize: "12px", color: "var(--text-muted)" }}>
              Step {step} of {STEPS.length} \u2014 {stepLabels[step - 1]}
            </p>
          </div>
          <button type="button" aria-label="Close" onClick={handleRequestClose} style={{ background: "transparent", border: "none", color: "var(--text-secondary)", cursor: "pointer", padding: "4px", flexShrink: 0 }}>
            <X size={20} strokeWidth={2} />
          </button>
        </div>
        <div style={{ padding: "8px 20px 0", flexShrink: 0, background: "var(--bg-card)" }}>
          {renderStepIndicator()}
        </div>
        <div style={{ flex: 1, overflowY: "auto", overflowX: "hidden", padding: "20px" }}>
          {step === 1 && renderStep1()}
          {step === 2 && renderStep2()}
          {step === 3 && renderStep3()}
          {step === 4 && renderStep4()}
          {step === 5 && renderStep5()}
        </div>
        {renderFooter()}
      </div>
    </div>
  );
}

export default AddMemoryModal;
