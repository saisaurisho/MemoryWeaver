import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { ArrowLeft, MapPin, Camera, Sparkles, Clock3, UsersRound, Image, Trash2, ShieldOff, Lock } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import TimelineEvent from "../components/memory/TimelineEvent";
import Lightbox from "../components/common/Lightbox";
import ManageAccessModal from "../components/memory/ManageAccessModal";
import { memoriesAPI, peopleAPI, authAPI } from "../services/api";

function MemoryDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [activeTab, setActiveTab] = useState("timeline");
  const [memory, setMemory] = useState(null);
  const [taggedPeople, setTaggedPeople] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showAccessModal, setShowAccessModal] = useState(false);
  const [accessError, setAccessError] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);
  useEffect(() => {
  const fetchMemoryData = async () => {   // ← "async" must be here
    try {
      setLoading(true);
      const profile = await authAPI.getProfile();
      setCurrentUserId(profile.user.id);
      console.log("PROFILE:", profile);

      const data = await memoriesAPI.get(id);
      const normalized = { ...data, id: data._id };
      setMemory(normalized);
      console.log("MEMORY userId:", normalized.userId);

      const ppl = await peopleAPI.list();
      const filteredPeople = ppl.filter((p) => normalized.peopleIds?.includes(p.key));
      setTaggedPeople(filteredPeople);
    } catch (err) {
      console.error("Failed to fetch memory detail", err);
      setAccessError(err.status === 403 ? "restricted" : "not-found");
    } finally {
      setLoading(false);
    }
  };
  fetchMemoryData();
}, [id]);

  async function handleDeleteMemory() {
    const confirmed = window.confirm(
      "Delete this memory permanently? This will remove all photos, videos, and timeline data. This cannot be undone."
    );
    if (!confirmed) return;

    setIsDeleting(true);
    try {
      await memoriesAPI.delete(id);
      navigate("/memories", { replace: true });
    } catch (err) {
      console.error("Failed to delete memory", err);
      alert(err.message || "Failed to delete memory. Please try again.");
      setIsDeleting(false);
    }
  }

  if (loading) {
    return (
      <AppLayout title="Loading..." subtitle="RECONSTRUCTED MEMORY DETAIL">
        <div style={{ textAlign: "center", padding: "50px", color: "var(--text-secondary)" }}>
          Loading memory details...
        </div>
      </AppLayout>
    );
  }

  if (!memory) {
    const isRestricted = accessError === "restricted";
    return (
      <AppLayout title={isRestricted ? "Access Restricted" : "Not Found"} subtitle="RECONSTRUCTED MEMORY DETAIL">
        <div style={{ textAlign: "center", padding: "50px" }}>
          {isRestricted ? (
            <Lock size={28} style={{ marginBottom: "12px", color: "var(--text-muted)" }} />
          ) : null}
          <p style={{ color: "var(--text-secondary)", marginBottom: "20px" }}>
            {isRestricted
              ? "You don't have permission to view this memory."
              : "Memory could not be found."}
          </p>
          <Link to="/memories" className="primary-button" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <ArrowLeft size={16} /> Back to Memories
          </Link>
        </div>
      </AppLayout>
    );
  }

  // Flatten all media for the gallery tab
  const allMedia = memory.timeline
    ? memory.timeline.flatMap((t) => t.media || [])
    : [];

  return (
    <AppLayout title={memory.title} subtitle="RECONSTRUCTED MEMORY DETAIL">
      {/* HERO BANNER */}
      <div className="memory-detail-hero" style={{ position: "relative", minHeight: "260px", color: "#ffffff", padding: "40px", borderRadius: "20px", overflow: "hidden", marginBottom: "30px" }}>
        <img src={memory.coverImage} alt={memory.title} className="hero-bg-img" style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover", zIndex: 1 }} />
        <div className="hero-overlay" style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", background: "rgba(0,0,0,0.5)", zIndex: 2 }}></div>

        <div className="hero-content-inner" style={{ position: "relative", zIndex: 3, textAlign: "left" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "20px" }}>
            <Link to="/memories" className="back-link" style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "rgba(255,255,255,0.8)", textDecoration: "none" }}>
              <ArrowLeft size={16} strokeWidth={2} />
              Back to Memories
            </Link>

            <div style={{ display: "flex", alignItems: "center" }}>
              {memory.userId === currentUserId && (
                <>
                  <button
                    onClick={() => setShowAccessModal(true)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      background: "rgba(255,255,255,0.2)",
                      color: "#fff",
                      border: "none",
                      padding: "8px 14px",
                      borderRadius: "10px",
                      cursor: "pointer",
                      fontSize: "0.85rem",
                      fontWeight: 600,
                      marginRight: "10px",
                    }}
                  >
                    <ShieldOff size={14} strokeWidth={2} />
                    Manage Access
                  </button>

                  <button
                    onClick={handleDeleteMemory}
                    disabled={isDeleting}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      background: "rgba(220, 38, 38, 0.85)",
                      color: "#fff",
                      border: "none",
                      padding: "8px 14px",
                      borderRadius: "10px",
                      cursor: isDeleting ? "not-allowed" : "pointer",
                      fontSize: "0.85rem",
                      fontWeight: 600,
                      opacity: isDeleting ? 0.6 : 1,
                    }}
                  >
                    <Trash2 size={14} strokeWidth={2} />
                    {isDeleting ? "Deleting..." : "Delete Memory"}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="hero-meta-row" style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginBottom: "15px" }}>
            <span className="hero-badge" style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(255,255,255,0.2)", padding: "4px 10px", borderRadius: "20px", fontSize: "0.8rem" }}><MapPin size={14} strokeWidth={2} />{memory.location}</span>
            <span className="hero-badge" style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(255,255,255,0.2)", padding: "4px 10px", borderRadius: "20px", fontSize: "0.8rem" }}><Clock3 size={14} strokeWidth={2} />{memory.dateFormatted}</span>
            <span className="hero-badge" style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(255,255,255,0.2)", padding: "4px 10px", borderRadius: "20px", fontSize: "0.8rem" }}><Camera size={14} strokeWidth={2} />{memory.mediaCount} Media Assets</span>
          </div>

          <h1 className="memory-hero-title" style={{ fontFamily: "DM Serif Display, serif", fontSize: "2.5rem", margin: "0 0 10px" }}>{memory.title}</h1>
          <p className="memory-hero-subtitle" style={{ color: "rgba(255,255,255,0.8)", margin: "0 0 10px" }}>{memory.subtitle}</p>
          <p className="memory-hero-desc" style={{ color: "rgba(255,255,255,0.7)", fontSize: "0.95rem", margin: 0 }}>{memory.description}</p>
        </div>
      </div>

      {/* AI SUMMARY CARD */}
      <div className="ai-summary-card" style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "20px", padding: "24px", textAlign: "left", marginBottom: "30px" }}>
        <div className="summary-header" style={{ display: "flex", justifyContent: "space-between", marginBottom: "15px" }}>
          <span className="sparkle-icon" style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "var(--accent-primary)", fontWeight: "600" }}><Sparkles size={16} strokeWidth={2} />AI Event Reconstruction Summary</span>
          <span className="confidence-pill" style={{ background: "var(--accent-transparent)", color: "var(--accent-primary)", padding: "2px 8px", borderRadius: "10px", fontSize: "0.75rem", fontWeight: "700" }}>98% Grounded Evidence</span>
        </div>
        <p className="summary-text" style={{ color: "var(--text-secondary)", fontSize: "0.95rem", lineHeight: "1.6", margin: "0 0 20px" }}>{memory.aiSummary}</p>

        <div className="provenance-row" style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center", fontSize: "0.85rem", color: "var(--text-muted)" }}>
          <span>Data Sources Connected:</span>
          {memory.sources?.map((s, idx) => (
            <span key={idx} className="source-tag-pill" style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", padding: "4px 10px", borderRadius: "20px" }}>
              {s.name} ({s.count} items)
            </span>
          ))}
        </div>
      </div>

      {/* TABS NAVIGATION */}
      <div className="detail-tabs" style={{ display: "flex", gap: "10px", borderBottom: "1px solid var(--border-color)", marginBottom: "30px" }}>
        <button
          className={`tab-btn ${activeTab === "timeline" ? "active" : ""}`}
          onClick={() => setActiveTab("timeline")}
          style={{ background: "transparent", border: "none", borderBottom: activeTab === "timeline" ? "2px solid var(--accent-primary)" : "2px solid transparent", color: activeTab === "timeline" ? "var(--accent-primary)" : "var(--text-secondary)", padding: "10px 15px", cursor: "pointer", fontWeight: "600" }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><Clock3 size={14} strokeWidth={2} />Visual Timeline ({memory.timeline?.length || 0} Days)</span>
        </button>
        <button
          className={`tab-btn ${activeTab === "gallery" ? "active" : ""}`}
          onClick={() => setActiveTab("gallery")}
          style={{ background: "transparent", border: "none", borderBottom: activeTab === "gallery" ? "2px solid var(--accent-primary)" : "2px solid transparent", color: activeTab === "gallery" ? "var(--accent-primary)" : "var(--text-secondary)", padding: "10px 15px", cursor: "pointer", fontWeight: "600" }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><Image size={14} strokeWidth={2} />All Media ({allMedia.length})</span>
        </button>
        <button
          className={`tab-btn ${activeTab === "people" ? "active" : ""}`}
          onClick={() => setActiveTab("people")}
          style={{ background: "transparent", border: "none", borderBottom: activeTab === "people" ? "2px solid var(--accent-primary)" : "2px solid transparent", color: activeTab === "people" ? "var(--accent-primary)" : "var(--text-secondary)", padding: "10px 15px", cursor: "pointer", fontWeight: "600" }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><UsersRound size={14} strokeWidth={2} />People Tagged ({taggedPeople.length})</span>
        </button>
      </div>

      {/* TAB CONTENT: TIMELINE */}
      {activeTab === "timeline" && (
        <div className="timeline-view-container">
          {memory.timeline?.map((event, idx) => (
            <TimelineEvent
              key={idx}
              event={event}
              onMediaClick={(media) => {
                const foundIdx = allMedia.findIndex((m) => m.id === media.id);
                setSelectedIndex(foundIdx !== -1 ? foundIdx : null);
              }}
            />
          ))}
        </div>
      )}

      {/* TAB CONTENT: GALLERY */}
      {activeTab === "gallery" && (
        <div className="gallery-view-container" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "15px", textAlign: "left" }}>
          {allMedia.map((media, idx) => (
            <div
              key={media.id || media._id}
              className="gallery-media-card"
              onClick={() => setSelectedIndex(idx)}
              style={{
                position: "relative",
                aspectRatio: "1",
                borderRadius: "10px",
                overflow: "hidden",
                cursor: "pointer",
                border: "1px solid var(--border-color)"
              }}
            >
              <img
                src={media.url}
                alt={media.caption}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
              <div
                style={{
                  position: "absolute",
                  bottom: 0,
                  left: 0,
                  right: 0,
                  background: "linear-gradient(transparent, rgba(0,0,0,0.8))",
                  padding: "10px",
                  color: "#ffffff",
                  fontSize: "0.78rem"
                }}
              >
                {media.caption}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB CONTENT: PEOPLE */}
      {activeTab === "people" && (
        <div className="people-view-container" style={{ display: "flex", gap: "15px", flexWrap: "wrap", justifyContent: "flex-start" }}>
          {taggedPeople.length === 0 ? (
            <div className="empty-state-container" style={{ padding: "48px 24px" }}>
              <div className="empty-state-icon-ring">
                <UsersRound size={28} strokeWidth={1.5} />
              </div>
              <h3 className="empty-state-title">No people tagged yet</h3>
              <p className="empty-state-body">Add people to this memory from the Memories page to see them here.</p>
            </div>
          ) : taggedPeople.map((person) => (
            <Link
              key={person.key || person.id}
              to={`/person/${person.key || person.id}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "10px 15px",
                background: "var(--bg-card)",
                border: "1px solid var(--border-color)",
                borderRadius: "14px",
                textDecoration: "none",
                color: "var(--text-primary)"
              }}
            >
              <img
                src={person.avatar}
                alt={person.name}
                style={{ width: "32px", height: "32px", borderRadius: "50%", objectFit: "cover" }}
              />
              <div>
                <strong style={{ fontSize: "0.9rem" }}>{person.name}</strong>
                <span style={{ display: "block", fontSize: "0.72rem", color: "var(--text-muted)" }}>{person.relation}</span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* ── RELATED SECTIONS ── */}
      <div className="memory-related-sections">

        {/* Related Memories */}
        <div className="memory-related-card">
          <div className="memory-related-header">
            <h4 className="memory-related-title">Related Memories</h4>
            <Link to="/memories" className="memory-related-view-all">View all →</Link>
          </div>
          <div className="memory-related-empty">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2"/>
              <path d="m3 9 9-6 9 6"/>
              <path d="M9 22V12h6v10"/>
            </svg>
            <p>No related memories found. Memories in the same time range or location will appear here.</p>
          </div>
        </div>

        {/* Related People */}
        <div className="memory-related-card">
          <div className="memory-related-header">
            <h4 className="memory-related-title">Related People</h4>
            <Link to="/people" className="memory-related-view-all">View all →</Link>
          </div>
          {taggedPeople.length > 0 ? (
            <div className="memory-related-people-row">
              {taggedPeople.slice(0, 5).map((person) => (
                <Link key={person.key || person.id} to={`/person/${person.key || person.id}`} className="memory-related-person-chip">
                  <img src={person.avatar} alt={person.name} />
                  <span>{person.name.split(" ")[0]}</span>
                </Link>
              ))}
              {taggedPeople.length > 5 && (
                <div className="memory-related-person-chip more">+{taggedPeople.length - 5}</div>
              )}
            </div>
          ) : (
            <div className="memory-related-empty">
              <UsersRound size={28} strokeWidth={1.5} />
              <p>No people tagged in this memory yet.</p>
            </div>
          )}
        </div>

        {/* Related Places */}
        <div className="memory-related-card">
          <div className="memory-related-header">
            <h4 className="memory-related-title">Related Places</h4>
            <Link to="/places" className="memory-related-view-all">View all →</Link>
          </div>
          {memory.location ? (
            <div className="memory-related-place-chip">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
              </svg>
              {memory.location}
            </div>
          ) : (
            <div className="memory-related-empty">
              <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
              </svg>
              <p>No location data attached to this memory.</p>
            </div>
          )}
        </div>

        {/* Related Events */}
        <div className="memory-related-card">
          <div className="memory-related-header">
            <h4 className="memory-related-title">Related Events</h4>
          </div>
          <div className="memory-related-empty">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
            </svg>
            <p>Events linked to this memory will show here once tagged.</p>
          </div>
        </div>

      </div>

      <Lightbox
        item={selectedIndex !== null ? allMedia[selectedIndex] : null}
        memoryId={memory.id}
        isOwner={memory.userId === currentUserId}
        hasPrev={selectedIndex !== null && selectedIndex > 0}
        hasNext={selectedIndex !== null && selectedIndex < allMedia.length - 1}
        onPrev={() => setSelectedIndex((i) => i - 1)}
        onNext={() => setSelectedIndex((i) => i + 1)}
        onClose={() => setSelectedIndex(null)}
        onDeleted={(mediaId) => {
          setMemory((prev) => ({
            ...prev,
            timeline: prev.timeline.map((event) => ({
              ...event,
              media: (event.media || []).filter((m) => m.id !== mediaId),
            })),
            mediaCount: Math.max(0, (prev.mediaCount || 1) - 1),
          }));
          setSelectedIndex((i) => {
            const newLength = allMedia.length - 1;
            if (newLength <= 0) return null;
            return i >= newLength ? newLength - 1 : i;
          });
        }}
      />

      {showAccessModal && (
        <ManageAccessModal memoryId={memory.id} onClose={() => setShowAccessModal(false)} />
      )}
    </AppLayout>
  );
}

export default MemoryDetailPage;