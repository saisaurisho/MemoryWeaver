import { useState, useEffect, useRef } from "react";
import { X, Loader2, AlertCircle, UploadCloud, RefreshCw, CheckCircle2, Trash2, FileImage, Video, Music, FileText, Archive } from "lucide-react";
import { useMemSpace } from "../../context/MemSpaceContext";
import { useToast } from "../../context/ToastContext";
import { getMediaKind, isImageMedia } from "../../utils/media";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

// Helper function to get media type icon based on MIME type
const getMediaTypeIcon = (mimeType, filename) => {
  switch (getMediaKind({ mimeType, name: filename })) {
    case "video":
      return <Video size={16} />;
    case "audio":
      return <Music size={16} />;
    case "document":
      return <FileText size={16} />;
    case "archive":
      return <Archive size={16} />;
    default:
      return <FileImage size={16} />;
  }
};

// Helper function to check if file is an image for preview
const isImageFile = (mimeType, filename) => {
  return isImageMedia({ mimeType, name: filename });
};

// LocalStorage key for drafts (now stores multiple drafts)
const DRAFTS_STORAGE_KEY = "memoryweaver-drafts";

// IndexedDB for storing draft files
const DB_NAME = "MemoryWeaverDrafts";
const DB_VERSION = 1;
const STORE_NAME = "draftFiles";

// Initialize IndexedDB
const initDB = () => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
  });
};

// Save file to IndexedDB
const saveFileToDB = async (id, file) => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.put({ id, file, name: file.name, type: file.type, size: file.size });
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
};

// Get file from IndexedDB
const getFileFromDB = async (id) => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], "readonly");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(id);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

// Delete all files for a draft
const deleteDraftFiles = async (fileIds) => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    fileIds.forEach(id => store.delete(id));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
};

const revokeObjectUrls = (files) => {
  files.forEach((file) => {
    if (file?.url) URL.revokeObjectURL(file.url);
  });
};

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

