import { useState } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout";
import { MOCK_MEMORIES } from "../data/memoriesData";
import { useMemSpace } from "../context/MemSpaceContext";

function TimelinePage() {
  const navigate = useNavigate();
  const { filterMemory, activeMemSpace } = useMemSpace();
  const [selectedYear, setSelectedYear] = useState("All");

  const years = ["All", "2026", "2025"];

  const getInitialMemories = () => {
    const stored = localStorage.getItem("custom_memories");
    const customList = stored ? JSON.parse(stored) : [];
    return [...customList, ...MOCK_MEMORIES];
  };

  const filteredMemories = getInitialMemories()
    .filter(filterMemory)
    .filter((m) => {
      if (selectedYear === "All") return true;
      return m.dateFormatted.includes(selectedYear);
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
                    d={index % 2 === 0 ? "M 0,0 Q 45,90 0,180" : "M 0,0 Q -45,90 0,180"}
                    fill="none"
                    stroke="var(--accent-secondary)"
                    strokeWidth="2.5"
                    strokeDasharray="4, 4"
                    strokeOpacity="0.8"
                  />
                  <path
                    d={index % 2 === 0 ? "M 0,0 Q 45,90 0,180" : "M 0,0 Q -45,90 0,180"}
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeWidth="1.5"
                    strokeOpacity="0.4"
                  />
                </svg>
              )}
            </div>

            <div className="stream-card" onClick={() => navigate(`/memories/${memory.id}`)} style={{
              flex: 1,
              background: "var(--bg-card)",
              border: "1px solid rgba(255,255,255,0.6)",
              borderRadius: "20px",
              boxShadow: "0 12px 35px rgba(0,0,0,0.04)",
              overflow: "hidden",
              display: "flex",
              cursor: "pointer",
              transition: "transform 0.25s ease, border-color 0.25s ease"
            }}>
              <div className="stream-card-media" style={{ position: "relative", width: "220px", minHeight: "140px" }}>
                <img src={memory.coverImage} alt={memory.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                <span className="stream-media-count" style={{
                  position: "absolute",
                  bottom: "10px",
                  left: "10px",
                  background: "rgba(0,0,0,0.65)",
                  color: "#fff",
                  padding: "4px 8px",
                  borderRadius: "10px",
                  fontSize: "0.72rem",
                  fontWeight: "600",
                  fontFamily: "Manrope, sans-serif"
                }}>📸 {memory.mediaCount} Assets</span>
              </div>

              <div className="stream-card-content" style={{ padding: "20px", flex: 1, display: "flex", flexDirection: "column" }}>
                <span className="stream-date" style={{ color: "var(--accent-primary)", fontSize: "0.8rem", fontWeight: "700", marginBottom: "6px", fontFamily: "Manrope, sans-serif" }}>
                  📅 {memory.dateFormatted} • 📍 {memory.location}
                </span>
                <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.35rem", color: "var(--text-primary)", marginBottom: "8px", fontWeight: "400" }}>{memory.title}</h3>
                <p style={{ color: "var(--text-secondary)", fontSize: "0.93rem", lineHeight: "1.55", marginBottom: "16px" }}>{memory.description}</p>

                <div className="stream-footer" style={{ marginTop: "auto", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div className="sources-pills" style={{ display: "flex", gap: "6px" }}>
                    {memory.sources?.map((s, idx) => (
                      <span key={idx} className="tiny-pill" style={{
                        background: "var(--accent-transparent)",
                        color: "var(--accent-primary)",
                        border: "1px solid var(--accent-border)",
                        padding: "3px 8px",
                        borderRadius: "8px",
                        fontSize: "0.72rem",
                        fontWeight: "700",
                        fontFamily: "Manrope, sans-serif"
                      }}>
                        {s.name}
                      </span>
                    ))}
                  </div>

                  <span className="view-detail-link" style={{ color: "var(--accent-primary)", fontSize: "0.85rem", fontWeight: "700", fontFamily: "Manrope, sans-serif" }}>
                    Explore Timeline Day-by-Day →
                  </span>
                </div>
              </div>
            </div>

          </div>
        ))}
      </div>
    </AppLayout>
  );
}

export default TimelinePage;
