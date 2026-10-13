import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Film, Play, Loader2, Trash2, Calendar, Sparkles, AlertCircle,
  ExternalLink, Clock, Layers, Plus, RefreshCw, X
} from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import { useMemSpace } from "../context/MemSpaceContext";
import { useToast } from "../context/ToastContext";
import { journalsAPI, videoJournalsAPI } from "../services/api";

export default function JournalsPage() {
  const navigate = useNavigate();
  const { resolvedActiveMemSpaceId } = useMemSpace();
  const { success, warning, error: toastError } = useToast();

  const [journals, setJournals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all"); // "all" | "ready" | "generating" | "failed"
  const [selectedVideo, setSelectedVideo] = useState(null); // For video viewing modal
  const [deletingId, setDeletingId] = useState(null);
  const [fetchError, setFetchError] = useState(null);

  const fetchJournals = useCallback(async () => {
    if (!resolvedActiveMemSpaceId) return;
    try {
      setLoading(true);
      setFetchError(null);
      const res = await journalsAPI.list(resolvedActiveMemSpaceId);
      const list = Array.isArray(res) ? res : res?.journals || [];
      setJournals(list);
    } catch (err) {
      console.error("[Journals UI] Fetch error:", err);
      setFetchError(err.message || "Failed to load journals. Please check your connection and try again.");
      toastError(err.message || "Failed to load journals");
    } finally {
      setLoading(false);
    }
  }, [resolvedActiveMemSpaceId, toastError]);

  useEffect(() => {
    fetchJournals();
  }, [fetchJournals]);

  // Auto-poll generating tasks to check if they completed (with 5-minute safety timeout)
  useEffect(() => {
    const generatingJournals = journals.filter(
      (j) => (j.status === "generating" || j.status === "queued") && j.output?.taskId
    );

    if (generatingJournals.length === 0) return;

    let pollCount = 0;
    const MAX_POLLS = 50; // 50 * 6s = 300s (5 minutes)

    const interval = setInterval(async () => {
      pollCount++;
      if (pollCount > MAX_POLLS) {
        clearInterval(interval);
        return;
      }

      let changed = false;
      for (const j of generatingJournals) {
        try {
          const statusRes = await videoJournalsAPI.getStatus(j.output.taskId);
          if (
            statusRes.status === "completed" ||
            statusRes.status === "insufficient_data" ||
            statusRes.status === "failed"
          ) {
            changed = true;
          }
        } catch {
          // ignore transient poll error
        }
      }
      if (changed) {
        fetchJournals();
      }
    }, 6000);

    return () => clearInterval(interval);
  }, [journals, fetchJournals]);

  const handleDeleteJournal = async (journalId, e) => {
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to delete this journal? Source memories will not be deleted.")) {
      return;
    }
    try {
      setDeletingId(journalId);
      await journalsAPI.delete(journalId);
      setJournals((prev) => prev.filter((j) => j._id !== journalId));
      success("Journal deleted successfully");
    } catch (err) {
      toastError(err.message || "Failed to delete journal");
    } finally {
      setDeletingId(null);
    }
  };

  const handleCardClick = (journal) => {
    if (journal.status === "ready" && journal.output?.url) {
      setSelectedVideo(journal);
    } else if (journal.status === "failed") {
      warning("This video journal could not be rendered due to insufficient matching images.");
    } else if (journal.status === "generating" || journal.status === "queued") {
      warning("This journal is currently being assembled in the background.");
    }
  };

  const filteredJournals = journals.filter((j) => {
    if (statusFilter === "all") return true;
    if (statusFilter === "ready") return j.status === "ready";
    if (statusFilter === "generating") return j.status === "generating" || j.status === "queued";
    if (statusFilter === "failed") return j.status === "failed";
    return true;
  });

  return (
    <AppLayout
      title="Journals"
      subtitle="AI-GENERATED MEMORY REELS & VIDEO JOURNALS"
      className="journals-page-layout"
    >
      <div style={{ width: "100%", maxWidth: "1280px", margin: "0 auto", padding: "0 0 80px", boxSizing: "border-box", minWidth: 0 }}>

        {/* ── Top Action & Filter Bar ── */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "16px", marginBottom: "28px", width: "100%", boxSizing: "border-box" }}>
          <div style={{ display: "flex", gap: "8px", background: "var(--bg-card)", padding: "4px", borderRadius: "12px", border: "1px solid var(--border-color)", overflowX: "auto", maxWidth: "100%", minWidth: 0, scrollbarWidth: "none", boxSizing: "border-box" }}>
            {[
              { id: "all", label: `All (${journals.length})` },
              { id: "ready", label: `Ready (${journals.filter((j) => j.status === "ready").length})` },
              { id: "generating", label: `Generating (${journals.filter((j) => j.status === "generating" || j.status === "queued").length})` },
              { id: "failed", label: `Failed (${journals.filter((j) => j.status === "failed").length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                style={{
                  padding: "8px 16px",
                  borderRadius: "8px",
                  fontSize: "0.85rem",
                  fontWeight: statusFilter === tab.id ? "600" : "500",
                  color: statusFilter === tab.id ? "var(--accent-primary)" : "var(--text-secondary)",
                  background: statusFilter === tab.id ? "var(--accent-transparent)" : "transparent",
                  border: statusFilter === tab.id ? "1px solid var(--accent-border)" : "1px solid transparent",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  whiteSpace: "nowrap",
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", minWidth: 0 }}>
            <button
              onClick={fetchJournals}
              aria-label="Refresh"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "8px 14px",
                borderRadius: "10px",
                background: "var(--bg-card)",
                border: "1px solid var(--border-color)",
                color: "var(--text-secondary)",
                fontSize: "0.85rem",
                cursor: "pointer",
              }}
            >
              <RefreshCw size={15} /> Refresh
            </button>
            <button
              onClick={() => navigate("/ask-memoryweaver")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "8px 18px",
                borderRadius: "10px",
                background: "var(--accent-gradient)",
                color: "#ffffff",
                border: "none",
                fontSize: "0.88rem",
                fontWeight: "600",
                cursor: "pointer",
                boxShadow: "0 2px 8px rgba(124, 58, 237, 0.25)",
              }}
            >
              <Sparkles size={16} /> Create with Ask
            </button>
          </div>
        </div>

        {/* ── Content Grid / Loading / Error / Empty ── */}
        {loading ? (
          <div style={{ padding: "80px 0", textAlign: "center", color: "var(--text-muted)" }}>
            <Loader2 size={32} className="spin" style={{ margin: "0 auto 12px", color: "var(--accent-primary)" }} />
            <p style={{ fontSize: "0.95rem" }}>Loading journals...</p>
          </div>
        ) : fetchError ? (
          <div
            style={{
              padding: "56px 24px",
              textAlign: "center",
              background: "var(--bg-card)",
              borderRadius: "16px",
              border: "1px solid var(--border-color)",
              maxWidth: "560px",
              margin: "40px auto",
            }}
          >
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "50%",
                background: "rgba(239, 68, 68, 0.12)",
                color: "var(--color-danger, #ef4444)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto 16px",
              }}
            >
              <AlertCircle size={28} />
            </div>
            <h3 style={{ fontSize: "1.15rem", fontWeight: "600", color: "var(--text-primary)", marginBottom: "8px" }}>
              Unable to Load Journals
            </h3>
            <p style={{ fontSize: "0.9rem", color: "var(--text-secondary)", lineHeight: "1.5", marginBottom: "20px" }}>
              {fetchError}
            </p>
            <button
              onClick={fetchJournals}
              className="primary-button"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "10px 22px",
                borderRadius: "10px",
                background: "var(--accent-gradient)",
                color: "#ffffff",
                border: "none",
                fontWeight: "600",
                cursor: "pointer",
              }}
            >
              <RefreshCw size={15} /> Try Again
            </button>
          </div>
        ) : filteredJournals.length === 0 ? (
          <div
            style={{
              padding: "64px 24px",
              textAlign: "center",
              background: "var(--bg-card)",
              borderRadius: "16px",
              border: "1px dashed var(--border-color)",
              maxWidth: "560px",
              width: "100%",
              boxSizing: "border-box",
              margin: "40px auto",
            }}
          >
            <div
              style={{
                width: "60px",
                height: "60px",
                borderRadius: "50%",
                background: "var(--accent-transparent)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto 18px",
                color: "var(--accent-primary)",
              }}
            >
              <Film size={28} />
            </div>
            <h3 style={{ fontSize: "1.15rem", fontWeight: "600", color: "var(--text-primary)", marginBottom: "8px" }}>
              {statusFilter === "all" ? "No journals yet" : `No ${statusFilter} journals`}
            </h3>
            <p style={{ fontSize: "0.9rem", color: "var(--text-secondary)", lineHeight: "1.5", marginBottom: "24px" }}>
              {statusFilter === "all"
                ? "Video journals transform your photos and moments into cinematic stories. Ask MemoryWeaver to create one or select memories to begin."
                : `You don't have any journals in '${statusFilter}' state right now.`}
            </p>
            {statusFilter === "all" && (
              <button
                onClick={() => navigate("/ask-memoryweaver")}
                style={{
                  padding: "10px 20px",
                  borderRadius: "10px",
                  background: "var(--accent-gradient)",
                  color: "#ffffff",
                  border: "none",
                  fontWeight: "600",
                  cursor: "pointer",
                }}
              >
                Go to Ask MemoryWeaver
              </button>
            )}
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 280px), 1fr))",
              gap: "24px",
              width: "100%",
            }}
          >
            {filteredJournals.map((journal) => {
              const isReady = journal.status === "ready";
              const isGenerating = journal.status === "generating" || journal.status === "queued";
              const isFailed = journal.status === "failed";
              const dateStr = journal.createdAt
                ? new Date(journal.createdAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })
                : "Recent";

              return (
                <div
                  key={journal._id}
                  onClick={() => handleCardClick(journal)}
                  style={{
                    background: "var(--bg-card)",
                    borderRadius: "16px",
                    border: "1px solid var(--border-color)",
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                    cursor: isReady ? "pointer" : "default",
                    transition: "transform 0.2s ease, box-shadow 0.2s ease",
                    boxShadow: "var(--shadow-sm)",
                    position: "relative",
                    minWidth: 0,
                    boxSizing: "border-box",
                  }}
                  onMouseEnter={(e) => {
                    if (isReady) {
                      e.currentTarget.style.transform = "translateY(-3px)";
                      e.currentTarget.style.boxShadow = "var(--shadow-md)";
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (isReady) {
                      e.currentTarget.style.transform = "translateY(0)";
                      e.currentTarget.style.boxShadow = "var(--shadow-sm)";
                    }
                  }}
                >
                  {/* ── Card Cover / Thumbnail ── */}
                  <div
                    style={{
                      height: "190px",
                      background: "linear-gradient(135deg, rgba(124,58,237,0.15) 0%, rgba(20,20,30,0.85) 100%)",
                      position: "relative",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      overflow: "hidden",
                    }}
                  >
                    {journal.coverUrl ? (
                      <img
                        src={journal.coverUrl}
                        alt={journal.title}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          filter: isGenerating ? "blur(3px) brightness(0.7)" : "none",
                        }}
                      />
                    ) : (
                      <div style={{ color: "rgba(255,255,255,0.4)" }}>
                        <Film size={48} strokeWidth={1.5} />
                      </div>
                    )}

                    {/* Ready Play Icon Overlay */}
                    {isReady && (
                      <div
                        style={{
                          position: "absolute",
                          width: "52px",
                          height: "52px",
                          borderRadius: "50%",
                          background: "rgba(0,0,0,0.55)",
                          backdropFilter: "blur(6px)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "#ffffff",
                          border: "2px solid rgba(255,255,255,0.3)",
                        }}
                      >
                        <Play size={24} fill="#ffffff" style={{ marginLeft: "3px" }} />
                      </div>
                    )}

                    {/* Generating Animated Spinner Overlay */}
                    {isGenerating && (
                      <div
                        style={{
                          position: "absolute",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: "8px",
                          color: "#ffffff",
                          padding: "10px 16px",
                          borderRadius: "12px",
                          background: "rgba(0,0,0,0.65)",
                          backdropFilter: "blur(4px)",
                        }}
                      >
                        <Loader2 size={24} className="spin" style={{ color: "#a78bfa" }} />
                        <span style={{ fontSize: "0.8rem", fontWeight: "600" }}>Rendering Video...</span>
                      </div>
                    )}

                    {/* Duration badge */}
                    {journal.output?.duration && (
                      <div
                        style={{
                          position: "absolute",
                          bottom: "10px",
                          right: "10px",
                          background: "rgba(0,0,0,0.75)",
                          color: "#ffffff",
                          fontSize: "0.72rem",
                          fontWeight: "600",
                          padding: "3px 8px",
                          borderRadius: "6px",
                          display: "flex",
                          alignItems: "center",
                          gap: "4px",
                        }}
                      >
                        <Clock size={11} /> {journal.output.duration}s
                      </div>
                    )}

                    {/* Status Pill Badge */}
                    <div
                      style={{
                        position: "absolute",
                        top: "10px",
                        left: "10px",
                        padding: "4px 10px",
                        borderRadius: "20px",
                        fontSize: "0.72rem",
                        fontWeight: "700",
                        textTransform: "uppercase",
                        letterSpacing: "0.04em",
                        background: isReady
                          ? "rgba(16, 185, 129, 0.9)"
                          : isGenerating
                          ? "rgba(124, 58, 237, 0.9)"
                          : "rgba(239, 68, 68, 0.9)",
                        color: "#ffffff",
                        boxShadow: "0 2px 6px rgba(0,0,0,0.2)",
                      }}
                    >
                      {journal.status === "queued" ? "Queued" : journal.status}
                    </div>
                  </div>

                  {/* ── Card Content ── */}
                  <div style={{ padding: "16px", flex: 1, display: "flex", flexDirection: "column" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px", marginBottom: "6px" }}>
                      <h4
                        style={{
                          fontSize: "1rem",
                          fontWeight: "600",
                          color: "var(--text-primary)",
                          margin: 0,
                          lineHeight: "1.35",
                          flex: 1,
                        }}
                      >
                        {journal.title}
                      </h4>
                      <button
                        onClick={(e) => handleDeleteJournal(journal._id, e)}
                        disabled={deletingId === journal._id}
                        title="Delete journal"
                        aria-label="Delete journal"
                        style={{
                          background: "transparent",
                          border: "none",
                          color: "var(--text-muted)",
                          cursor: "pointer",
                          padding: "4px",
                          borderRadius: "6px",
                          display: "flex",
                          alignItems: "center",
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.color = "#ef4444")}
                        onMouseLeave={(e) => (e.currentTarget.style.color = "var(--text-muted)")}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>

                    {journal.description && (
                      <p
                        style={{
                          fontSize: "0.82rem",
                          color: "var(--text-secondary)",
                          margin: "0 0 12px 0",
                          lineHeight: "1.4",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                        }}
                      >
                        {journal.description}
                      </p>
                    )}

                    {/* Metadata Badges */}
                    <div
                      style={{
                        marginTop: "auto",
                        paddingTop: "12px",
                        borderTop: "1px solid var(--border-color)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        fontSize: "0.76rem",
                        color: "var(--text-muted)",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                        <Calendar size={13} />
                        <span>{dateStr}</span>
                      </div>

                      {journal.memoryCount > 0 && (
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "4px",
                            background: "var(--bg-tertiary)",
                            padding: "3px 8px",
                            borderRadius: "6px",
                            fontWeight: "500",
                          }}
                        >
                          <Layers size={12} />
                          <span>{journal.memoryCount} {journal.memoryCount === 1 ? "memory" : "memories"}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

      </div>

      {/* ── Ready Video Player Lightbox / Modal ── */}
      {selectedVideo && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(0,0,0,0.85)",
            backdropFilter: "blur(6px)",
            zIndex: 9999,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
          }}
          onClick={() => setSelectedVideo(null)}
        >
          <div
            style={{
              position: "relative",
              maxWidth: "880px",
              width: "100%",
              background: "#0a0a12",
              borderRadius: "16px",
              overflow: "hidden",
              boxShadow: "0 25px 60px rgba(0,0,0,0.5)",
              border: "1px solid rgba(255,255,255,0.1)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "16px 20px",
                borderBottom: "1px solid rgba(255,255,255,0.1)",
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: "1.1rem", color: "#ffffff", fontWeight: "600" }}>
                  {selectedVideo.title}
                </h3>
                <span style={{ fontSize: "0.8rem", color: "rgba(255,255,255,0.6)" }}>
                  {selectedVideo.memoryCount || selectedVideo.memoryIds?.length || 0} source memories • {selectedVideo.output?.style || "nostalgic"} style
                </span>
              </div>
              <button
                onClick={() => setSelectedVideo(null)}
                style={{
                  background: "rgba(255,255,255,0.1)",
                  border: "none",
                  borderRadius: "50%",
                  width: "34px",
                  height: "34px",
                  color: "#ffffff",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Video Player (uses existing browser & video-journal stream endpoint) */}
            <div style={{ background: "#000000", width: "100%", display: "flex", justifyContent: "center" }}>
              <video
                key={selectedVideo.output.url}
                src={selectedVideo.output.url}
                controls
                autoPlay
                style={{ width: "100%", maxHeight: "560px", display: "block" }}
              />
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
