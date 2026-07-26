import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import SourceCard from "../components/memory/SourceCard";
import { MOCK_MEMORIES } from "../data/memoriesData";
import { MOCK_SOURCES } from "../data/sourcesData";

import { useMemSpace } from "../context/MemSpaceContext";

function DashboardPage() {
  const navigate = useNavigate();
  const { filterMemory, activeMemSpace } = useMemSpace();
  const [askQuery, setAskQuery] = useState("");

  const getInitialMemories = () => {
    const stored = localStorage.getItem("custom_memories");
    const customList = stored ? JSON.parse(stored) : [];
    return [...customList, ...MOCK_MEMORIES];
  };

  const allMemories = getInitialMemories();
  const memories = allMemories.filter(filterMemory);

  const handleAddMemory = (newMem) => {
    // Add logic handled in AppLayout / LocalStorage. Just refresh memories page
  };

  const handleAskSubmit = (e) => {
    e.preventDefault();
    if (!askQuery.trim()) return;
    navigate(`/ask?q=${encodeURIComponent(askQuery)}`);
  };

  return (
    <AppLayout title="Welcome back" subtitle={`MEMSPACE: ${activeMemSpace?.name?.toUpperCase()}`} onAddMemory={handleAddMemory}>
      {/* QUICK ASK HERO CARD */}
      <section className="dashboard-ask-banner">
        <div className="banner-content">
          <span className="sparkle-pill">✦ AI Multimodal Retrieval</span>
          <h2>Ask your memories anything</h2>
          <p>Retrieve moments using natural language, dates, locations, or friends tagged.</p>

          <form onSubmit={handleAskSubmit} className="banner-search-form">
            <span className="search-icon">⌕</span>
            <input
              type="text"
              placeholder="e.g., 'What did we do on the second day of the Goa trip?'"
              value={askQuery}
              onChange={(e) => setAskQuery(e.target.value)}
            />
            <button type="submit" className="primary-button compact">
              Ask Memory
            </button>
          </form>

          <div className="banner-chips">
            <span className="chip-label">Try asking:</span>
            <button onClick={() => navigate("/ask?q=second%20day%20in%20goa")}>
              "Second day in Goa"
            </button>
            <button onClick={() => navigate("/ask?q=happiest%20moment")}>
              "Happiest moment"
            </button>
            <button onClick={() => navigate("/ask?q=5%20of%20us")}>
              "Photo with 5 friends"
            </button>
          </div>
        </div>
      </section>



      {/* 2-COLUMN STATS & SOURCES ROW */}
      <section className="dashboard-content-grid" style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: "20px", marginBottom: "30px" }}>
        
        {/* LEFT COLUMN: 2x2 STAT BOXES */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "15px" }}>
          <div className="memory-stat-card clickable" onClick={() => navigate("/memories")} style={{ margin: 0, display: "flex", alignItems: "center", gap: "15px", padding: "20px" }}>
            <div className="stat-icon" style={{ fontSize: "24px" }}>◫</div>
            <div>
              <span style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)" }}>Memory Collections</span>
              <strong style={{ fontSize: "18px", color: "var(--text-primary)" }}>{memories.length} Events</strong>
            </div>
          </div>

          <div className="memory-stat-card clickable" onClick={() => navigate("/sources")} style={{ margin: 0, display: "flex", alignItems: "center", gap: "15px", padding: "20px" }}>
            <div className="stat-icon" style={{ fontSize: "24px" }}>⊕</div>
            <div>
              <span style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)" }}>Connected Sources</span>
              <strong style={{ fontSize: "18px", color: "var(--text-primary)" }}>4 Active</strong>
            </div>
          </div>

          <div className="memory-stat-card clickable" onClick={() => navigate("/people")} style={{ margin: 0, display: "flex", alignItems: "center", gap: "15px", padding: "20px" }}>
            <div className="stat-icon" style={{ fontSize: "24px" }}>👥</div>
            <div>
              <span style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)" }}>Recognized People</span>
              <strong style={{ fontSize: "18px", color: "var(--text-primary)" }}>6 Friends</strong>
            </div>
          </div>

          <div className="memory-stat-card clickable" onClick={() => navigate("/places")} style={{ margin: 0, display: "flex", alignItems: "center", gap: "15px", padding: "20px" }}>
            <div className="stat-icon" style={{ fontSize: "24px" }}>📍</div>
            <div>
              <span style={{ display: "block", fontSize: "12px", color: "var(--text-secondary)" }}>Unique Places</span>
              <strong style={{ fontSize: "18px", color: "var(--text-primary)" }}>5 Locations</strong>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: SOURCES PANEL */}
        <div className="dashboard-panel sources-panel" style={{ margin: 0, height: "100%" }}>
          <div className="panel-heading">
            <div>
              <h3>Connected Sources</h3>
              <p>Active connectors feeding your memory graph.</p>
            </div>
            <button className="panel-link" onClick={() => navigate("/sources")}>
              Manage →
            </button>
          </div>

          <div className="source-list">
            {MOCK_SOURCES.slice(0, 4).map((source) => (
              <div key={source.id} className="source-item" onClick={() => navigate("/sources")}>
                <div className="source-item-icon">{source.icon}</div>
                <div>
                  <strong>{source.name}</strong>
                  <span>{source.itemsSynced} items synced ({source.lastSynced})</span>
                </div>
                <span className="source-arrow">→</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FULL-WIDTH RECENT MEMORIES ROW */}
      <section className="dashboard-overview" style={{ marginBottom: "30px" }}>
        <div className="dashboard-panel recent-memories" style={{ width: "100%" }}>
          <div className="panel-heading" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <h3>Recent Memories</h3>
              <p>Your latest reconstructed moments across platforms.</p>
            </div>
            <button className="panel-link" onClick={() => navigate("/memories")}>
              View all ({memories.length}) →
            </button>
          </div>

          <div className="dashboard-cards-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "20px", marginTop: "15px" }}>
            {memories.slice(0, 3).map((mem) => (
              <MemoryCard key={mem.id} memory={mem} />
            ))}
          </div>
        </div>
      </section>
    </AppLayout>
  );
}

export default DashboardPage;