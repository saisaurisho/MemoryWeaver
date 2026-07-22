import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import SourceCard from "../components/memory/SourceCard";
import { MOCK_MEMORIES } from "../data/memoriesData";
import { MOCK_SOURCES } from "../data/sourcesData";

function DashboardPage() {
  const navigate = useNavigate();
  const [askQuery, setAskQuery] = useState("");
  const [memories, setMemories] = useState(MOCK_MEMORIES);

  const handleAddMemory = (newMem) => {
    setMemories([newMem, ...memories]);
  };

  const handleAskSubmit = (e) => {
    e.preventDefault();
    if (!askQuery.trim()) return;
    navigate(`/ask?q=${encodeURIComponent(askQuery)}`);
  };

  return (
    <AppLayout title="Welcome back" subtitle="PERSONAL MEMORY SPACE" onAddMemory={handleAddMemory}>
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

      {/* OVERVIEW STATS */}
      <section className="dashboard-overview">
        <div className="memory-stats">
          <div className="memory-stat-card clickable" onClick={() => navigate("/memories")}>
            <div className="stat-icon">◫</div>
            <div>
              <span>Memory Collections</span>
              <strong>{memories.length} Events</strong>
            </div>
          </div>

          <div className="memory-stat-card clickable" onClick={() => navigate("/sources")}>
            <div className="stat-icon">⊕</div>
            <div>
              <span>Connected Sources</span>
              <strong>4 Active</strong>
            </div>
          </div>

          <div className="memory-stat-card clickable" onClick={() => navigate("/people")}>
            <div className="stat-icon">👥</div>
            <div>
              <span>Recognized People</span>
              <strong>6 Friends</strong>
            </div>
          </div>

          <div className="memory-stat-card clickable" onClick={() => navigate("/places")}>
            <div className="stat-icon">📍</div>
            <div>
              <span>Unique Places</span>
              <strong>5 Locations</strong>
            </div>
          </div>
        </div>
      </section>

      {/* DASHBOARD GRID */}
      <section className="dashboard-content-grid">
        {/* RECENT MEMORIES */}
        <div className="dashboard-panel recent-memories">
          <div className="panel-heading">
            <div>
              <h3>Recent Memories</h3>
              <p>Your latest reconstructed moments across platforms.</p>
            </div>
            <button className="panel-link" onClick={() => navigate("/memories")}>
              View all ({memories.length}) →
            </button>
          </div>

          <div className="dashboard-cards-grid">
            {memories.slice(0, 3).map((mem) => (
              <MemoryCard key={mem.id} memory={mem} />
            ))}
          </div>
        </div>

        {/* SOURCES PANEL */}
        <div className="dashboard-panel sources-panel">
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
    </AppLayout>
  );
}

export default DashboardPage;