function AddMemoryModal({ isOpen, onClose, onAdd, selectedDraft }) {
  const { activeMemSpaceId } = useMemSpace();
  const { success, error } = useToast();
  const fileInputRef = useRef(null);
  const abortControllerRef = useRef(null);
  const mediaFilesRef = useRef([]);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [titleError, setTitleError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const [mediaFiles, setMediaFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [pickerError, setPickerError] = useState("");
  const [mediaError, setMediaError] = useState("");

  // Google Photos popup reference
  const pickerPopupRef = useRef(null);

  // Upload progress state
  const [uploadStatus, setUploadStatus] = useState({}); // file.id -> { status: 'pending'|'uploading'|'success'|'failed', progress: 0-100 }

  // Draft state
  const [currentDraftId, setCurrentDraftId] = useState(null);
  const [showDraftSaved, setShowDraftSaved] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  useEffect(() => {
    mediaFilesRef.current = mediaFiles;
  }, [mediaFiles]);

  useEffect(() => {
    return () => revokeObjectUrls(mediaFilesRef.current);
  }, []);

  // Helper function to close the picker popup safely
  const closePickerPopup = () => {
    if (pickerPopupRef.current) {
      try {
        pickerPopupRef.current.close();
      } catch (e) {
        // Popup might already be closed or not closable
        console.warn("Could not close picker popup:", e);
      }
      pickerPopupRef.current = null;
    }
  };

  // Reset fields when modal opens or load selected draft
  useEffect(() => {
    if (isOpen) {
      if (selectedDraft) {
        revokeObjectUrls(mediaFilesRef.current);
        mediaFilesRef.current = [];
        setMediaFiles([]);
        // Load selected draft
        const loadDraftFiles = async () => {
          setTitle(selectedDraft.title || "");
          setDescription(selectedDraft.description || "");
          setCurrentDraftId(selectedDraft.id);

          // Restore files from IndexedDB
          if (selectedDraft.mediaFiles?.length > 0) {
            const restoredFiles = [];
            for (const fileData of selectedDraft.mediaFiles) {
              try {
                const storedFile = await getFileFromDB(fileData.id);
                if (storedFile) {
                  restoredFiles.push({
                    id: fileData.id,
                    file: storedFile.file,
                    url: URL.createObjectURL(storedFile.file),
                    name: storedFile.name,
                    source: fileData.source || "Device",
                  });
                }
              } catch (err) {
                console.error("Failed to restore file:", err);
              }
            }
            setMediaFiles(restoredFiles);
            if (restoredFiles.length === 0) {
              setMediaError(`${selectedDraft.mediaFiles.length} file(s) could not be restored. Please add them again.`);
            }
          }
        };
        loadDraftFiles();
      } else {
        // Reset for new draft
        setTimeout(() => {
          revokeObjectUrls(mediaFilesRef.current);
          mediaFilesRef.current = [];
          setCurrentDraftId(null);
          setTitle("");
          setDescription("");
          setTitleError("");
          setSubmitError("");
          setIsSubmitting(false);
          setMediaFiles([]);
          setMediaError("");
          setPickerError("");
          setUploadStatus({});
          setSubmitSuccess(false);
          setIsImporting(false);
        }, 0);
      }
    } else {
      // Close picker popup when modal closes
      closePickerPopup();
      revokeObjectUrls(mediaFilesRef.current);
      mediaFilesRef.current = [];
      setMediaFiles([]);
    }
  }, [isOpen, selectedDraft]);

  // Auto-save draft
  useEffect(() => {
    if (!isOpen || isSubmitting || submitSuccess) return;

    const hasContent = title.trim() || description.trim() || mediaFiles.length > 0;
    if (!hasContent) return;

    const saveDraft = async () => {
      if (isSubmitting || submitSuccess) return;
      const draftId = currentDraftId || `draft-${Date.now()}`;
      if (!currentDraftId) {
        setCurrentDraftId(draftId);
      }

      // Save files to IndexedDB
      const fileIds = [];
      for (const file of mediaFiles) {
        if (file.file) {
          try {
            await saveFileToDB(file.id, file.file);
            fileIds.push(file.id);
          } catch (err) {
            console.error("Failed to save file to DB:", err);
          }
        }
      }

      const draft = {
        id: draftId,
        title,
        description,
        mediaFiles: mediaFiles.map(f => ({
          id: f.id,
          name: f.name,
          source: f.source,
          size: f.file?.size,
          type: f.file?.type
        })),
        lastEdited: new Date().toISOString()
      };

      // Save to drafts array
      try {
        const savedDrafts = localStorage.getItem(DRAFTS_STORAGE_KEY);
        let drafts = savedDrafts ? JSON.parse(savedDrafts) : [];
        const existingIndex = drafts.findIndex(d => d.id === draftId);
        if (existingIndex >= 0) {
          drafts[existingIndex] = draft;
        } else {
          drafts.push(draft);
        }
        localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
        window.dispatchEvent(new Event('mw-draft-changed'));
      } catch (err) {
        console.error("Failed to save draft:", err);
      }
    };

    saveDraft();

    // Show draft saved indicator subtly
    setTimeout(() => setShowDraftSaved(true), 0);
    const timer = setTimeout(() => setShowDraftSaved(false), 2000);
    return () => clearTimeout(timer);
  }, [title, description, mediaFiles, isOpen, currentDraftId, isSubmitting, submitSuccess]);

  const handleAddMediaFiles = (files) => {
    setMediaError("");
    const newFiles = Array.from(files).map(f => ({
      id: `${Date.now()}-${Math.random()}`,
      file: f,
      url: URL.createObjectURL(f),
      name: f.name,
      source: "Device",
      mimeType: f.type,
    }));

    setMediaFiles(prev => [...prev, ...newFiles]);

    // Initialize upload status for new files
    const newStatus = {};
    newFiles.forEach(f => {
      newStatus[f.id] = { status: 'pending', progress: 0 };
    });
    setUploadStatus(prev => ({ ...prev, ...newStatus }));
  };

  const handleRemoveMediaFile = (id) => {
    setMediaFiles(prev => {
      const file = prev.find(f => f.id === id);
      revokeObjectUrls(file ? [file] : []);
      return prev.filter(f => f.id !== id);
    });
    setUploadStatus(prev => {
      const newStatus = { ...prev };
      delete newStatus[id];
      return newStatus;
    });
  };

  const handleRetryFile = (id) => {
    setUploadStatus(prev => ({
      ...prev,
      [id]: { status: 'pending', progress: 0 }
    }));
  };

  const handleCancelUpload = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsSubmitting(false);
    // Reset uploading files to pending
    setUploadStatus(prev => {
      const newStatus = {};
      Object.entries(prev).forEach(([id, status]) => {
        if (status.status === 'uploading') {
          newStatus[id] = { status: 'pending', progress: 0 };
        } else {
          newStatus[id] = status;
        }
      });
      return newStatus;
    });
  };

  const handleDeleteDraft = async () => {
    if (currentDraftId) {
      // Get draft to delete its files
      const savedDrafts = localStorage.getItem(DRAFTS_STORAGE_KEY);
      let drafts = savedDrafts ? JSON.parse(savedDrafts) : [];
      const draftToDelete = drafts.find(d => d.id === currentDraftId);

      // Delete files from IndexedDB
      if (draftToDelete?.mediaFiles?.length > 0) {
        const fileIds = draftToDelete.mediaFiles.map(f => f.id);
        try {
          await deleteDraftFiles(fileIds);
        } catch (err) {
          console.error("Failed to delete draft files:", err);
        }
      }

      // Remove draft from localStorage
      drafts = drafts.filter(d => d.id !== currentDraftId);
      localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
      window.dispatchEvent(new Event('mw-draft-changed'));
      setCurrentDraftId(null);
      onClose();
    }
  };

  const handleDragOver = (e) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = () => setIsDragging(false);
  const handleDrop = (e) => { e.preventDefault(); setIsDragging(false); handleAddMediaFiles(e.dataTransfer.files); };
  const handleFileSelect = (e) => handleAddMediaFiles(e.target.files);

  const handleGooglePhotosClick = async () => {
    setIsImporting(true); setPickerError("");
    await loadGoogleScripts();
    const clientId = import.meta?.env?.VITE_GOOGLE_CLIENT_ID;
    if (!clientId || !window.google?.accounts?.oauth2) {
      setIsImporting(false);
      setPickerError("Google Client ID not configured. Set VITE_GOOGLE_CLIENT_ID.");
      return;
    }
    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: "https://www.googleapis.com/auth/photospicker.mediaitems.readonly",
      callback: async (response) => {
        setIsImporting(false);
        if (response.error) {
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
      const sessionRes = await fetch("https://photospicker.googleapis.com/v1/sessions", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!sessionRes.ok) {
        setPickerError(`Failed to start Google Photos session (${sessionRes.status}).`);
        setIsImporting(false);
        return;
      }
      const { id: sessionId, pickerUri } = await sessionRes.json();
      
      // Open the picker popup
      const popup = window.open(pickerUri, "GooglePhotosPicker", "width=900,height=700,left=200,top=100");
      if (!popup) { 
        setPickerError("Popup blocked. Please allow popups."); 
        setIsImporting(false);
        return;
      }
      
      // Store popup reference
      pickerPopupRef.current = popup;

      const pollInterval = setInterval(async () => {
        try {
          const pollRes = await fetch(`https://photospicker.googleapis.com/v1/sessions/${sessionId}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!pollRes.ok) { 
            clearInterval(pollInterval);
            closePickerPopup();
            setIsImporting(false);
            return;
          }
          const pollData = await pollRes.json();
          
          // Check if user has made a selection
          if (!pollData.mediaItemsSet) return;
          
          // Selection complete - stop polling
          clearInterval(pollInterval);
          
          // Close the picker popup immediately
          closePickerPopup();
          setIsImporting(false);
          
          // Fetch selected media items
          const itemsRes = await fetch(
            `https://photospicker.googleapis.com/v1/mediaItems?sessionId=${sessionId}&pageSize=100`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          if (!itemsRes.ok) { 
            setPickerError("Failed to fetch selected photos."); 
            return;
          }
          const { mediaItems = [] } = await itemsRes.json();
          if (mediaItems.length === 0) { return; }
          
          // Download selected photos/videos
          const downloaded = [];
          let localError = "";
          for (const item of mediaItems) {
            const baseUrl = item.mediaFile?.baseUrl;
            if (!baseUrl) continue;
            
            const originalMimeType = item.mediaFile?.mimeType || "";
            const isVideo = originalMimeType.startsWith("video/");
            const downloadUrl = isVideo ? `${baseUrl}=dv` : `${baseUrl}=d`;
            
            try {
              const bRes = await fetch(downloadUrl, { headers: { Authorization: `Bearer ${token}` } });
              if (!bRes.ok) continue;
              const blob = await bRes.blob();
              
              // Validate that video doesn't fall back to image bytes
              if (isVideo && blob.type.startsWith("image/")) {
                localError = `Failed to import video "${item.mediaFile?.filename || 'video'}": Google Photos returned a static preview instead of actual video bytes.`;
                continue;
              }

              const filename = item.mediaFile?.filename || `google-photo-${item.id}`;
              
              // Check for duplicates using Google Photos item ID
              const existingIds = mediaFiles.map(f => f.id);
              const newId = `gpicker-${item.id}`;
              
              if (!existingIds.includes(newId)) {
                downloaded.push({
                  id: newId,
                  file: new File([blob], filename, { type: originalMimeType || blob.type }),
                  url: URL.createObjectURL(blob),
                  name: filename, 
                  source: "Google Photos",
                  creationTime: item.mediaMetadata?.creationTime || item.mediaFile?.creationTime || item.creationTime || null,
                });
              }
            } catch (err) {
              console.error("Failed to download media item:", err);
            }
          }
          
          if (downloaded.length === 0) {
            setPickerError(localError || "Photos selected but none could be downloaded or were duplicates."); 
            return;
          }
          
          // Add downloaded photos/videos to media files
          setMediaFiles(prev => [...prev, ...downloaded]);
          setMediaError("");
          if (localError) {
            setPickerError(localError);
          } else {
            setPickerError("");
          }
          
        } catch (err) {
          console.error("Polling error:", err);
          clearInterval(pollInterval);
          closePickerPopup();
          setIsImporting(false);
        }
      }, 2000);
      
      // Timeout after 5 minutes
      setTimeout(() => {
        clearInterval(pollInterval);
        closePickerPopup();
        setIsImporting(false);
      }, 5 * 60 * 1000);
      
    } catch (err) {
      setPickerError("Something went wrong: " + err.message);
      setIsImporting(false);
      closePickerPopup();
    }
  };

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!title.trim()) {
      setTitleError("Memory name is required");
      return;
    }

    if (mediaFiles.length === 0) {
      setMediaError("Please add at least one media file");
      return;
    }

    if (!activeMemSpaceId) {
      setSubmitError("No active MemorySpace. Please select a MemorySpace first.");
      return;
    }

    setIsSubmitting(true);
    setSubmitError("");
    setTitleError("");
    setMediaError("");
    setSubmitSuccess(false);

    try {
      const CHUNK_SIZE = 25;
      const chunks = [];
      for (let i = 0; i < mediaFiles.length; i += CHUNK_SIZE) {
        chunks.push(mediaFiles.slice(i, i + CHUNK_SIZE));
      }

      const token = localStorage.getItem("token");
      abortControllerRef.current = new AbortController();

      let currentMemory = null;
      const totalChunks = chunks.length;

      for (let cIdx = 0; cIdx < totalChunks; cIdx++) {
        const chunk = chunks[cIdx];
        if (totalChunks > 1) {
          setSubmitError(`Uploading batch ${cIdx + 1}/${totalChunks}...`);
        }

        const formData = new FormData();

        if (cIdx === 0) {
          // First chunk creates the Memory
          formData.append("album", title.trim());
          formData.append("title", title.trim());
          formData.append("description", description.trim());
          formData.append("memSpaceId", activeMemSpaceId);

          chunk.forEach(mf => {
            formData.append(mf.source === "Google Photos" ? "googleMedia" : "media", mf.file, mf.name);
          });

          const googleMediaMetadata = chunk
            .filter(mf => mf.source === "Google Photos")
            .map(mf => ({
              filename: mf.name,
              creationTime: mf.creationTime || null,
              sourceMediaId: mf.id?.replace(/^gpicker-/, "") || null,
            }));
          formData.append("googleMediaMetadata", JSON.stringify(googleMediaMetadata));

          const googleCount = chunk.filter(f => f.source === "Google Photos").length;
          if (googleCount > 0) {
            formData.append("tags", JSON.stringify(["Google Photos"]));
          }

          const response = await fetch(`${API_BASE_URL}/api/memories/upload`, {
            method: "POST",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            body: formData,
            signal: abortControllerRef.current.signal,
          });

          if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.message || `Upload failed on batch 1 (${response.status})`);
          }

          currentMemory = await response.json();
        } else {
          // Subsequent chunks append media to the existing Memory
          chunk.forEach(mf => {
            formData.append("media", mf.file, mf.name);
          });

          const response = await fetch(`${API_BASE_URL}/api/memories/${currentMemory._id}/media`, {
            method: "POST",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            body: formData,
            signal: abortControllerRef.current.signal,
          });

          if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.message || `Upload failed on batch ${cIdx + 1} (${response.status})`);
          }

          currentMemory = await response.json();
        }
      }

      const saved = currentMemory;
      setSubmitError("");
      setSubmitSuccess(true);

      // Clean up the draft immediately from localStorage and IndexedDB
      const draftIdToRemove = currentDraftId || selectedDraft?.id;
      if (draftIdToRemove) {
        try {
          const savedDrafts = localStorage.getItem(DRAFTS_STORAGE_KEY);
          if (savedDrafts) {
            let drafts = JSON.parse(savedDrafts);
            const draftToDelete = drafts.find(d => d.id === draftIdToRemove);
            if (draftToDelete?.mediaFiles?.length > 0) {
              const fileIds = draftToDelete.mediaFiles.map(f => f.id);
              await deleteDraftFiles(fileIds).catch(() => {});
            }
            drafts = drafts.filter(d => d.id !== draftIdToRemove);
            localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
          }
        } catch (err) {
          console.error("Failed to clean up draft upon memory creation:", err);
        }
      }

      // Also clean up any IndexedDB files associated with current mediaFiles
      if (mediaFiles?.length > 0) {
        const currentFileIds = mediaFiles.map(f => f.id);
        await deleteDraftFiles(currentFileIds).catch(() => {});
      }

      setCurrentDraftId(null);
      window.dispatchEvent(new Event('mw-draft-changed'));

      setTimeout(() => {
        onAdd({
          id: saved._id, title: saved.title, location: saved.location,
          dateFormatted: saved.dateFormatted, description: saved.description,
          coverImage: saved.coverImage, mediaCount: saved.mediaCount,
          peopleCount: saved.peopleIds?.length || 0, sources: saved.sources,
          memSpaceId: saved.memSpaceId, tags: saved.tags, peopleIds: saved.peopleIds,
          media: saved.media, timeline: saved.timeline, coverMimeType: saved.coverMimeType,
          favorite: saved.isFavorite, archived: saved.isArchived,
        });

        // Cleanup object URLs
        revokeObjectUrls(mediaFiles);

        setTitle("");
        setDescription("");
        setTitleError("");
        setSubmitError("");
        setMediaError("");
        setMediaFiles([]);
        setUploadStatus({});
        setIsSubmitting(false);
        setSubmitSuccess(false);
        success("Memory created successfully");
        onClose();
      }, 1000);
    } catch (err) {
      if (err.name === 'AbortError') {
        console.log("Upload cancelled");
        setSubmitError("Upload cancelled");
      } else {
        console.error("Failed to create memory", err);
        setSubmitError(err.message || "Failed to create memory. Please try again.");
        error("Couldn't create memory");
      }
      setIsSubmitting(false);
      setSubmitSuccess(false);
    }
  };

  const inputStyle = {
    width: "100%",
    padding: "12px 16px",
    background: "var(--bg-tertiary)",
    color: "var(--text-primary)",
    border: "1px solid var(--border-color)",
    borderRadius: "10px",
    fontSize: "14px",
    outline: "none",
    boxSizing: "border-box",
    transition: "border-color 0.2s",
  };

  const labelStyle = {
    display: "block",
    marginBottom: "8px",
    fontWeight: "600",
    fontSize: "13px",
    color: "var(--text-secondary)",
  };

  const errorStyle = {
    marginTop: "6px",
    fontSize: "12px",
    color: "#ef4444",
    display: "flex",
    alignItems: "center",
    gap: "4px",
  };

  return (
    <div
      className="search-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={currentDraftId ? "Edit Draft" : "Create Memory"}
      onClick={onClose}
      style={{
        background: "rgba(0,0,0,0.55)",
        backdropFilter: "blur(4px)",
        zIndex: 1000,
        position: "fixed",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          borderRadius: "20px",
          boxShadow: "var(--shadow-soft)",
          maxWidth: "480px",
          width: "90%",
          maxHeight: "85vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden"
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "24px 28px",
            borderBottom: "1px solid var(--border-color)",
            flexShrink: 0
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <h2
              style={{
                margin: 0,
                fontSize: "20px",
                fontWeight: "700",
                color: "var(--text-primary)",
              }}
            >
              {currentDraftId ? "Edit Draft" : "Create Memory"}
            </h2>
            {showDraftSaved && (
              <span style={{
                fontSize: "11px",
                fontWeight: "600",
                color: "#22c55e",
                background: "rgba(34, 197, 94, 0.1)",
                padding: "2px 8px",
                borderRadius: "10px",
                animation: "fadeIn 0.3s ease"
              }}>
                Draft saved
              </span>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {currentDraftId && (
              <button
                type="button"
                onClick={() => setShowDeleteDialog(true)}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--text-muted)",
                  cursor: "pointer",
                  padding: "4px",
                  fontSize: "12px",
                  fontWeight: "600"
                }}
                onMouseOver={(e) => e.currentTarget.style.color = "#ef4444"}
                onMouseOut={(e) => e.currentTarget.style.color = "var(--text-muted)"}
              >
                Delete Draft
              </button>
            )}
            <button
              type="button"
              aria-label="Close modal"
              onClick={onClose}
              style={{
                background: "none",
                border: "none",
                color: "var(--text-muted)",
                cursor: "pointer",
                padding: "4px",
              }}
            >
              <X size={20} strokeWidth={2} />
            </button>
          </div>
        </div>

        {/* Scrollable Content Area */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            padding: "24px 28px"
          }}
        >
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div>
            <label style={labelStyle}>
              Memory name <span style={{ color: "#ef4444" }}>*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setTitleError("");
              }}
              placeholder="Enter memory name..."
              style={{
                ...inputStyle,
                borderColor: titleError ? "#ef4444" : "var(--border-color)",
              }}
              disabled={isSubmitting}
            />
            {titleError && (
              <div style={errorStyle}>
                <AlertCircle size={12} strokeWidth={2} />
                {titleError}
              </div>
            )}
          </div>

          <div>
            <label style={labelStyle}>
              Description <span style={{ color: "var(--text-muted)", fontWeight: "400" }}>(optional)</span>
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add a description..."
              rows={3}
              style={{
                ...inputStyle,
                resize: "vertical",
                minHeight: "80px",
              }}
              disabled={isSubmitting}
            />
          </div>

          <div>
            <label style={labelStyle}>
              Media <span style={{ color: "#ef4444" }}>*</span>
              <span style={{ color: "var(--text-muted)", fontWeight: "400", marginLeft: "4px" }}>
                (Upload photos, videos, audio, and files)
              </span>
            </label>
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              style={{
                padding: "20px 16px",
                background: isDragging ? "var(--bg-secondary)" : "var(--bg-tertiary)",
                border: isDragging ? "2px dashed var(--accent-primary)" : "2px dashed var(--border-color)",
                borderRadius: "10px",
                textAlign: "center",
                cursor: "pointer",
                transition: "all 0.2s ease",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "8px",
                boxShadow: isDragging ? "0 0 12px rgba(124,58,237,0.15)" : "none",
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.zip,.rar"
                style={{ display: "none" }}
                onChange={handleFileSelect}
              />
              <UploadCloud size={24} style={{ color: "var(--accent-primary)" }} />
              <p style={{ margin: 0, fontSize: "14px", fontWeight: "500", color: "var(--text-primary)" }}>
                Drag & drop files here
              </p>
              <p style={{ margin: 0, fontSize: "12px", color: "var(--text-muted)" }}>
                or <span style={{ color: "var(--accent-primary)", fontWeight: "600", cursor: "pointer" }}>browse</span> to add files
              </p>
              <p style={{ margin: "4px 0 0 0", fontSize: "11px", color: "var(--text-muted)" }}>
                Photos, videos, audio and files
              </p>
            </div>
            
            <div style={{ display: "flex", gap: "10px", marginTop: "16px", alignItems: "center" }}>
              <div style={{ flex: 1, height: "1px", background: "var(--border-color-subtle)" }} />
              <span style={{ fontSize: "11px", fontWeight: "600", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>OR</span>
              <div style={{ flex: 1, height: "1px", background: "var(--border-color-subtle)" }} />
            </div>
            
            <button
              type="button"
              onClick={handleGooglePhotosClick}
              disabled={isImporting}
              style={{
                width: "100%",
                padding: "12px 16px",
                background: "var(--bg-tertiary)",
                border: "1px solid var(--border-color)",
                borderRadius: "10px",
                cursor: isImporting ? "not-allowed" : "pointer",
                fontSize: "13px",
                fontWeight: "600",
                color: "var(--text-primary)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                opacity: isImporting ? 0.6 : 1,
                transition: "all 0.2s ease"
              }}
              onMouseEnter={(e) => {
                if (!isImporting) {
                  e.currentTarget.style.background = "var(--bg-secondary)";
                  e.currentTarget.style.borderColor = "var(--accent-border)";
                }
              }}
              onMouseLeave={(e) => {
                if (!isImporting) {
                  e.currentTarget.style.background = "var(--bg-tertiary)";
                  e.currentTarget.style.borderColor = "var(--border-color)";
                }
              }}
            >
              {isImporting ? (
                <>
                  <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} />
                  Importing from Google Photos...
                </>
              ) : (
                <>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                  </svg>
                  Import from Google Photos
                </>
              )}
            </button>

            {pickerError && (
              <div style={errorStyle}>
                <AlertCircle size={12} strokeWidth={2} />
                {pickerError}
              </div>
            )}
            
            {mediaError && (
              <div style={errorStyle}>
                <AlertCircle size={12} strokeWidth={2} />
                {mediaError}
              </div>
            )}
          </div>

          {mediaFiles.length > 0 && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <span style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)" }}>
                  {mediaFiles.length} file{mediaFiles.length !== 1 ? "s" : ""} selected
                </span>
                <button
                  type="button"
                  onClick={() => {
                    revokeObjectUrls(mediaFiles);
                    setMediaFiles([]);
                    setUploadStatus({});
                  }}
                  style={{ background: "none", border: "none", color: "var(--text-muted)", fontSize: "11px", cursor: "pointer" }}
                >
                  Clear all
                </button>
              </div>

              {/* Upload Progress Bar */}
              {isSubmitting && (
                <div style={{ marginBottom: "16px", background: "var(--bg-tertiary)", border: "1px dashed var(--border-color)", padding: "16px", borderRadius: "12px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                    <span style={{ fontSize: "13px", fontWeight: "700", color: "var(--text-primary)" }}>
                      Creating Memory...
                    </span>
                  </div>
                  
                  {/* Step Checklist */}
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.85rem", color: submitSuccess ? "#22c55e" : "var(--accent-primary)", fontWeight: "600" }}>
                      <span style={{ fontWeight: "bold" }}>{submitSuccess ? "✓" : "●"}</span>
                      <span>Uploading Media</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.85rem", color: "var(--text-muted)", fontWeight: "400" }}>
                      <span style={{ fontWeight: "bold" }}>○</span>
                      <span>Processing Media</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.85rem", color: "var(--text-muted)", fontWeight: "400" }}>
                      <span style={{ fontWeight: "bold" }}>○</span>
                      <span>Generating Previews</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.85rem", color: "var(--text-muted)", fontWeight: "400" }}>
                      <span style={{ fontWeight: "bold" }}>○</span>
                      <span>Building Timeline</span>
                    </div>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "12px", borderTop: "1px dashed var(--border-color-subtle)", paddingTop: "8px" }}>
                    <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                      Sending assets to server
                    </span>
                    {!submitSuccess && (
                      <button
                        type="button"
                        onClick={handleCancelUpload}
                        style={{ background: "none", border: "none", color: "var(--text-muted)", fontSize: "11px", cursor: "pointer" }}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* File List with Status - Scrollable */}
              <div style={{
                maxHeight: "200px",
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
                paddingRight: "4px"
              }}>
                {mediaFiles.map(f => {
                  const status = uploadStatus[f.id] || { status: 'pending', progress: 0 };
                  return (
                    <div key={f.id} style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      padding: "8px 10px",
                      background: "var(--bg-tertiary)",
                      border: "1px solid var(--border-color)",
                      borderRadius: "8px",
                      flexShrink: 0
                    }}>
                      <div style={{ position: "relative", width: "40px", height: "40px", borderRadius: "6px", overflow: "hidden", flexShrink: 0, background: "var(--bg-secondary)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        {isImageFile(f.mimeType, f.name) ? (
                          <img src={f.url} alt={f.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                        ) : (
                          <div style={{ color: "var(--accent-primary)" }}>
                            {getMediaTypeIcon(f.mimeType, f.name)}
                          </div>
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {f.name}
                        </div>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>
                          {f.source} • {f.file ? (f.file.size > 1024 * 1024 ? `${(f.file.size / (1024 * 1024)).toFixed(1)} MB` : `${(f.file.size / 1024).toFixed(1)} KB`) : ""}
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        {status.status === 'pending' && (
                          <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>Pending</span>
                        )}
                        {status.status === 'uploading' && (
                          <Loader2 size={14} style={{ animation: "spin 1s linear infinite", color: "var(--accent-primary)" }} />
                        )}
                        {status.status === 'success' && (
                          <CheckCircle2 size={16} style={{ color: "#22c55e" }} />
                        )}
                        {status.status === 'failed' && (
                          <button
                            type="button"
                            onClick={() => handleRetryFile(f.id)}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "4px",
                              padding: "4px 8px",
                              background: "rgba(239, 68, 68, 0.1)",
                              border: "1px solid rgba(239, 68, 68, 0.3)",
                              borderRadius: "4px",
                              color: "#ef4444",
                              fontSize: "11px",
                              fontWeight: "600",
                              cursor: "pointer"
                            }}
                          >
                            <RefreshCw size={12} />
                            Retry
                          </button>
                        )}
                        {!isSubmitting && (
                          <button
                            type="button"
                            onClick={() => handleRemoveMediaFile(f.id)}
                            style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: "2px" }}
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {submitError && (
            <div
              style={{
                padding: "12px",
                background: submitError.startsWith("Uploading batch") ? "rgba(99, 102, 241, 0.1)" : "rgba(239, 68, 68, 0.1)",
                border: submitError.startsWith("Uploading batch") ? "1px solid #6366f1" : "1px solid #ef4444",
                borderRadius: "8px",
                fontSize: "13px",
                color: submitError.startsWith("Uploading batch") ? "#6366f1" : "#ef4444",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              {submitError.startsWith("Uploading batch") ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <AlertCircle size={16} strokeWidth={2} />
              )}
              {submitError}
            </div>
          )}
        </form>
        </div>

        {/* Fixed Footer */}
        <div
          style={{
            padding: "20px 28px",
            borderTop: "1px solid var(--border-color)",
            background: "var(--bg-card)",
            flexShrink: 0
          }}
        >
          <div
            style={{
              display: "flex",
              gap: "12px",
              justifyContent: "flex-end"
            }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              style={{
                padding: "12px 24px",
                borderRadius: "10px",
                fontWeight: "600",
                fontSize: "14px",
                background: "transparent",
                border: "1px solid var(--border-color)",
                color: "var(--text-secondary)",
                cursor: isSubmitting ? "not-allowed" : "pointer",
                opacity: isSubmitting ? 0.6 : 1
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                const formEvent = new Event('submit', { cancelable: true });
                handleSubmit(formEvent);
              }}
              disabled={isSubmitting || submitSuccess}
              className="primary-button"
              style={{
                padding: "12px 24px",
                borderRadius: "10px",
                fontWeight: "700",
                fontSize: "14px",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                opacity: (isSubmitting || submitSuccess) ? 0.7 : 1,
                cursor: (isSubmitting || submitSuccess) ? "not-allowed" : "pointer",
                transition: "all 0.2s ease"
              }}
            >
              {submitSuccess ? (
                <>
                  <CheckCircle2 size={16} strokeWidth={2} />
                  Memory Created
                </>
              ) : isSubmitting ? (
                <>
                  <Loader2 size={16} strokeWidth={2} className="spin" />
                  Creating...
                </>
              ) : (
                "Create Memory"
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Custom Delete Confirmation Dialog */}
      {showDeleteDialog && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.55)",
            backdropFilter: "blur(4px)",
            zIndex: 1001,
            display: "flex",
            alignItems: "center",
            justifyContent: "center"
          }}
          onClick={() => setShowDeleteDialog(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-color)",
              borderRadius: "20px",
              boxShadow: "var(--shadow-soft)",
              padding: "32px 28px",
              maxWidth: "400px",
              width: "90%",
              animation: "modalFadeIn 0.2s ease"
            }}
          >
            <div style={{
              width: "48px",
              height: "48px",
              borderRadius: "50%",
              background: "rgba(239, 68, 68, 0.1)",
              border: "1px solid rgba(239, 68, 68, 0.3)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: "16px"
            }}>
              <Trash2 size={24} strokeWidth={2} style={{ color: "#ef4444" }} />
            </div>
            <h2 style={{ margin: "0 0 8px 0", fontSize: "1.25rem", fontWeight: "700", color: "var(--text-primary)" }}>
              Delete Draft?
            </h2>
            <p style={{ margin: "0 0 24px 0", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
              This will permanently delete this draft and all its files. This action cannot be undone.
            </p>
            <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => setShowDeleteDialog(false)}
                style={{
                  padding: "10px 20px",
                  borderRadius: "10px",
                  fontWeight: "600",
                  fontSize: "14px",
                  background: "transparent",
                  border: "1px solid var(--border-color)",
                  color: "var(--text-secondary)",
                  cursor: "pointer"
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteDraft}
                style={{
                  padding: "10px 20px",
                  borderRadius: "10px",
                  fontWeight: "700",
                  fontSize: "14px",
                  background: "#ef4444",
                  border: "none",
                  color: "#ffffff",
                  cursor: "pointer"
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AddMemoryModal;
