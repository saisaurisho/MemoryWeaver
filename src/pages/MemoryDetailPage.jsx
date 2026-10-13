import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { useParams, useNavigate, Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Sparkles, Clock3, UsersRound, Image, Trash2, Lock, Loader2, X, Upload, AlertCircle, Check, Info, Plus, MapPin, ShieldOff, FileImage, Video, Music, FileText, Archive, Play, Eye, RefreshCw } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import TimelineEvent from "../components/memory/TimelineEvent";
import Lightbox from "../components/common/Lightbox";
import ManageAccessModal from "../components/memory/ManageAccessModal";
import { memoriesAPI, peopleAPI, authAPI, documentsAPI, videoJournalsAPI } from "../services/api";
import { useMemSpace } from "../context/MemSpaceContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DocumentImportModal from "../components/documents/DocumentImportModal";
import { formatFileSize, getDocumentStatus } from "../utils/documents";

const DocumentPreviewModal = lazy(() => import("../components/documents/DocumentPreviewModal"));
import {
  getMediaKind,
  getMediaTypeLabel,
  getMemoryMediaItems,
  normalizeMemoryRecord,
  selectMemoryCoverMedia,
  getVideoPosterUrl,
  formatMemoryDate,
} from "../utils/media";

const getMediaTypeIcon = (media) => {
  const kind = getMediaKind(media);
  if (kind === "image") return <FileImage size={20} />;
  if (kind === "video") return <Video size={20} />;
  if (kind === "audio") return <Music size={20} />;
  if (kind === "document") return <FileText size={20} />;
  if (kind === "archive") return <Archive size={20} />;
  return <FileImage size={20} />;
};

const revokeObjectUrls = (files) => {
  files.forEach((file) => {
    if (file?.url) URL.revokeObjectURL(file.url);
  });
};

// ── small helpers ─────────────────────────────────────────────────────────
function MetaRow({ label, value }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--border-color)", fontSize: "13px" }}>
      <span style={{ color: "var(--text-muted)" }}>{label}</span>
      <span style={{ color: "var(--text-primary)", fontWeight: "600", textAlign: "right" }}>{value ?? "—"}</span>
    </div>
  );
}

function MemoryDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const addMediaInputRef = useRef(null);
  const { activeMemSpaceId } = useMemSpace();
  const { user } = useAuth();
  const { success, error: toastError } = useToast();

  const [memory, setMemory] = useState(null);
  const [taggedPeople, setTaggedPeople] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [activeTab, setActiveTab] = useState("timeline");
  const [isDeleting, setIsDeleting] = useState(false);
  const [showAccessModal, setShowAccessModal] = useState(false);
  const [accessError, setAccessError] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [showAddMedia, setShowAddMedia] = useState(false);
  const [addMediaFiles, setAddMediaFiles] = useState([]);
  const addMediaFilesRef = useRef([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [aiMetadataMap, setAiMetadataMap] = useState({});
  const [showDocumentImport, setShowDocumentImport] = useState(false);
  const [documentDetail, setDocumentDetail] = useState(null);
  const [isRetryingDocument, setIsRetryingDocument] = useState(false);
  const [previewDocumentId, setPreviewDocumentId] = useState(null);
  const [previewInitialDoc, setPreviewInitialDoc] = useState(null);

  // Video Journal Prompt Modal State
  const [showVideoModal, setShowVideoModal] = useState(false);
  const [videoPrompt, setVideoPrompt] = useState("");
  const [videoStyle, setVideoStyle] = useState("nostalgic");
  const [videoDuration, setVideoDuration] = useState(30);
  const [isSubmittingVideo, setIsSubmittingVideo] = useState(false);

  const handleGenerateVideoJournal = async (e) => {
    e?.preventDefault();
    const promptToSend = videoPrompt.trim() || `Create a cinematic ${videoStyle} video journal from ${memory?.title || "this album"}`;
    try {
      setIsSubmittingVideo(true);
      const res = await videoJournalsAPI.create(
        promptToSend,
        activeMemSpaceId || memory?.memSpaceId,
        memory?._id || id,
        false,
        Number(videoDuration) || 30,
        videoStyle
      );
      setShowVideoModal(false);
      setVideoPrompt("");
      success("🎬 Your video journal is being created. You can track progress in Journals.");
    } catch (err) {
      toastError(err.message || "Failed to dispatch video journal task");
    } finally {
      setIsSubmittingVideo(false);
    }
  };

  useEffect(() => {
    addMediaFilesRef.current = addMediaFiles;
  }, [addMediaFiles]);

  useEffect(() => {
    const documentId = searchParams.get("document");
    const status = documentDetail?.status;
    if (!documentId || !["uploaded", "processing"].includes(status)) return undefined;
    let pollCount = 0;
    const interval = setInterval(async () => {
      pollCount++;
      if (pollCount > 60) {
        clearInterval(interval);
        return;
      }
      try {
        setDocumentDetail(await documentsAPI.get(documentId, activeMemSpaceId || memory?.memSpaceId));
      } catch (documentError) {
        console.warn("Document status refresh unavailable.", documentError);
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [documentDetail?.status, searchParams, activeMemSpaceId, memory?.memSpaceId]);

  useEffect(() => {
    return () => revokeObjectUrls(addMediaFilesRef.current);
  }, []);

  useEffect(() => {
    const fetchMemoryData = async () => {
      try {
        setLoading(true);
        const uid = user?._id || user?.id;
        if (uid) setCurrentUserId(uid);

        const data = await memoriesAPI.get(id);
        const normalized = normalizeMemoryRecord({ ...data, id: data._id });
        setMemory(normalized);
        const documentId = searchParams.get("document");
        if (documentId) {
          try {
            const fetched = await documentsAPI.get(documentId, data.memSpaceId);
            setDocumentDetail(fetched);
            setPreviewDocumentId(documentId);
            setPreviewInitialDoc(fetched);
          } catch (documentError) {
            console.warn("Dedicated document detail unavailable; using memory media fallback.", documentError);
            setDocumentDetail(null);
            setPreviewDocumentId(documentId);
          }
        } else {
          setDocumentDetail(null);
        }

        try {
          if (activeMemSpaceId) {
            const ppl = await peopleAPI.list(activeMemSpaceId);
            const filteredPeople = ppl.filter((p) =>
              normalized.peopleIds?.includes(p.key) &&
              !/^unknown person/i.test((p?.name || "").trim())
            );
            setTaggedPeople(filteredPeople);
          } else {
            setTaggedPeople([]);
          }
        } catch (peopleErr) {
          console.error("Failed to fetch tagged people", peopleErr);
          setTaggedPeople([]);
        }

        try {
          const aiData = await memoriesAPI.getAIMetadata(id);
          if (aiData && aiData.byImageId) {
            setAiMetadataMap(aiData.byImageId);
          }
        } catch {
          // Graceful handling when AI metadata is not yet generated
          console.log("AI metadata currently unavailable for memory:", id);
        }

        // Mark memory as viewed for "Recently Added" badge
        try {
          const token = localStorage.getItem("token");
          if (token) {
            await fetch(`${import.meta.env.VITE_API_URL || "http://localhost:5000/api"}/memories/${id}/viewed`, {
              method: "PATCH",
              headers: { Authorization: `Bearer ${token}` }
            });
          }
        } catch (viewErr) {
          // Non-critical: don't fail the entire page load if viewed marking fails
          console.warn("Failed to mark memory as viewed:", viewErr);
        }


      } catch (err) {
        console.error("Failed to fetch memory detail", err);
        setAccessError(err.status === 403 ? "restricted" : err.status === 404 ? "not-found" : "error");
      } finally {
        setLoading(false);
      }
    };
    fetchMemoryData();
  }, [id, activeMemSpaceId, searchParams]);

  // ── derived ─────────────────────────────────────────────────────────────
  // Combine flat media array and timeline media, removing duplicates by ID
  const allMedia = getMemoryMediaItems(memory || {});
  const coverMedia = selectMemoryCoverMedia(memory || {});
  const heroKind = coverMedia ? getMediaKind(coverMedia) : "other";
  const mediaCount = allMedia.length;
  const selectedDocument = allMedia.find((media) => media.id === searchParams.get("document") && getMediaKind(media) === "document");
  const documentView = documentDetail || selectedDocument;

  const handleRetryDocument = async () => {
    const documentId = documentDetail?._id || selectedDocument?.documentId;
    if (!documentId) return;
    setIsRetryingDocument(true);
    try {
      await documentsAPI.retry(documentId);
      setDocumentDetail((current) => current ? { ...current, status: "uploaded", processingError: undefined } : current);
      success("Document retry started.");
    } catch (err) {
      toastError(err.message || "Couldn't retry this document.");
    } finally {
      setIsRetryingDocument(false);
    }
  };

  // Check if current user is the owner (support multiple field names)
  const memoryOwnerId = memory?.userId || memory?.user?.id || memory?.createdBy || memory?.ownerId;
  const isOwner = memoryOwnerId === currentUserId;


  const handleAddMediaFiles = (files) => {
    setAddMediaFiles(prev => [
      ...prev,
      ...Array.from(files).map(f => ({
        id: `${Date.now()}-${Math.random()}`,
        file: f,
        url: URL.createObjectURL(f),
        name: f.name,
        mimeType: f.type,
      })),
    ]);
  };

  const handleRemoveMediaFile = (id) => {
    setAddMediaFiles(prev => {
      const file = prev.find(f => f.id === id);
      if (file?.url) {
        URL.revokeObjectURL(file.url);
      }
      return prev.filter(f => f.id !== id);
    });
  };

  const handleUploadMedia = async () => {
    if (addMediaFiles.length === 0) return;
    setIsUploading(true); setUploadError(""); setUploadSuccess("");
    try {
      const updated = await memoriesAPI.addMedia(id, addMediaFiles.map((entry) => entry.file));
      setMemory(normalizeMemoryRecord({ ...updated, id: updated._id || updated.id }));
      success(`${addMediaFiles.length} file${addMediaFiles.length !== 1 ? "s" : ""} added successfully.`);
      revokeObjectUrls(addMediaFiles);
      addMediaFilesRef.current = [];
      setAddMediaFiles([]);
      setTimeout(() => { setShowAddMedia(false); setUploadSuccess(""); }, 1500);
    } catch (err) {
      toastError(err.message || "Upload failed. Please try again.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteConfirmed = async () => {
    setIsDeleting(true);
    setShowDeleteDialog(false);
    try {
      await memoriesAPI.delete(id);
      success("Memory deleted successfully");
      navigate("/memories", { replace: true });
    } catch (err) {
      console.error("Failed to delete memory", err);
      setIsDeleting(false);
      toastError("Failed to delete memory. Please try again.");
    }
  };

  const handleDeleteCancel = () => {
    setShowDeleteDialog(false);
  };

  // ── loading / not found ───────────────────────────────────────────────────
  if (loading) {
    return (
      <AppLayout title="Loading..." subtitle="MEMORY DETAIL">
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "80px 24px", gap: "16px", color: "var(--text-muted)" }}>
          <Loader2 size={32} style={{ animation: "spin 1s linear infinite", color: "var(--accent-primary)" }} />
          <p style={{ fontSize: "15px" }}>Gathering memories…</p>
        </div>
      </AppLayout>
    );
  }

  if (!memory) {
    const isRestricted = accessError === "restricted";
    const isError = accessError === "error";
    return (
      <AppLayout title={isRestricted ? "Access Restricted" : isError ? "Unable to Load Memory" : "Not Found"} subtitle="YOUR MEMORY DETAILS">
        <div style={{ textAlign: "center", padding: "50px" }}>
          {isRestricted ? (
            <Lock size={28} style={{ marginBottom: "12px", color: "var(--text-muted)" }} />
          ) : isError ? (
            <AlertCircle size={28} style={{ marginBottom: "12px", color: "var(--color-danger, #ef4444)" }} />
          ) : null}
          <p style={{ color: "var(--text-secondary)", marginBottom: "20px" }}>
            {isRestricted
              ? "You don't have permission to view this memory."
              : isError
              ? "There was a problem loading this memory. Please check your connection and try again."
              : "Memory could not be found."}
          </p>
          <div style={{ display: "inline-flex", gap: "12px", flexWrap: "wrap", justifyContent: "center" }}>
            {isError && (
              <button
                onClick={() => window.location.reload()}
                className="secondary-button"
                style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <RefreshCw size={15} /> Try Again
              </button>
            )}
            <Link to="/memories" className="primary-button" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <ArrowLeft size={16} /> Back to Memories
            </Link>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title={memory.title} subtitle="YOUR MEMORY DETAILS">
      {/* HERO BANNER */}
      <div className="memory-detail-hero" style={{ position: "relative", minHeight: "260px", color: "#ffffff", padding: "40px", borderRadius: "20px", overflow: "hidden", marginBottom: "8px" }}>
        {coverMedia && heroKind === "video" && coverMedia.url ? (
          <video
            src={coverMedia.url}
            poster={getVideoPosterUrl(coverMedia)}
            muted
            playsInline
            preload="metadata"
            style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover", zIndex: 1 }}
          />
        ) : coverMedia && heroKind === "image" && coverMedia.url ? (
          <img src={coverMedia.url} alt={memory.title} className="hero-bg-img" style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover", zIndex: 1 }} />
        ) : (
          <div
            style={{
              position: "absolute",
              inset: 0,
              zIndex: 1,
              background: "linear-gradient(135deg, rgba(124,58,237,0.26), rgba(15,23,42,0.92))",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "rgba(255,255,255,0.8)",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "12px" }}>
              {getMediaTypeIcon(coverMedia)}
              <span style={{ fontSize: "0.95rem", fontWeight: "600" }}>{coverMedia ? getMediaTypeLabel(coverMedia) : "No visual media"}</span>
            </div>
          </div>
        )}
        <div className="hero-overlay" style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", background: "rgba(0,0,0,0.5)", zIndex: 2 }}></div>

        <div className="hero-content-inner" style={{ position: "relative", zIndex: 3, textAlign: "left" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "20px" }}>
            <Link to="/memories" className="back-link" style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "rgba(255,255,255,0.8)", textDecoration: "none" }}>
              <ArrowLeft size={16} strokeWidth={2} />
              Back to Memories
            </Link>

            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <button
                onClick={() => setShowVideoModal(true)}
                style={{
                  display: "inline-flex", alignItems: "center", gap: "6px",
                  background: "linear-gradient(135deg, #7c3aed, #a855f7)", color: "#fff", border: "none",
                  padding: "8px 16px", borderRadius: "10px", cursor: "pointer",
                  fontSize: "0.85rem", fontWeight: 600,
                  boxShadow: "0 4px 14px rgba(124, 58, 237, 0.4)"
                }}
              >
                <Sparkles size={14} strokeWidth={2} />
                Generate Video Journal
              </button>

              {isOwner && (
                <>
                  <button
                    onClick={() => setShowAddMedia(true)}
                    style={{
                      display: "inline-flex", alignItems: "center", gap: "6px",
                      background: "rgba(255,255,255,0.25)", color: "#fff", border: "none",
                      padding: "8px 16px", borderRadius: "10px", cursor: "pointer",
                      fontSize: "0.85rem", fontWeight: 600
                    }}
                  >
                    <Plus size={14} strokeWidth={2} />
                    Add More Media
                  </button>

                  <button
                    onClick={() => setShowAccessModal(true)}
                    style={{
                      display: "inline-flex", alignItems: "center", gap: "6px",
                      background: "rgba(255,255,255,0.15)", color: "#fff", border: "1px solid rgba(255,255,255,0.3)",
                      padding: "8px 16px", borderRadius: "10px", cursor: "pointer",
                      fontSize: "0.85rem", fontWeight: 600
                    }}
                  >
                    <ShieldOff size={14} strokeWidth={2} />
                    Manage Access
                  </button>

                  <button
                    onClick={() => setShowDeleteDialog(true)}
                    disabled={isDeleting}
                    style={{
                      display: "inline-flex", alignItems: "center", gap: "6px",
                      background: "rgba(220, 38, 38, 0.85)", color: "#fff", border: "none",
                      padding: "8px 16px", borderRadius: "10px",
                      cursor: isDeleting ? "not-allowed" : "pointer",
                      fontSize: "0.85rem", fontWeight: 600, opacity: isDeleting ? 0.6 : 1
                    }}
                  >
                    <Trash2 size={14} strokeWidth={2} />
                    {isDeleting ? "Deleting..." : "Delete Memory"}
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Memory title */}
          <h2 style={{ fontSize: "2rem", fontWeight: "400", fontFamily: "DM Serif Display, serif", margin: "0 0 20px", color: "#ffffff" }}>
            {memory.title}
          </h2>

          {/* Provenance Pills Row */}
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            {memory.dateFormatted && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(255,255,255,0.15)", backdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.25)", padding: "5px 12px", borderRadius: "20px", fontSize: "0.82rem", fontWeight: "600", color: "#fff" }}>
                <Clock3 size={13} strokeWidth={2} />{memory.dateFormatted}
              </span>
            )}
            {memory.location && (
              <Link
                to={`/places?search=${encodeURIComponent(memory.location)}`}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(255,255,255,0.15)", backdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.25)", padding: "5px 12px", borderRadius: "20px", fontSize: "0.82rem", fontWeight: "600", color: "#fff", textDecoration: "none", transition: "background 0.15s" }}
                onMouseOver={e => e.currentTarget.style.background = "rgba(255,255,255,0.25)"}
                onMouseOut={e => e.currentTarget.style.background = "rgba(255,255,255,0.15)"}
              >
                <MapPin size={13} strokeWidth={2} />{memory.location}
              </Link>
            )}
            {taggedPeople.length > 0 && (
              <button
                onClick={() => setActiveTab("people")}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(255,255,255,0.15)", backdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.25)", padding: "5px 12px", borderRadius: "20px", fontSize: "0.82rem", fontWeight: "600", color: "#fff", cursor: "pointer", transition: "background 0.15s" }}
                onMouseOver={e => e.currentTarget.style.background = "rgba(255,255,255,0.25)"}
                onMouseOut={e => e.currentTarget.style.background = "rgba(255,255,255,0.15)"}
              >
                <UsersRound size={13} strokeWidth={2} />{taggedPeople.length} {taggedPeople.length === 1 ? "person" : "people"}
              </button>
            )}
            {mediaCount > 0 && (
              <button
                onClick={() => setActiveTab("gallery")}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(255,255,255,0.15)", backdropFilter: "blur(8px)", border: "1px solid rgba(255,255,255,0.25)", padding: "5px 12px", borderRadius: "20px", fontSize: "0.82rem", fontWeight: "600", color: "#fff", cursor: "pointer", transition: "background 0.15s" }}
                onMouseOver={e => e.currentTarget.style.background = "rgba(255,255,255,0.25)"}
                onMouseOut={e => e.currentTarget.style.background = "rgba(255,255,255,0.15)"}
              >
                <Image size={13} strokeWidth={2} />{mediaCount} {mediaCount === 1 ? "item" : "items"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── MEMORY DESCRIPTION ───────────────────────────────────────────────── */}
      <div className="memory-detail-about" style={{ 
        background: "var(--bg-card)", 
        border: "1px solid var(--border-color)", 
        borderRadius: "16px", 
        padding: "24px", 
        marginBottom: "24px",
        marginTop: "-20px",
        position: "relative",
        zIndex: 10,
        marginLeft: "20px",
        marginRight: "20px",
        maxWidth: "calc(100% - 40px)",
        boxShadow: "0 4px 20px rgba(0,0,0,0.15)"
      }}>
        <style>{`
          @media (max-width: 768px) {
            .memory-detail-about {
              margin-left: 10px !important;
              margin-right: 10px !important;
              max-width: calc(100% - 20px) !important;
              margin-top: -12px !important;
            }
          }
          @media (max-width: 480px) {
            .memory-detail-about {
              margin-left: 8px !important;
              margin-right: 8px !important;
              max-width: calc(100% - 16px) !important;
              margin-top: -8px !important;
            }
          }
        `}</style>
        <h3 style={{ margin: "0 0 12px", fontSize: "15px", fontWeight: "700", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
          About This Memory
        </h3>
        <p style={{ margin: 0, fontSize: "0.95rem", lineHeight: "1.7", color: memory.description ? "var(--text-primary)" : "var(--text-muted)", whiteSpace: "pre-wrap" }}>
          {memory.description || "No description has been added yet."}
        </p>
      </div>

      {/* ── ADD MEDIA PANEL ───────────────────────────────────────────────── */}
      {showAddMedia && (
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "16px", padding: "20px", marginBottom: "20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
            <h3 style={{ margin: 0, fontSize: "15px", fontWeight: "700", color: "var(--text-primary)" }}>Add Media</h3>
            <button onClick={() => { setShowAddMedia(false); revokeObjectUrls(addMediaFiles); addMediaFilesRef.current = []; setAddMediaFiles([]); }} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
              <X size={16} />
            </button>
          </div>
          <div
            onClick={() => addMediaInputRef.current?.click()}
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); handleAddMediaFiles(e.dataTransfer.files); }}
            style={{ padding: "24px 16px", background: "var(--bg-tertiary)", border: "2px dashed var(--border-color)", borderRadius: "10px", textAlign: "center", cursor: "pointer", marginBottom: "12px" }}
          >
            <input ref={addMediaInputRef} type="file" multiple accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.zip,.rar" style={{ display: "none" }} onChange={e => handleAddMediaFiles(e.target.files)} />
            <Upload size={24} style={{ color: "var(--accent-primary)", marginBottom: "6px" }} />
            <p style={{ margin: 0, fontSize: "13px", color: "var(--text-secondary)" }}>
              Drag &amp; drop or <span style={{ color: "var(--accent-primary)", textDecoration: "underline" }}>browse</span> to add files
            </p>
          </div>
          <button type="button" className="secondary-button" onClick={() => setShowDocumentImport(true)} style={{ display: "inline-flex", alignItems: "center", gap: "7px", marginBottom: "12px" }}><FileText size={15} /> Add Document</button>
          {addMediaFiles.length > 0 && (
            <div style={{ marginBottom: "12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                <span style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)" }}>{addMediaFiles.length} file{addMediaFiles.length !== 1 ? "s" : ""} ready to upload</span>
                <button onClick={() => { revokeObjectUrls(addMediaFiles); addMediaFilesRef.current = []; setAddMediaFiles([]); }} style={{ background: "none", border: "none", color: "var(--text-muted)", fontSize: "11px", cursor: "pointer" }}>Clear</button>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {addMediaFiles.map(f => (
                  <div key={f.id} style={{ position: "relative", width: "64px", height: "64px", borderRadius: "8px", overflow: "hidden", border: "1px solid var(--border-color)", flexShrink: 0, background: "var(--bg-secondary)" }}>
                    {getMediaKind(f) === "image" ? (
                      <img src={f.url} alt={f.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--accent-primary)" }}>
                        {getMediaTypeIcon(f)}
                      </div>
                    )}
                    <button type="button" onClick={() => handleRemoveMediaFile(f.id)}
                      style={{ position: "absolute", top: "2px", right: "2px", background: "rgba(0,0,0,0.6)", border: "none", borderRadius: "50%", width: "16px", height: "16px", color: "#fff", cursor: "pointer", padding: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {uploadError && (
            <div style={{ marginBottom: "10px", display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "#ef4444" }}>
              <AlertCircle size={13} /> {uploadError}
            </div>
          )}
          {uploadSuccess && (
            <div style={{ marginBottom: "10px", display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "#34a853" }}>
              <Check size={13} /> {uploadSuccess}
            </div>
          )}
          <button onClick={handleUploadMedia} disabled={isUploading || addMediaFiles.length === 0} className="primary-button"
            style={{ display: "flex", alignItems: "center", gap: "6px", padding: "9px 18px", borderRadius: "8px", fontSize: "13px", fontWeight: "700", cursor: (isUploading || addMediaFiles.length === 0) ? "not-allowed" : "pointer", opacity: (isUploading || addMediaFiles.length === 0) ? 0.6 : 1 }}>
            {isUploading ? <><Loader2 size={13} style={{ animation: "spin 1s linear infinite" }} /> Uploading…</> : <><Upload size={13} /> Upload to this memory</>}
          </button>
        </div>
      )}

      {documentView && (
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "16px", padding: "20px", marginBottom: "20px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "14px" }}><FileText size={26} color="var(--accent-primary)" /><div><h3 style={{ margin: 0, color: "var(--text-primary)" }}>{documentView.name || documentView.caption || documentView.filename || "Document"}</h3><span style={{ color: "var(--text-muted)", fontSize: "12px" }}>Document detail</span></div></div>
          <MetaRow label="Type" value={documentView.mimeType || "Document"} />
          {formatFileSize(documentView.size) && <MetaRow label="Size" value={formatFileSize(documentView.size)} />}
          {documentView.pageCount != null && <MetaRow label="Pages" value={String(documentView.pageCount)} />}
          {documentView.source && <MetaRow label="Source" value={documentView.source === "google_drive" ? "Google Drive" : "Device upload"} />}
          <MetaRow label="Status" value={getDocumentStatus(documentView.status || documentView.processingStatus)} />
          {documentView.processingError && <p style={{ color: "#b42318", fontSize: "13px", margin: "14px 0 0" }}>{documentView.processingError}</p>}
          <div style={{ display: "flex", gap: "10px", marginTop: "16px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="primary-button compact"
              onClick={() => {
                setPreviewDocumentId(documentView._id || documentView.id);
                setPreviewInitialDoc(documentDetail || null);
              }}
              style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
            >
              <Eye size={14} /> Preview Document
            </button>
            {documentView.status === "failed" && documentDetail && (
              <button
                type="button"
                className="secondary-button compact"
                onClick={handleRetryDocument}
                disabled={isRetryingDocument}
                style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <Loader2 size={14} className={isRetryingDocument ? "spin" : ""} /> {isRetryingDocument ? "Retrying…" : "Retry processing"}
              </button>
            )}
            <button
              type="button"
              className="secondary-button compact"
              onClick={() => navigate(`/ask-memoryweaver?document=${documentView._id || documentView.id}`)}
              style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
            >
              <Sparkles size={14} /> Ask MemoryWeaver
            </button>
          </div>
        </div>
      )}

      <DocumentImportModal isOpen={showDocumentImport} onClose={() => setShowDocumentImport(false)} memoryId={id} onSaved={async (updated) => setMemory(normalizeMemoryRecord({ ...updated, id: updated._id || updated.id }))} />

      {/* ── AI SUMMARY ────────────────────────────────────────────────────── */}
      {memory.aiSummary && (
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "20px", padding: "24px", marginBottom: "24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "12px", gap: "10px", flexWrap: "wrap" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "var(--accent-primary)", fontWeight: "600", fontSize: "14px" }}>
              <Sparkles size={16} strokeWidth={2} /> AI Memory Summary
            </span>
            {memory.aiConfidence && (
              <span style={{ background: "var(--accent-transparent, rgba(124,58,237,0.1))", color: "var(--accent-primary)", padding: "2px 8px", borderRadius: "10px", fontSize: "0.75rem", fontWeight: "700" }}>
                {memory.aiConfidence}% Grounded
              </span>
            )}
          </div>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem", lineHeight: "1.65", margin: "0 0 16px" }}>{memory.aiSummary}</p>
          {memory.sources?.length > 0 && (
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center", fontSize: "0.85rem", color: "var(--text-muted)" }}>
              <span>Imported from:</span>
              {memory.sources.map((s, idx) => (
                <span key={idx} style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", padding: "3px 10px", borderRadius: "20px", fontSize: "12px" }}>
                  {s.name}{s.count ? ` (${s.count})` : ""}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TABS ─────────────────────────────────────────────────────────── */}
      <div style={{ display: "flex", gap: "4px", borderBottom: "1px solid var(--border-color)", marginBottom: "24px", overflowX: "auto" }}>
        {[
          { key: "timeline", icon: Clock3, label: `Timeline (${memory.timeline?.length || 0})` },
          { key: "gallery", icon: Image, label: `Media (${allMedia.length})` },
          { key: "people", icon: UsersRound, label: `People (${taggedPeople.length})` },
          { key: "details", icon: Info, label: "Details" },
        ].map(tab => (
          <button key={tab.key} onClick={() => setActiveTab(tab.key)} style={{
            background: "transparent", border: "none",
            borderBottom: activeTab === tab.key ? "2px solid var(--accent-primary)" : "2px solid transparent",
            color: activeTab === tab.key ? "var(--accent-primary)" : "var(--text-secondary)",
            padding: "10px 14px", cursor: "pointer", fontWeight: "600", fontSize: "13px",
            display: "inline-flex", alignItems: "center", gap: "6px", whiteSpace: "nowrap",
            transition: "color 0.15s ease",
          }}>
            <tab.icon size={14} strokeWidth={2} />{tab.label}
          </button>
        ))}
      </div>

      {/* ── TAB: TIMELINE ────────────────────────────────────────────────── */}
      {activeTab === "timeline" && (
        <div>
          {memory.timeline?.length > 0 ? (
            memory.timeline.map((event, idx) => (
              <TimelineEvent key={idx} event={event} onMediaClick={media => {
                const kind = getMediaKind(media);
                if (kind === "document") {
                  setPreviewDocumentId(media.documentId || media.id);
                  setPreviewInitialDoc(media);
                } else {
                  const foundIdx = allMedia.findIndex(m => m.id === media.id);
                  setSelectedIndex(foundIdx !== -1 ? foundIdx : null);
                }
              }} />
            ))
          ) : (
            <div className="empty-state-container" style={{ padding: "60px 24px" }}>
              <div className="empty-state-icon-ring"><Clock3 size={28} strokeWidth={1.5} /></div>
              <h3 className="empty-state-title">No timeline events yet</h3>
              <p className="empty-state-body">Add media to this memory to build out its visual timeline.</p>
            </div>
          )}
        </div>
      )}

      {/* ── TAB: GALLERY ─────────────────────────────────────────────────── */}
      {activeTab === "gallery" && (
        <div>
          {allMedia.length > 0 ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "12px" }}>
              {allMedia.map((media, idx) => {
                const kind = getMediaKind(media);
                const hasUrl = Boolean(media.url);

                return (
                  <div key={media.id || media._id}
                    style={{ position: "relative", aspectRatio: "1", borderRadius: "10px", overflow: "hidden", cursor: "pointer", border: "1px solid var(--border-color)", background: "var(--bg-tertiary)" }}
                    onClick={() => {
                      if (kind === "document") {
                        setPreviewDocumentId(media.documentId || media.id);
                        setPreviewInitialDoc(media);
                      } else {
                        setSelectedIndex(idx);
                      }
                    }}
                  >
                    {kind === "image" && hasUrl ? (
                      <img
                        src={media.url}
                        alt={media.caption || media.title || "Memory media"}
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                    ) : kind === "video" && hasUrl ? (
                      <div style={{ position: "relative", width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-secondary)" }}>
                        <img
                          src={media.thumbnailUrl || getVideoPosterUrl(media)}
                          alt={media.caption || "Video preview"}
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                          onError={(e) => {
                            e.currentTarget.style.opacity = 0;
                          }}
                        />
                        <div style={{ position: "absolute", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", background: "rgba(0,0,0,0.5)", borderRadius: "50%", width: "48px", height: "48px" }}>
                          <Play size={20} style={{ color: "#fff", marginLeft: "2px" }} />
                        </div>
                      </div>
                    ) : kind === "audio" ? (
                      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "8px", padding: "12px" }}>
                        <Music size={32} style={{ color: "var(--accent-primary)" }} />
                        <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)", textAlign: "center" }}>{media.caption || "Audio"}</span>
                      </div>
                    ) : kind === "document" ? (
                      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "8px", padding: "12px" }}>
                        <FileText size={32} style={{ color: "var(--accent-primary)" }} />
                        <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)", textAlign: "center", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", width: "100%" }}>{media.caption || "Document"}</span>
                      </div>
                    ) : kind === "archive" ? (
                      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "8px", padding: "12px" }}>
                        <Archive size={32} style={{ color: "var(--accent-primary)" }} />
                        <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)", textAlign: "center", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", width: "100%" }}>{media.caption || "Archive"}</span>
                      </div>
                    ) : (
                      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "8px", padding: "12px" }}>
                        {getMediaTypeIcon(media)}
                        <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)", textAlign: "center" }}>{media.caption || "File"}</span>
                      </div>
                    )}
                    {media.caption && kind === "image" && (
                      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, background: "linear-gradient(transparent, rgba(0,0,0,0.75))", padding: "8px", color: "#fff", fontSize: "0.75rem" }}>
                        {media.caption}
                      </div>
                    )}
                    <div style={{ position: "absolute", top: "8px", right: "8px", background: "rgba(8,8,12,0.75)", color: "#fff", borderRadius: "999px", padding: "3px 8px", fontSize: "0.7rem", fontWeight: 600 }}>
                      {getMediaTypeLabel(media)}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-state-container" style={{ padding: "60px 24px" }}>
              <div className="empty-state-icon-ring"><Image size={28} strokeWidth={1.5} /></div>
              <h3 className="empty-state-title">No media files yet</h3>
              <p className="empty-state-body">Use "Add Media" above to attach photos, videos, audio, and documents to this memory.</p>
              <button onClick={() => setShowAddMedia(true)} className="primary-button" style={{ display: "inline-flex", alignItems: "center", gap: "6px", marginTop: "12px" }}>
                <Plus size={14} /> Add Media
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── TAB: PEOPLE ──────────────────────────────────────────────────── */}
      {activeTab === "people" && (
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
          {taggedPeople.length === 0 ? (
            <div className="empty-state-container" style={{ padding: "60px 24px", width: "100%" }}>
              <div className="empty-state-icon-ring"><UsersRound size={28} strokeWidth={1.5} /></div>
              <h3 className="empty-state-title">No people tagged yet</h3>
              <p className="empty-state-body">People tagged in this memory will appear here.</p>
            </div>
          ) : taggedPeople.map(person => (
            <Link key={person.key || person.id} to={`/people/${person.key || person.id}`}
              style={{ display: "flex", alignItems: "center", gap: "10px", padding: "10px 16px", background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "14px", textDecoration: "none", color: "var(--text-primary)" }}>
              <img src={person.avatar} alt={person.name} style={{ width: "34px", height: "34px", borderRadius: "50%", objectFit: "cover" }} />
              <div>
                <strong style={{ fontSize: "13px" }}>{person.name}</strong>
                {person.relation && <span style={{ display: "block", fontSize: "11px", color: "var(--text-muted)" }}>{person.relation}</span>}
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* ── TAB: DETAILS ─────────────────────────────────────────────────── */}
      {activeTab === "details" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "20px" }}>
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "14px", padding: "18px" }}>
            <h4 style={{ margin: "0 0 14px", fontSize: "13px", fontWeight: "700", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Memory Details</h4>
            <MetaRow label="Title" value={memory.title} />
            <MetaRow label="Date" value={formatMemoryDate(memory.dateFormatted || memory.date)} />
            <MetaRow label="Time" value={memory.time} />
            <MetaRow label="Location" value={
              memory.location
                ? <Link to={`/places?search=${encodeURIComponent(memory.location)}`} style={{ color: "var(--accent-primary)", textDecoration: "none", fontWeight: "600" }}>{memory.location} ↗</Link>
                : <span style={{ color: "var(--text-muted)" }}>—</span>
            } />
            <MetaRow label="Event" value={memory.eventName} />
            <MetaRow label="Memory Space" value={memory.memSpaceId} />
            <MetaRow label="Media Count" value={String(mediaCount)} />
            <MetaRow label="Import Date" value={formatMemoryDate(memory.importedAt)} />
            <MetaRow label="Created" value={formatMemoryDate(memory.createdAt)} />
            <MetaRow label="Status" value={[memory.isFavorite && "Favorited", memory.isArchived && "Archived"].filter(Boolean).join(", ") || "Normal"} />
          </div>

          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "14px", padding: "18px" }}>
            <h4 style={{ margin: "0 0 14px", fontSize: "13px", fontWeight: "700", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Camera & EXIF</h4>
            {(memory.exif || memory.metadata) ? (
              <>
                <MetaRow label="Camera" value={(memory.exif || memory.metadata)?.camera} />
                <MetaRow label="Lens" value={(memory.exif || memory.metadata)?.lens} />
                <MetaRow label="Aperture" value={(memory.exif || memory.metadata)?.aperture} />
                <MetaRow label="ISO" value={(memory.exif || memory.metadata)?.iso} />
                <MetaRow label="Focal Length" value={(memory.exif || memory.metadata)?.focalLength} />
                <MetaRow label="File Type" value={(memory.exif || memory.metadata)?.fileType} />
                <MetaRow label="GPS" value={(memory.exif || memory.metadata)?.gps} />
              </>
            ) : (
              <p style={{ fontSize: "13px", color: "var(--text-muted)", margin: 0 }}>
                No EXIF metadata available for this memory. EXIF data is extracted automatically from uploaded photos.
              </p>
            )}
          </div>

          {memory.sources?.length > 0 && (
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "14px", padding: "18px", gridColumn: "1 / -1" }}>
              <h4 style={{ margin: "0 0 14px", fontSize: "13px", fontWeight: "700", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Imported From</h4>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {memory.sources.map((s, idx) => (
                  <span key={idx} style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", padding: "6px 12px", borderRadius: "20px", fontSize: "13px" }}>
                    {s.name}{s.count ? ` — ${s.count} items` : ""}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}



      {/* ── LIGHTBOX ──────────────────────────────────────────────────────── */}
      <Lightbox
        item={selectedIndex !== null ? allMedia[selectedIndex] : null}
        memoryId={memory.id}
        isOwner={isOwner}
        hasPrev={selectedIndex !== null && selectedIndex > 0}
        hasNext={selectedIndex !== null && selectedIndex < allMedia.length - 1}
        onPrev={() => setSelectedIndex(i => i - 1)}
        onNext={() => setSelectedIndex(i => i + 1)}
        onClose={() => setSelectedIndex(null)}
        onDeleted={mediaId => {
          setMemory((prev) => {
            const nextTimeline = (prev.timeline || []).map((event) => ({
              ...event,
              media: (event.media || []).filter((m) => m.id !== mediaId),
            }));
            const nextMedia = (prev.media || []).filter((m) => m.id !== mediaId);
            return normalizeMemoryRecord({
              ...prev,
              media: nextMedia,
              timeline: nextTimeline,
              mediaCount: nextMedia.length,
            });
          });
          setSelectedIndex((i) => {
            const newLength = allMedia.length - 1;
            if (newLength <= 0) return null;
            return i >= newLength ? newLength - 1 : i;
          });
        }}
        currentIndex={selectedIndex ?? undefined}
        totalItems={allMedia.length}
        allItems={allMedia}
        onThumbnailClick={setSelectedIndex}
        aiMetadataMap={aiMetadataMap}
        onOpenDocumentPreview={(docItem) => {
          setSelectedIndex(null);
          setPreviewDocumentId(docItem.documentId || docItem.id);
          setPreviewInitialDoc(docItem);
        }}
      />

      {previewDocumentId && (
        <Suspense fallback={null}>
          <DocumentPreviewModal
            documentId={previewDocumentId}
            memSpaceId={memory?.memSpaceId}
            initialDocument={previewInitialDoc}
            onClose={() => {
              setPreviewDocumentId(null);
              setPreviewInitialDoc(null);
              if (searchParams.get("document")) {
                const nextParams = new URLSearchParams(searchParams);
                nextParams.delete("document");
                navigate({ search: nextParams.toString() }, { replace: true });
              }
            }}
          />
        </Suspense>
      )}

      {showAccessModal && (
        <ManageAccessModal memoryId={memory.id} onClose={() => setShowAccessModal(false)} />
      )}

      {showDeleteDialog && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
          }}
          onClick={handleDeleteCancel}
        >
          <div
            style={{
              background: "var(--bg-card)",
              borderRadius: "16px",
              padding: "24px",
              width: "400px",
              maxWidth: "90vw",
              border: "1px solid var(--border-color)",
              boxShadow: "var(--shadow-lg)",
              backdropFilter: "blur(10px)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
              <div style={{
                width: "48px",
                height: "48px",
                borderRadius: "50%",
                background: "rgba(220, 38, 38, 0.15)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}>
                <Trash2 size={24} strokeWidth={2} style={{ color: "#dc2626" }} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: "1.25rem", fontWeight: "700", color: "var(--text-primary)" }}>
                  Delete Memory
                </h3>
                <p style={{ margin: "4px 0 0", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                  Are you sure you want to delete this memory? This action cannot be undone.
                </p>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px" }}>
              <button
                onClick={handleDeleteCancel}
                disabled={isDeleting}
                className="secondary-button compact"
                style={{ padding: "10px 20px", opacity: isDeleting ? 0.6 : 1 }}
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteConfirmed}
                disabled={isDeleting}
                style={{
                  background: "#dc2626",
                  color: "#fff",
                  border: "none",
                  padding: "10px 20px",
                  borderRadius: "8px",
                  cursor: isDeleting ? "not-allowed" : "pointer",
                  fontSize: "0.9rem",
                  fontWeight: "600",
                  opacity: isDeleting ? 0.6 : 1,
                }}
              >
                {isDeleting ? "Deleting..." : "Delete Memory"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Video Journal Prompt Modal */}
      {showVideoModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(10, 10, 18, 0.68)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1200,
            padding: "20px",
          }}
          onClick={() => !isSubmittingVideo && setShowVideoModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "min(100%, 540px)",
              background: "var(--bg-card)",
              borderRadius: "20px",
              border: "1px solid var(--border-color)",
              boxShadow: "0 28px 80px rgba(0,0,0,0.28)",
              overflow: "hidden",
            }}
          >
            <div style={{ padding: "24px 24px 0" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px" }}>
                <div style={{
                  width: "36px", height: "36px", borderRadius: "10px",
                  background: "linear-gradient(135deg, rgba(124, 58, 237, 0.2), rgba(168, 85, 247, 0.15))",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  color: "var(--accent-primary)"
                }}>
                  <Sparkles size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: "700", color: "var(--text-primary)" }}>
                    Generate Video Journal
                  </h3>
                  <p style={{ margin: "2px 0 0", fontSize: "0.84rem", color: "var(--text-muted)" }}>
                    Album: <strong>{memory?.title}</strong>
                  </p>
                </div>
              </div>
              <p style={{ margin: "8px 0 0", fontSize: "0.88rem", color: "var(--text-secondary)", lineHeight: "1.45" }}>
                Enter a prompt describing how you want your video journal created. MemoryWeaver AI will connect your moments, select matching photos and videos, and weave them into a cinematic memory video.
              </p>
            </div>

            <form onSubmit={handleGenerateVideoJournal} style={{ padding: "20px 24px 24px", display: "grid", gap: "16px" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.85rem", fontWeight: "600", color: "var(--text-primary)", marginBottom: "6px" }}>
                  Prompt on this Album
                </label>
                <textarea
                  rows={3}
                  value={videoPrompt}
                  onChange={(e) => setVideoPrompt(e.target.value)}
                  placeholder={`e.g. A nostalgic video journal of me and my sister on our trip with cinematic pacing`}
                  autoFocus
                  style={{
                    width: "100%",
                    border: "1px solid var(--border-color)",
                    background: "var(--bg-tertiary)",
                    borderRadius: "12px",
                    padding: "12px 14px",
                    color: "var(--text-primary)",
                    fontSize: "0.9rem",
                    outline: "none",
                    resize: "vertical"
                  }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.85rem", fontWeight: "600", color: "var(--text-primary)", marginBottom: "6px" }}>
                    Cinematic Style
                  </label>
                  <select
                    value={videoStyle}
                    onChange={(e) => setVideoStyle(e.target.value)}
                    style={{
                      width: "100%",
                      border: "1px solid var(--border-color)",
                      background: "var(--bg-tertiary)",
                      borderRadius: "10px",
                      padding: "10px 12px",
                      color: "var(--text-primary)",
                      fontSize: "0.88rem",
                      outline: "none"
                    }}
                  >
                    <option value="nostalgic">Nostalgic (Warm &amp; gentle)</option>
                    <option value="cinematic">Cinematic (Dramatic &amp; slow)</option>
                    <option value="vibrant">Vibrant (Upbeat &amp; colorful)</option>
                    <option value="relaxed">Relaxed (Subtle motion)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "0.85rem", fontWeight: "600", color: "var(--text-primary)", marginBottom: "6px" }}>
                    Target Duration
                  </label>
                  <select
                    value={videoDuration}
                    onChange={(e) => setVideoDuration(Number(e.target.value))}
                    style={{
                      width: "100%",
                      border: "1px solid var(--border-color)",
                      background: "var(--bg-tertiary)",
                      borderRadius: "10px",
                      padding: "10px 12px",
                      color: "var(--text-primary)",
                      fontSize: "0.88rem",
                      outline: "none"
                    }}
                  >
                    <option value={15}>15 seconds (Short reel)</option>
                    <option value={30}>30 seconds (Standard story)</option>
                    <option value={60}>60 seconds (Full journal)</option>
                  </select>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "8px" }}>
                <button
                  type="button"
                  onClick={() => setShowVideoModal(false)}
                  disabled={isSubmittingVideo}
                  className="secondary-button compact"
                  style={{ padding: "9px 18px" }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingVideo}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    background: "linear-gradient(135deg, #7c3aed, #a855f7)",
                    color: "#ffffff",
                    border: "none",
                    padding: "9px 20px",
                    borderRadius: "10px",
                    fontSize: "0.9rem",
                    fontWeight: "600",
                    cursor: isSubmittingVideo ? "not-allowed" : "pointer",
                    boxShadow: "0 4px 14px rgba(124, 58, 237, 0.4)",
                    opacity: isSubmittingVideo ? 0.7 : 1
                  }}
                >
                  {isSubmittingVideo ? (
                    <>
                      <Loader2 size={16} className="spin" />
                      <span>Dispatching...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} />
                      <span>Generate Video</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

export default MemoryDetailPage;
