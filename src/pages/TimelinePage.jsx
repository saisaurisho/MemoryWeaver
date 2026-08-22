import { useState, useEffect } from "react";
import { ArrowRight, Camera, MapPin } from "lucide-react";
import { useNavigate } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout";
import { useMemSpace } from "../context/MemSpaceContext";
import { memoriesAPI } from "../services/api";

function TimelinePage() {
  const navigate = useNavigate();
  const { filterMemory, activeMemSpaceId, activeMemSpace } = useMemSpace();
  const [selectedYear, setSelectedYear] = useState("All");
  const [memories, setMemories] = useState([]);

  const years = ["All", "2026", "2025"];

  useEffect(() => {
    const fetchMemories = async () => {
      if (!activeMemSpaceId) {
        setMemories([]);
        return;
      }

      try {
        const data = await memoriesAPI.list(activeMemSpaceId);
        // Normalize _id to id
        setMemories(data.map((m) => ({ ...m, id: m._id })));
      } catch (err) {
        console.error("Failed to fetch memories for timeline", err);
        setMemories([]);
      }
    };
    fetchMemories();
  }, [activeMemSpaceId]);

  const filteredMemories = memories
    .filter(filterMemory)
    .filter((m) => {
      if (selectedYear === "All") return true;
      return m.dateFormatted && m.dateFormatted.includes(selectedYear);
    });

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
      {filteredMemories.length === 0 ? (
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
      <div className="timeline-stream-container" style={{ display: "flex", flexDirection: "column", gap: "35px", marginTop: "10px" }}>
        {filteredMemories.map((memory, index) => (
          <div key={memory.id} className="stream-node" style={{ display: "flex", gap: "30px", position: "relative" }}>
            
            {/* Organic Curved Connection Axis */}

            <div className="stream-axis" style={{ position: "relative", width: "40px", display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div className="stream-dot" style={{
                width: "36px",
                height: "36px",
                borderRadius: "50%",
                background: "var(--bg-card)",
                border: "2px solid var(--accent-primary)",
                color: "var(--accent-primary)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: "bold",
                zIndex: 2,
                boxShadow: "0 4px 10px rgba(0,0,0,0.05)"
              }}>
                ✦
              </div>

              {index < filteredMemories.length - 1 && (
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
                    d={`M 60,0 C 60,110 ${index % 2 === 0 ? "110" : "10"},110 60,220`}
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
              <div className="timeline-event-card" style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-color)",
                borderRadius: "20px",
                padding: "24px",
                boxShadow: "0 12px 30px rgba(0,0,0,0.03)",
                display: "flex",
                gap: "24px"
              }}>
                {memory.coverImage && (
                  <img
                    src={memory.coverImage}
                    alt={memory.title}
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
                      <h4 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.4rem", color: "var(--text-primary)", fontWeight: "400" }}>{memory.title}</h4>
                      <span style={{ fontSize: "0.8rem", color: "var(--accent-primary)", fontWeight: "700", fontFamily: "Manrope, sans-serif" }}>{memory.dateFormatted}</span>
                    </div>
                    <button
                      onClick={() => navigate(`/memory/${memory.id}`)}
                      className="circle-arrow-button"
                      style={{
                        width: "36px",
                        height: "36px",
                        borderRadius: "50%",
                        border: "1px solid var(--border-color)",
                        background: "var(--bg-tertiary)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                        transition: "all 0.2s"
                      }}
                    >
                      <ArrowRight size={16} strokeWidth={2} />
                    </button>
                  </div>
                  
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.92rem", lineHeight: "1.5", marginBottom: "15px" }}>{memory.description}</p>
                  
                  <div style={{ display: "flex", gap: "20px", flexWrap: "wrap" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.8rem", color: "var(--text-muted)", fontFamily: "Manrope, sans-serif" }}>
                      <Camera size={14} /> {memory.mediaCount} assets
                    </span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.8rem", color: "var(--text-muted)", fontFamily: "Manrope, sans-serif" }}>
                      <MapPin size={14} /> {memory.location}
                    </span>
                  </div>
                </div>
              </div>

              {/* Day-by-Day Subtimeline Items */}
              {memory.timeline && memory.timeline.length > 0 && (
                <div className="sub-timeline-list" style={{ paddingLeft: "15px", display: "flex", flexDirection: "column", gap: "10px" }}>
                  {memory.timeline.map((item, idx) => (
                    <div key={idx} style={{ display: "flex", gap: "12px", alignItems: "center", textAlign: "left" }}>
                      <span style={{ fontSize: "0.8rem", fontWeight: "700", color: "var(--accent-primary)", whiteSpace: "nowrap" }}>{item.time || "Event"}</span>
                      <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: "var(--accent-primary)" }}></div>
                      <span style={{ fontSize: "0.85rem", fontWeight: "600", color: "var(--text-primary)" }}>{item.title}</span>
                      <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>— {item.location}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
        ))}
      </div>
      )}
    </AppLayout>
  );
}

export default TimelinePage;

