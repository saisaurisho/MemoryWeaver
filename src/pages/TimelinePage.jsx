import { useState, useEffect, useMemo, useCallback } from "react";
import { Camera, MapPin, Loader2, AlertCircle, RefreshCw } from "lucide-react";
import { useNavigate } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout";
import { useMemSpace } from "../context/MemSpaceContext";
import { memoriesAPI } from "../services/api";
import { isMemoryReady, getBestMemoryDate, formatMemoryDate, formatTimelineTime } from "../utils/media";

function TimelinePage() {
  const navigate = useNavigate();
  const { filterMemory, activeMemSpaceId, activeMemSpace } = useMemSpace();
  const [selectedYear, setSelectedYear] = useState("All");
  const [memories, setMemories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchMemories = useCallback(async () => {
    if (!activeMemSpaceId) {
      setMemories([]);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const data = await memoriesAPI.list(activeMemSpaceId);
      // Normalize _id to id
      setMemories(data.map((m) => ({ ...m, id: m._id })));
    } catch (err) {
      console.error("Failed to fetch memories for timeline", err);
      setMemories([]);
      setError(err?.message || "Failed to load timeline memories. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [activeMemSpaceId]);

  useEffect(() => {
    fetchMemories();
  }, [fetchMemories]);

  const timelineNodes = useMemo(() => {
    const readyMemories = memories.filter(isMemoryReady);
    const nodes = [];

    readyMemories.forEach((m) => {
      const bestDate = getBestMemoryDate(m) || new Date(m.createdAt || 0);

      // A. Main Memory Timeline Entry
      nodes.push({
        id: `memory-${m.id || m._id}`,
        type: "memory",
        date: bestDate,
        memory: m,
        title: m.title,
        description: m.description,
        coverImage: m.coverImage,
        mediaCount: m.mediaCount || m.media?.length || 0,
        location: m.location,
        dateFormatted: m.dateFormatted || formatMemoryDate(bestDate),
      });

      // B. Subtimeline Activity Entries (skipping Uploaded Media which is redundant with the main entry)
      if (m.timeline && m.timeline.length > 0) {
        m.timeline.forEach((evt) => {
          if (evt.title === "Uploaded Media") return;

          let eventDate = bestDate;
          if (evt.addedAt) {
            const parsed = new Date(evt.addedAt);
            if (!isNaN(parsed.getTime())) eventDate = parsed;
          } else if (evt.date) {
            const parsed = new Date(evt.date);
            if (!isNaN(parsed.getTime())) eventDate = parsed;
          }

          nodes.push({
            id: `event-${m.id || m._id}-${evt.id || evt._id || Math.random()}`,
            type: "event",
            date: eventDate,
            memory: m,
            title: evt.title,
            description: evt.description,
            coverImage: evt.media?.[0]?.url || m.coverImage,
            mediaCount: evt.media?.length || 0,
            location: evt.location || m.location,
            dateFormatted: evt.date || formatMemoryDate(eventDate),
            time: evt.time,
          });
        });
      }
    });

    // Sort chronologically (newest first)
    return nodes.sort((a, b) => b.date - a.date);
  }, [memories]);

  // Compute years dynamically from nodes
  const years = useMemo(() => {
    const list = ["All"];
    timelineNodes.forEach((node) => {
      if (filterMemory(node.memory)) {
        const yr = node.date.getFullYear().toString();
        if (!list.includes(yr)) {
          list.push(yr);
        }
      }
    });
    // Sort years descending, keeping 'All' at front
    const numericYears = list.filter(y => y !== "All").sort((a, b) => b - a);
    return ["All", ...numericYears];
  }, [timelineNodes, filterMemory]);

  const filteredNodes = useMemo(() => {
    return timelineNodes
      .filter((node) => filterMemory(node.memory))
      .filter((node) => {
        if (selectedYear === "All") return true;
        return node.date.getFullYear().toString() === selectedYear;
      });
  }, [timelineNodes, filterMemory, selectedYear]);

  // Group by day helper for timeline rendering
  const groupedTimeline = useMemo(() => {
    const groups = [];
    let currentGroup = null;

    filteredNodes.forEach((node) => {
      const dateStr = formatMemoryDate(node.date);
      if (!currentGroup || currentGroup.dateStr !== dateStr) {
        currentGroup = {
          dateStr,
          bestDate: node.date,
          nodes: []
        };
        groups.push(currentGroup);
      }
      currentGroup.nodes.push(node);
    });
    return groups;
  }, [filteredNodes]);

  const formatRelativeDateHeader = (date) => {
    if (!date) return "DATE UNAVAILABLE";
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const compareDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());

    if (compareDate.getTime() === today.getTime()) {
      return "TODAY";
    } else if (compareDate.getTime() === yesterday.getTime()) {
      return "YESTERDAY";
    } else {
      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      }).toUpperCase();
    }
  };

  return (
    <AppLayout title="Chronological Timeline" subtitle="TEMPORAL MEMORY GRAPH">
      {/* YEAR NAVIGATOR */}
      <div className="timeline-year-selector" style={{
        display: "flex",
        alignItems: "center",
        gap: "16px",
        background: "var(--bg-card)",
        padding: "14px 20px",
        borderRadius: "14px",
        border: "1px solid var(--border-color)",
        marginBottom: "30px",
        boxShadow: "0 8px 30px rgba(0,0,0,0.02)"
      }}>
        <span className="year-label" style={{ fontFamily: "Manrope, sans-serif", fontWeight: "700", fontSize: "0.85rem", color: "var(--text-secondary)" }}>Select Year:</span>
        <div className="year-tabs" style={{ display: "flex", gap: "8px" }}>
          {years.map((y) => (
            <button
              key={y}
              className={`year-tab ${selectedYear === y ? "active" : ""}`}
              onClick={() => setSelectedYear(y)}
              style={{
                background: selectedYear === y ? "var(--accent-primary)" : "transparent",
                border: "1px solid var(--border-color)",
                color: selectedYear === y ? "#ffffff" : "var(--text-secondary)",
                padding: "6px 16px",
                borderRadius: "10px",
                fontSize: "0.82rem",
                fontWeight: "600",
                cursor: "pointer",
                transition: "all 0.2s"
              }}
            >
              {y}
            </button>
          ))}
        </div>
      </div>

      {/* CHRONOLOGICAL TIMELINE STREAM */}
      {isLoading ? (
        <div style={{ textAlign: "center", padding: "80px 24px", color: "var(--text-muted)" }}>
          <Loader2 size={32} className="spin" style={{ margin: "0 auto 12px", color: "var(--accent-primary)" }} />
          <p style={{ fontSize: "0.95rem" }}>Assembling your timeline...</p>
        </div>
      ) : error ? (
        <div style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          borderRadius: "20px",
          padding: "48px 32px",
          textAlign: "center",
          maxWidth: "560px",
          margin: "0 auto 40px",
        }}>
          <div style={{
            width: "56px",
            height: "56px",
            borderRadius: "50%",
            background: "rgba(239, 68, 68, 0.12)",
            color: "var(--color-danger, #ef4444)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 16px",
          }}>
            <AlertCircle size={28} />
          </div>
          <h3 style={{ fontSize: "1.1rem", fontWeight: "600", color: "var(--text-primary)", margin: "0 0 8px" }}>
            Unable to Load Timeline
          </h3>
          <p style={{ fontSize: "0.9rem", color: "var(--text-secondary)", margin: "0 0 20px" }}>
            {error}
          </p>
          <button
            onClick={fetchMemories}
            className="primary-button"
            style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}
          >
            <RefreshCw size={15} /> Try Again
          </button>
        </div>
      ) : filteredNodes.length === 0 ? (
        <div className="timeline-empty-state" style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          borderRadius: "20px",
          padding: "48px 32px",
          boxShadow: "0 12px 30px rgba(0,0,0,0.03)"
        }}>
          <div className="empty-state-container">
            <div className="empty-state-icon-ring">
              <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>
            <h3 className="empty-state-title">
              {selectedYear === "All"
                ? `No memories in ${activeMemSpace?.name || "this MemSpace"} yet`
                : `No memories found for ${selectedYear}`
              }
            </h3>
            <p className="empty-state-body">
              {selectedYear === "All"
                ? "Start adding memories to see them arranged chronologically here. Each memory becomes a milestone in your personal story."
                : `No memories found for ${selectedYear}. Try selecting a different year or add a memory dated in ${selectedYear}.`}
            </p>
            <div className="empty-state-actions">
              {selectedYear !== "All" && (
                <button
                  className="secondary-button compact"
                  onClick={() => setSelectedYear("All")}
                >
                  View All Years
                </button>
              )}
              <button
                className="primary-button compact"
                onClick={() => navigate("/memories")}
              >
                Go to Memories
              </button>
            </div>
          </div>
        </div>
      ) : (
      <div className="timeline-groups-container" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
        {groupedTimeline.map((group) => (
          <div key={group.dateStr} style={{ display: "flex", flexDirection: "column" }}>
            {/* Group Header */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "16px",
                margin: "32px 0 20px 0",
              }}
            >
              <div
                style={{
                  fontSize: "0.85rem",
                  fontWeight: "800",
                  color: "var(--accent-primary)",
                  letterSpacing: "1.5px",
                  textTransform: "uppercase",
                  fontFamily: "Manrope, sans-serif",
                }}
              >
                {formatRelativeDateHeader(group.bestDate)}
              </div>
              <div style={{ flex: 1, height: "1px", background: "var(--border-color-subtle, rgba(255,255,255,0.06))" }} />
            </div>

            {/* Group Timeline Nodes */}
            <div className="timeline-stream-container" style={{ display: "flex", flexDirection: "column", gap: "35px", marginTop: "10px" }}>
              {group.nodes.map((node) => {
                const absoluteIndex = filteredNodes.findIndex(n => n.id === node.id);
                const isLast = absoluteIndex === filteredNodes.length - 1;
                return (
                  <div key={node.id} className="stream-node" style={{ display: "flex", gap: "30px", position: "relative" }}>
                    
                    {/* Connection Axis */}
                    <div className="stream-axis" style={{ position: "relative", width: "40px", display: "flex", flexDirection: "column", alignItems: "center" }}>
                      <div className="stream-dot" style={{
                        width: "36px",
                        height: "36px",
                        borderRadius: "50%",
                        background: "var(--bg-card)",
                        border: `2px solid ${node.type === "memory" ? "var(--accent-primary)" : "#22c55e"}`,
                        color: node.type === "memory" ? "var(--accent-primary)" : "#22c55e",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: "bold",
                        zIndex: 2,
                        boxShadow: "0 4px 10px rgba(0,0,0,0.05)",
                        fontSize: "1.1rem"
                      }}>
                        {node.type === "memory" ? "✦" : "✚"}
                      </div>

                      {!isLast && (
                        <svg style={{
                          position: "absolute",
                          top: "36px",
                          left: "50%",
                          width: "120px",
                          height: "220px",
                          transform: "translateX(-50%)",
                          overflow: "visible",
                          zIndex: 1,
                          pointerEvents: "none"
                        }}>
                          <path
                            d={`M 60,0 C 60,110 ${absoluteIndex % 2 === 0 ? "110" : "10"},110 60,220`}
                            fill="transparent"
                            stroke="var(--accent-transparent)"
                            strokeWidth="2"
                            strokeDasharray="4 4"
                          />
                        </svg>
                      )}
                    </div>

                    {/* Event Info Card */}
                    <div className="timeline-card-wrapper" style={{ flex: 1, display: "flex", flexDirection: "column", gap: "10px" }}>
                      <div 
                        className="timeline-event-card"
                        onClick={() => navigate(`/memories/${node.memory._id || node.memory.id}`)}
                        style={{
                          background: "var(--bg-card)",
                          border: "1px solid var(--border-color)",
                          borderRadius: "20px",
                          padding: "24px",
                          boxShadow: "0 12px 30px rgba(0,0,0,0.03)",
                          display: "flex",
                          gap: "24px",
                          cursor: "pointer",
                          transition: "all 0.2s ease"
                        }}
                        onMouseOver={(e) => {
                          e.currentTarget.style.borderColor = node.type === "memory" ? "var(--accent-primary)" : "#22c55e";
                          e.currentTarget.style.transform = "translateY(-2px)";
                        }}
                        onMouseOut={(e) => {
                          e.currentTarget.style.borderColor = "var(--border-color)";
                          e.currentTarget.style.transform = "translateY(0)";
                        }}
                      >
                        {node.coverImage && (
                          <img
                            src={node.coverImage}
                            alt={node.title}
                            style={{
                              width: "140px",
                              height: "140px",
                              borderRadius: "14px",
                              objectFit: "cover",
                              flexShrink: 0
                            }}
                          />
                        )}
                        
                        <div style={{ flex: 1, textAlign: "left" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "8px" }}>
                            <div>
                              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                                <span style={{ 
                                  fontSize: "0.75rem", 
                                  fontWeight: "700", 
                                  textTransform: "uppercase", 
                                  background: node.type === "memory" ? "var(--accent-transparent)" : "rgba(34, 197, 94, 0.1)", 
                                  color: node.type === "memory" ? "var(--accent-primary)" : "#22c55e",
                                  padding: "2px 8px",
                                  borderRadius: "12px",
                                  letterSpacing: "0.5px"
                                }}>
                                  {node.type === "memory" ? "Memory" : "Added Media"}
                                </span>
                                {node.time && (
                                  <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: "600" }}>
                                    {formatTimelineTime(node.time)}
                                  </span>
                                )}
                              </div>
                              <h4 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.4rem", color: "var(--text-primary)", fontWeight: "400", margin: "4px 0 0 0" }}>
                                {node.title}
                              </h4>
                              {node.type === "event" && (
                                <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: "500", marginTop: "2px" }}>
                                  In: <strong style={{ color: "var(--text-secondary)" }}>{node.memory.title}</strong>
                                </div>
                              )}
                            </div>
                          </div>
                          
                          <p style={{ color: "var(--text-secondary)", fontSize: "0.92rem", lineHeight: "1.5", marginBottom: "15px", marginTop: "4px" }}>
                            {node.description}
                          </p>
                          
                          <div style={{ display: "flex", gap: "20px", flexWrap: "wrap" }}>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.8rem", color: "var(--text-muted)", fontFamily: "Manrope, sans-serif" }}>
                              <Camera size={14} /> {node.mediaCount} items
                            </span>
                            {node.location && (
                              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.8rem", color: "var(--text-muted)", fontFamily: "Manrope, sans-serif" }}>
                                <MapPin size={14} /> {node.location}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      )}
    </AppLayout>
  );
}

export default TimelinePage;

