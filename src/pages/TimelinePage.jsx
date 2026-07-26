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
      <div className="timeline-year-selector">
        <span className="year-label">Select Year:</span>
        <div className="year-tabs">
          {years.map((y) => (
            <button
              key={y}
              className={`year-tab ${selectedYear === y ? "active" : ""}`}
              onClick={() => setSelectedYear(y)}
            >
              {y}
            </button>
          ))}
        </div>
      </div>

      {/* CHRONOLOGICAL TIMELINE STREAM */}
      <div className="timeline-stream-container">
        {filteredMemories.map((memory, index) => (
          <div key={memory.id} className="stream-node">
            <div className="stream-axis">
              <div className="stream-dot">◈</div>
              <div className="stream-line"></div>
            </div>

            <div className="stream-card" onClick={() => navigate(`/memories/${memory.id}`)}>
              <div className="stream-card-media">
                <img src={memory.coverImage} alt={memory.title} />
                <span className="stream-media-count">📸 {memory.mediaCount} Assets</span>
              </div>

              <div className="stream-card-content">
                <span className="stream-date">📅 {memory.dateFormatted} • 📍 {memory.location}</span>
                <h3>{memory.title}</h3>
                <p>{memory.description}</p>

                <div className="stream-footer">
                  <div className="sources-pills">
                    {memory.sources?.map((s, idx) => (
                      <span key={idx} className="tiny-pill">
                        {s.name}
                      </span>
                    ))}
                  </div>

                  <span className="view-detail-link">Explore Timeline Day-by-Day →</span>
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
