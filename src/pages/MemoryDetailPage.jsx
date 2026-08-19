import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  ArrowLeft, MapPin, Camera, Sparkles, Clock3, UsersRound, Image,
  Trash2, Edit3, Plus, Heart, Archive, Share2, X, Upload,
  Info, Check, AlertCircle, Loader2
} from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import TimelineEvent from "../components/memory/TimelineEvent";
import Lightbox from "../components/common/Lightbox";
import CustomDialog from "../components/common/CustomDialog";
import { memoriesAPI, peopleAPI } from "../services/api";

// ─── helpers ──────────────────────────────────────────────────────────────────
const fmt = (v) => (v ? String(v) : null);

function MetaRow({ label, value }) {
  if (!value) return null;
  return (
    <div style={{ display: "flex", gap: "10px", padding: "10px 0", borderBottom: "1px solid var(--border-color-subtle)" }}>
      <span style={{ fontWeight: "600", fontSize: "12px", color: "var(--text-muted)", minWidth: "130px", flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: "13px", color: "var(--text-primary)", wordBreak: "break-word" }}>{value}</span>
    </div>
  );
}

function ActionBtn({ icon: Icon, label, onClick, danger, active, disabled, loading }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      title={label}
      style={{
        display: "inline-flex", alignItems: "center", gap: "6px",
        padding: "8px 14px", borderRadius: "10px",
        background: danger ? "rgba(220,38,38,0.1)" : active ? "rgba(124,58,237,0.12)" : "var(--bg-tertiary)",
        border: `1px solid ${danger ? "rgba(220,38,38,0.3)" : active ? "var(--accent-primary)" : "var(--border-color)"}`,
        color: danger ? "#dc2626" : active ? "var(--accent-primary)" : "var(--text-secondary)",
        fontSize: "13px", fontWeight: "600", cursor: (disabled || loading) ? "not-allowed" : "pointer",
        opacity: (disabled || loading) ? 0.65 : 1, transition: "all 0.15s ease",
      }}
    >
      {loading ? <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} /> : <Icon size={14} strokeWidth={2} />}
      <span className="action-btn-label">{label}</span>
    </button>
  );
}
// ─────────────────────────────────────────────────────────────────────────────

function MemoryDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const addMediaInputRef = useRef(null);

  const [memory, setMemory]           = useState(null);
  const [taggedPeople, setTaggedPeople] = useState([]);
  const [relatedMemories, setRelatedMemories] = useState([]);
  const [loading, setLoading]         = useState(true);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [activeTab, setActiveTab]     = useState("timeline");

  // Edit
  const [isEditing, setIsEditing]     = useState(false);
  const [editTitle, setEditTitle]     = useState("");
  const [editDesc, setEditDesc]       = useState("");
  const [editDate, setEditDate]       = useState("");
  const [editTime, setEditTime]       = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editEvent, setEditEvent]     = useState("");
  const [isSaving, setIsSaving]       = useState(false);
  const [saveError, setSaveError]     = useState("");

  // Add media
  const [showAddMedia, setShowAddMedia] = useState(false);
  const [addMediaFiles, setAddMediaFiles] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");

  // Action states
  const [isTogglingFav, setIsTogglingFav]       = useState(false);
  const [isTogglingArchive, setIsTogglingArchive] = useState(false);
  const [isDeleting, setIsDeleting]             = useState(false);
  const [shareMsg, setShareMsg]                 = useState("");

  // Delete dialog
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  // ── fetch ───────────────────────────────────────────────────────────────────
  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const data = await memoriesAPI.get(id);
        const normalized = { ...data, id: data._id };
        setMemory(normalized);
        setEditTitle(normalized.title || "");
        setEditDesc(normalized.description || "");
        setEditDate(normalized.date || "");
        setEditTime(normalized.time || "");
        setEditLocation(normalized.location || "");
        setEditEvent(normalized.eventName || "");

        // Tagged people
        const ppl = await peopleAPI.list();
        setTaggedPeople(ppl.filter(p => normalized.peopleIds?.includes(p.key)));

        // Related memories by location or tags
        try {
          const all = await memoriesAPI.list();
          const related = all.filter(m =>
            m._id !== data._id &&
            ((normalized.location && m.location === normalized.location) ||
             (normalized.tags?.some(t => m.tags?.includes(t))) ||
             (normalized.eventName && m.eventName === normalized.eventName))
          ).slice(0, 3);
          setRelatedMemories(related);
        } catch { setRelatedMemories([]); }

      } catch (err) {
        console.error("Failed to fetch memory detail", err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  // ── derived ─────────────────────────────────────────────────────────────────
  const allMedia = memory?.timeline
    ? memory.timeline.flatMap(t => t.media || [])
    : [];

  // ── actions ─────────────────────────────────────────────────────────────────
  const handleSaveEdit = async () => {
    if (!editTitle.trim()) { setSaveError("Title is required."); return; }
    setIsSaving(true); setSaveError("");
    try {
      const updated = await memoriesAPI.update(id, {
        title: editTitle.trim(),
        description: editDesc.trim(),
        date: editDate,
        time: editTime,
        location: editLocation.trim(),
        eventName: editEvent.trim(),
      });
      setMemory(prev => ({ ...prev, ...updated, id: updated._id || prev.id }));
      setIsEditing(false);
    } catch (err) {
      setSaveError(err.message || "Failed to save changes.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setSaveError("");
    setEditTitle(memory?.title || "");
    setEditDesc(memory?.description || "");
    setEditDate(memory?.date || "");
    setEditTime(memory?.time || "");
    setEditLocation(memory?.location || "");
    setEditEvent(memory?.eventName || "");
  };

  const handleAddMediaFiles = (files) => {
    setAddMediaFiles(prev => [
      ...prev,
      ...Array.from(files).map(f => ({
        id: `${Date.now()}-${Math.random()}`,
        file: f,
        url: URL.createObjectURL(f),
        name: f.name,
      })),
    ]);
  };

  const handleUploadMedia = async () => {
    if (addMediaFiles.length === 0) return;
    setIsUploading(true); setUploadError(""); setUploadSuccess("");
    try {
      const updated = await memoriesAPI.addMedia(id, addMediaFiles.map(f => f.file));
      setMemory(prev => ({ ...prev, ...updated, id: updated._id || prev.id }));
      setUploadSuccess(`${addMediaFiles.length} file${addMediaFiles.length !== 1 ? "s" : ""} added successfully.`);
      setAddMediaFiles([]);
      setTimeout(() => { setShowAddMedia(false); setUploadSuccess(""); }, 1500);
    } catch (err) {
      setUploadError(err.message || "Upload failed. Please try again.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleToggleFavorite = async () => {
    if (isTogglingFav) return;
    setIsTogglingFav(true);
    try {
      const updated = await memoriesAPI.update(id, { isFavorite: !memory.isFavorite });
      setMemory(prev => ({ ...prev, isFavorite: updated.isFavorite ?? !prev.isFavorite }));
    } catch (err) { console.error("Toggle favorite failed", err); }
    finally { setIsTogglingFav(false); }
  };

  const handleToggleArchive = async () => {
    if (isTogglingArchive) return;
    setIsTogglingArchive(true);
    try {
      const updated = await memoriesAPI.update(id, { isArchived: !memory.isArchived });
      setMemory(prev => ({ ...prev, isArchived: updated.isArchived ?? !prev.isArchived }));
    } catch (err) { console.error("Toggle archive failed", err); }
    finally { setIsTogglingArchive(false); }
  };

  const handleShare = async () => {
    const url = window.location.href;
    const title = memory?.title || "Memory";
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
      } else {
        await navigator.clipboard.writeText(url);
        setShareMsg("Link copied to clipboard!");
        setTimeout(() => setShareMsg(""), 2500);
      }
    } catch { /* user cancelled or not supported */ }
  };

  const handleDeleteConfirmed = async () => {
    setShowDeleteDialog(false);
    setIsDeleting(true);
    try {
      await memoriesAPI.delete(id);
      navigate("/memories", { replace: true });
    } catch (err) {
      console.error("Failed to delete memory", err);
      setIsDeleting(false);
    }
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
    return (
      <AppLayout title="Not Found" subtitle="MEMORY DETAIL">
        <div style={{ textAlign: "center", padding: "80px 24px" }}>
          <p style={{ color: "var(--text-secondary)", marginBottom: "20px", fontSize: "15px" }}>This memory could not be found.</p>
          <Link to="/memories" className="primary-button" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <ArrowLeft size={16} /> Back to Memories
          </Link>
        </div>
      </AppLayout>
    );
  }

  const inputStyle = {
    width: "100%", padding: "9px 12px",
    background: "var(--bg-tertiary)", color: "var(--text-primary)",
    border: "1px solid var(--border-color)", borderRadius: "8px",
    fontSize: "14px", outline: "none", boxSizing: "border-box",
  };
  const labelStyle = { display: "block", marginBottom: "5px", fontSize: "12px", fontWeight: "600", color: "var(--text-muted)" };

  return (
    <AppLayout title={memory.title} subtitle="MEMORY DETAIL">

      {/* ── HERO ─────────────────────────────────────────────────────────── */}
      <div style={{ position: "relative", minHeight: "260px", color: "#fff", padding: "40px", borderRadius: "20px", overflow: "hidden", marginBottom: "20px" }}>
        {memory.coverImage
          ? <img src={memory.coverImage} alt={memory.title} style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover", zIndex: 1 }} />
          : <div style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", background: "var(--accent-gradient, linear-gradient(135deg,#7c3aed,#2563eb))", zIndex: 1 }} />
        }
        <div style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", background: "rgba(0,0,0,0.52)", zIndex: 2 }} />
        <div style={{ position: "relative", zIndex: 3 }}>
          <Link to="/memories" style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "rgba(255,255,255,0.8)", textDecoration: "none", marginBottom: "20px" }}>
            <ArrowLeft size={16} strokeWidth={2} /> Back to Memories
          </Link>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "14px" }}>
            {memory.location && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(255,255,255,0.2)", padding: "4px 10px", borderRadius: "20px", fontSize: "0.8rem" }}>
                <MapPin size={13} /> {memory.location}
              </span>
            )}
            {memory.dateFormatted && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(255,255,255,0.2)", padding: "4px 10px", borderRadius: "20px", fontSize: "0.8rem" }}>
                <Clock3 size={13} /> {memory.dateFormatted}
              </span>
            )}
            {memory.mediaCount != null && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(255,255,255,0.2)", padding: "4px 10px", borderRadius: "20px", fontSize: "0.8rem" }}>
                <Camera size={13} /> {memory.mediaCount} media
              </span>
            )}
            {memory.isArchived && (
              <span style={{ background: "rgba(234,179,8,0.25)", color: "#fbbf24", padding: "4px 10px", borderRadius: "20px", fontSize: "0.78rem", fontWeight: "700" }}>Archived</span>
            )}
            {memory.isFavorite && (
              <span style={{ background: "rgba(239,68,68,0.25)", color: "#fca5a5", padding: "4px 10px", borderRadius: "20px", fontSize: "0.78rem", fontWeight: "700" }}>Favorited ♥</span>
            )}
          </div>
          <h1 style={{ fontFamily: "DM Serif Display, serif", fontSize: "2.2rem", margin: "0 0 8px" }}>{memory.title}</h1>
          {memory.description && (
            <p style={{ color: "rgba(255,255,255,0.75)", fontSize: "0.95rem", margin: 0 }}>{memory.description}</p>
          )}
        </div>
      </div>

      {/* ── ACTIONS BAR ──────────────────────────────────────────────────── */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "20px", alignItems: "center" }}>
        <ActionBtn icon={Edit3} label="Edit" onClick={() => setIsEditing(v => !v)} active={isEditing} />
        <ActionBtn icon={Plus} label="Add Media" onClick={() => { setShowAddMedia(v => !v); setUploadError(""); setUploadSuccess(""); }} active={showAddMedia} />
        <ActionBtn
          icon={Heart} label={memory.isFavorite ? "Unfavorite" : "Favorite"}
          onClick={handleToggleFavorite} active={memory.isFavorite} loading={isTogglingFav}
        />
        <ActionBtn
          icon={Archive} label={memory.isArchived ? "Unarchive" : "Archive"}
          onClick={handleToggleArchive} active={memory.isArchived} loading={isTogglingArchive}
        />
        <ActionBtn icon={Share2} label="Share" onClick={handleShare} />
        <ActionBtn icon={Trash2} label={isDeleting ? "Deleting…" : "Delete"} onClick={() => setShowDeleteDialog(true)} danger loading={isDeleting} />
        {shareMsg && (
          <span style={{ fontSize: "12px", color: "var(--accent-primary)", fontWeight: "600", display: "flex", alignItems: "center", gap: "4px" }}>
            <Check size={13} /> {shareMsg}
          </span>
        )}
      </div>

      {/* ── INLINE EDIT PANEL ────────────────────────────────────────────── */}
      {isEditing && (
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "16px", padding: "20px", marginBottom: "20px" }}>
          <h3 style={{ margin: "0 0 16px", fontSize: "15px", fontWeight: "700", color: "var(--text-primary)" }}>Edit Memory</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div>
              <label style={labelStyle} htmlFor="edit-title">Title *</label>
              <input id="edit-title" type="text" value={editTitle} onChange={e => setEditTitle(e.target.value)} style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle} htmlFor="edit-desc">Description</label>
              <textarea id="edit-desc" rows={3} value={editDesc} onChange={e => setEditDesc(e.target.value)}
                style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
              <div>
                <label style={labelStyle} htmlFor="edit-date">Date</label>
                <input id="edit-date" type="date" value={editDate} onChange={e => setEditDate(e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle} htmlFor="edit-time">Time</label>
                <input id="edit-time" type="time" value={editTime} onChange={e => setEditTime(e.target.value)} style={inputStyle} />
              </div>
            </div>
            <div>
              <label style={labelStyle} htmlFor="edit-loc">Location</label>
              <input id="edit-loc" type="text" placeholder="e.g. Paris, France" value={editLocation} onChange={e => setEditLocation(e.target.value)} style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle} htmlFor="edit-event">Event</label>
              <input id="edit-event" type="text" placeholder="e.g. Birthday Party" value={editEvent} onChange={e => setEditEvent(e.target.value)} style={inputStyle} />
            </div>
          </div>
          {saveError && (
            <div style={{ marginTop: "12px", display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "#ef4444" }}>
              <AlertCircle size={13} /> {saveError}
            </div>
          )}
          <div style={{ display: "flex", gap: "8px", marginTop: "16px" }}>
            <button onClick={handleSaveEdit} disabled={isSaving} className="primary-button"
              style={{ display: "flex", alignItems: "center", gap: "6px", padding: "9px 18px", borderRadius: "8px", fontSize: "13px", fontWeight: "700", cursor: isSaving ? "not-allowed" : "pointer", opacity: isSaving ? 0.7 : 1 }}>
              {isSaving ? <><Loader2 size={13} style={{ animation: "spin 1s linear infinite" }} /> Saving…</> : <><Check size={13} /> Save Changes</>}
            </button>
            <button onClick={handleCancelEdit} style={{ padding: "9px 16px", background: "transparent", border: "1px solid var(--border-color)", borderRadius: "8px", color: "var(--text-secondary)", cursor: "pointer", fontSize: "13px", fontWeight: "600" }}>
              <X size={13} style={{ display: "inline", marginRight: "4px" }} />Cancel
            </button>
          </div>
        </div>
      )}

      {/* ── ADD MEDIA PANEL ───────────────────────────────────────────────── */}
      {showAddMedia && (
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "16px", padding: "20px", marginBottom: "20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
            <h3 style={{ margin: 0, fontSize: "15px", fontWeight: "700", color: "var(--text-primary)" }}>Add Photos / Videos</h3>
            <button onClick={() => { setShowAddMedia(false); setAddMediaFiles([]); }} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
              <X size={16} />
            </button>
          </div>
          <div
            onClick={() => addMediaInputRef.current?.click()}
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); handleAddMediaFiles(e.dataTransfer.files); }}
            style={{ padding: "24px 16px", background: "var(--bg-tertiary)", border: "2px dashed var(--border-color)", borderRadius: "10px", textAlign: "center", cursor: "pointer", marginBottom: "12px" }}
          >
            <input ref={addMediaInputRef} type="file" multiple accept="image/*,video/*" style={{ display: "none" }} onChange={e => handleAddMediaFiles(e.target.files)} />
            <Upload size={24} style={{ color: "var(--accent-primary)", marginBottom: "6px" }} />
            <p style={{ margin: 0, fontSize: "13px", color: "var(--text-secondary)" }}>
              Drag &amp; drop or <span style={{ color: "var(--accent-primary)", textDecoration: "underline" }}>browse</span> to add files
            </p>
          </div>
          {addMediaFiles.length > 0 && (
            <div style={{ marginBottom: "12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                <span style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-secondary)" }}>{addMediaFiles.length} file{addMediaFiles.length !== 1 ? "s" : ""} ready to upload</span>
                <button onClick={() => setAddMediaFiles([])} style={{ background: "none", border: "none", color: "var(--text-muted)", fontSize: "11px", cursor: "pointer" }}>Clear</button>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {addMediaFiles.map(f => (
                  <div key={f.id} style={{ position: "relative", width: "64px", height: "64px", borderRadius: "8px", overflow: "hidden", border: "1px solid var(--border-color)", flexShrink: 0 }}>
                    <img src={f.url} alt={f.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    <button type="button" onClick={() => setAddMediaFiles(prev => prev.filter(x => x.id !== f.id))}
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
              <span>Sources:</span>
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
          { key: "gallery",  icon: Image,  label: `Media (${allMedia.length})` },
          { key: "people",   icon: UsersRound, label: `People (${taggedPeople.length})` },
          { key: "details",  icon: Info,   label: "Details" },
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
                const foundIdx = allMedia.findIndex(m => m.id === media.id);
                setSelectedIndex(foundIdx !== -1 ? foundIdx : null);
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
              {allMedia.map((media, idx) => (
                <div key={media.id || media._id} onClick={() => setSelectedIndex(idx)}
                  style={{ position: "relative", aspectRatio: "1", borderRadius: "10px", overflow: "hidden", cursor: "pointer", border: "1px solid var(--border-color)" }}>
                  <img src={media.url} alt={media.caption} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  {media.caption && (
                    <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, background: "linear-gradient(transparent, rgba(0,0,0,0.75))", padding: "8px", color: "#fff", fontSize: "0.75rem" }}>
                      {media.caption}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state-container" style={{ padding: "60px 24px" }}>
              <div className="empty-state-icon-ring"><Image size={28} strokeWidth={1.5} /></div>
              <h3 className="empty-state-title">No media files yet</h3>
              <p className="empty-state-body">Use "Add Media" above to attach photos and videos to this memory.</p>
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
            <Link key={person.key || person.id} to={`/person/${person.key || person.id}`}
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
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>

          {/* Core metadata */}
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "14px", padding: "18px" }}>
            <h4 style={{ margin: "0 0 14px", fontSize: "13px", fontWeight: "700", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Memory Details</h4>
            <MetaRow label="Title" value={fmt(memory.title)} />
            <MetaRow label="Date" value={fmt(memory.dateFormatted || memory.date)} />
            <MetaRow label="Time" value={fmt(memory.time)} />
            <MetaRow label="Location" value={fmt(memory.location)} />
            <MetaRow label="Event" value={fmt(memory.eventName)} />
            <MetaRow label="Memory Space" value={fmt(memory.memSpaceId)} />
            <MetaRow label="Media Count" value={memory.mediaCount != null ? String(memory.mediaCount) : null} />
            <MetaRow label="Import Date" value={memory.importedAt ? new Date(memory.importedAt).toLocaleDateString() : null} />
            <MetaRow label="Created" value={memory.createdAt ? new Date(memory.createdAt).toLocaleDateString() : null} />
            <MetaRow label="Status" value={[memory.isFavorite && "Favorited", memory.isArchived && "Archived"].filter(Boolean).join(", ") || "Normal"} />
          </div>

          {/* EXIF / camera metadata */}
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "14px", padding: "18px" }}>
            <h4 style={{ margin: "0 0 14px", fontSize: "13px", fontWeight: "700", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Camera & EXIF</h4>
            {(memory.exif || memory.metadata) ? (
              <>
                <MetaRow label="Camera" value={fmt((memory.exif || memory.metadata)?.camera)} />
                <MetaRow label="Lens" value={fmt((memory.exif || memory.metadata)?.lens)} />
                <MetaRow label="Aperture" value={fmt((memory.exif || memory.metadata)?.aperture)} />
                <MetaRow label="ISO" value={fmt((memory.exif || memory.metadata)?.iso)} />
                <MetaRow label="Focal Length" value={fmt((memory.exif || memory.metadata)?.focalLength)} />
                <MetaRow label="File Type" value={fmt((memory.exif || memory.metadata)?.fileType)} />
                <MetaRow label="GPS" value={fmt((memory.exif || memory.metadata)?.gps)} />
              </>
            ) : (
              <p style={{ fontSize: "13px", color: "var(--text-muted)", margin: 0 }}>
                No EXIF metadata available for this memory. EXIF data is extracted automatically from uploaded photos.
              </p>
            )}
          </div>

          {/* Sources */}
          {memory.sources?.length > 0 && (
            <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "14px", padding: "18px", gridColumn: "1 / -1" }}>
              <h4 style={{ margin: "0 0 14px", fontSize: "13px", fontWeight: "700", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Data Sources</h4>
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

      {/* ── RELATED SECTIONS ──────────────────────────────────────────────── */}
      <div style={{ marginTop: "36px", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "16px" }}>

        {/* Related Memories */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "14px", padding: "18px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
            <h4 style={{ margin: 0, fontSize: "14px", fontWeight: "700", color: "var(--text-primary)" }}>Related Memories</h4>
            <Link to="/memories" style={{ fontSize: "12px", color: "var(--accent-primary)", textDecoration: "none" }}>View all →</Link>
          </div>
          {relatedMemories.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {relatedMemories.map(m => (
                <Link key={m._id} to={`/memory/${m._id}`} style={{ display: "flex", gap: "10px", alignItems: "center", textDecoration: "none", color: "var(--text-primary)" }}>
                  {m.coverImage && <img src={m.coverImage} alt={m.title} style={{ width: "44px", height: "44px", borderRadius: "8px", objectFit: "cover", flexShrink: 0 }} />}
                  <div>
                    <div style={{ fontWeight: "600", fontSize: "13px", lineHeight: 1.3 }}>{m.title}</div>
                    {m.location && <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{m.location}</div>}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p style={{ fontSize: "13px", color: "var(--text-muted)", margin: 0 }}>
              Memories sharing location, tags, or events with this one will appear here.
            </p>
          )}
        </div>

        {/* Related People */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "14px", padding: "18px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
            <h4 style={{ margin: 0, fontSize: "14px", fontWeight: "700", color: "var(--text-primary)" }}>People</h4>
            <Link to="/people" style={{ fontSize: "12px", color: "var(--accent-primary)", textDecoration: "none" }}>View all →</Link>
          </div>
          {taggedPeople.length > 0 ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
              {taggedPeople.slice(0, 6).map(p => (
                <Link key={p.key || p.id} to={`/person/${p.key || p.id}`}
                  style={{ display: "flex", alignItems: "center", gap: "6px", textDecoration: "none", color: "var(--text-primary)", padding: "5px 10px", background: "var(--bg-tertiary)", borderRadius: "20px", border: "1px solid var(--border-color)", fontSize: "12px" }}>
                  <img src={p.avatar} alt={p.name} style={{ width: "20px", height: "20px", borderRadius: "50%", objectFit: "cover" }} />
                  {p.name.split(" ")[0]}
                </Link>
              ))}
              {taggedPeople.length > 6 && (
                <div style={{ padding: "5px 10px", background: "var(--bg-tertiary)", borderRadius: "20px", border: "1px solid var(--border-color)", fontSize: "12px", color: "var(--text-muted)" }}>+{taggedPeople.length - 6}</div>
              )}
            </div>
          ) : (
            <p style={{ fontSize: "13px", color: "var(--text-muted)", margin: 0 }}>No people tagged in this memory.</p>
          )}
        </div>

        {/* Related Places */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "14px", padding: "18px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
            <h4 style={{ margin: 0, fontSize: "14px", fontWeight: "700", color: "var(--text-primary)" }}>Places</h4>
            <Link to="/places" style={{ fontSize: "12px", color: "var(--accent-primary)", textDecoration: "none" }}>View all →</Link>
          </div>
          {memory.location ? (
            <Link to={`/places?q=${encodeURIComponent(memory.location)}`}
              style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "8px 14px", background: "var(--bg-tertiary)", borderRadius: "12px", border: "1px solid var(--border-color)", textDecoration: "none", color: "var(--text-primary)", fontSize: "13px", fontWeight: "600" }}>
              <MapPin size={13} style={{ color: "var(--accent-primary)" }} /> {memory.location}
            </Link>
          ) : (
            <p style={{ fontSize: "13px", color: "var(--text-muted)", margin: 0 }}>No location attached to this memory.</p>
          )}
        </div>

        {/* Related Events */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "14px", padding: "18px" }}>
          <h4 style={{ margin: "0 0 14px", fontSize: "14px", fontWeight: "700", color: "var(--text-primary)" }}>Event</h4>
          {memory.eventName ? (
            <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", padding: "8px 14px", background: "var(--bg-tertiary)", borderRadius: "12px", border: "1px solid var(--border-color)", fontSize: "13px", fontWeight: "600", color: "var(--text-primary)" }}>
              <span style={{ fontSize: "16px" }}>📅</span> {memory.eventName}
            </div>
          ) : (
            <p style={{ fontSize: "13px", color: "var(--text-muted)", margin: 0 }}>No event linked. Events tagged during memory creation appear here.</p>
          )}
        </div>

      </div>

      {/* ── LIGHTBOX ──────────────────────────────────────────────────────── */}
      <Lightbox
        item={selectedIndex !== null ? allMedia[selectedIndex] : null}
        memoryId={memory.id}
        hasPrev={selectedIndex !== null && selectedIndex > 0}
        hasNext={selectedIndex !== null && selectedIndex < allMedia.length - 1}
        onPrev={() => setSelectedIndex(i => i - 1)}
        onNext={() => setSelectedIndex(i => i + 1)}
        onClose={() => setSelectedIndex(null)}
        onDeleted={mediaId => {
          setMemory(prev => ({
            ...prev,
            timeline: prev.timeline?.map(event => ({
              ...event,
              media: (event.media || []).filter(m => m.id !== mediaId),
            })),
            mediaCount: Math.max(0, (prev.mediaCount || 1) - 1),
          }));
          setSelectedIndex(i => {
            const newLen = allMedia.length - 1;
            if (newLen <= 0) return null;
            return i >= newLen ? newLen - 1 : i;
          });
        }}
      />

      {/* ── DELETE CONFIRMATION DIALOG ────────────────────────────────────── */}
      <CustomDialog
        isOpen={showDeleteDialog}
        type="confirm"
        title="Delete Memory?"
        message="This will permanently remove all photos, videos, and timeline data for this memory. This cannot be undone."
        confirmText="Delete permanently"
        cancelText="Keep memory"
        onConfirm={handleDeleteConfirmed}
        onClose={() => setShowDeleteDialog(false)}
      />

    </AppLayout>
  );
}

export default MemoryDetailPage;
