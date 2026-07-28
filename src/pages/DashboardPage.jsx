import { useState } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import { MOCK_MEMORIES } from "../data/memoriesData";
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

  const handleAddMemory = () => {
    // Handled in Layout/App
  };

  const handleAskSubmit = (e) => {
    e.preventDefault();
    if (!askQuery.trim()) return;
    navigate(`/memories?q=${encodeURIComponent(askQuery)}`);
  };

  // Mock Stories in Progress
  const mockStoriesInProgress = [
    {
      id: "goa-story",
      title: "Goa Trip Travelogue",
      lastUpdated: "Reconstructed 2 hours ago",
      progress: 75,
      draftType: "Memory Book"
    },
    {
      id: "family-reunion",
      title: "Summer Family Reunion 2025",
      lastUpdated: "Drafted yesterday",
      progress: 40,
      draftType: "AI Story Film"
    }
  ];

  // Mock AI Suggestions based on active space
  const mockSuggestions = [
    {
      id: "sug-1",
      icon: "✦",
      text: "Group 12 photos from Fontainhas into a 'Heritage Walk' album?"
    },
    {
      id: "sug-2",
      icon: "👥",
      text: "You have 52 unlinked photos with Priya. Weave their story?"
    },
    {
      id: "sug-3",
      icon: "📍",
      text: "Add ticket confirmation PDF for Mopa Airport to Goa Trip?"
    }
  ];

  return (
    <AppLayout title="Welcome back" subtitle={`PERSONAL WORKSPACE: ${activeMemSpace?.name?.toUpperCase()}`} onAddMemory={handleAddMemory}>
      {/* QUICK ASK BANNER */}
      <section className="dashboard-ask-banner" style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border-color)",
        borderRadius: "20px",
        padding: "35px",
        boxShadow: "0 12px 35px rgba(0,0,0,0.04)",
        marginBottom: "30px",
        position: "relative",
        overflow: "hidden"
      }}>
        <div style={{ position: "relative", zIndex: 2 }}>
          <span className="sparkle-pill" style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "5px",
            fontSize: "0.75rem",
            fontWeight: "700",
            letterSpacing: "1px",
            color: "var(--accent-primary)",
            background: "var(--accent-transparent)",
            padding: "5px 12px",
            borderRadius: "20px",
            marginBottom: "15px",
            fontFamily: "Manrope, sans-serif"
          }}>
            <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" stroke="none">
              <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"/>
            </svg>
            AI WEAVER CHIPS
          </span>
          <h2 style={{ fontFamily: "DM Serif Display, serif", fontSize: "2rem", color: "var(--text-primary)", marginBottom: "8px", fontWeight: "400" }}>Ask your memories anything</h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "1rem", marginBottom: "25px" }}>Retrieve moments using natural language, dates, locations, or friends tagged.</p>

          <form onSubmit={handleAskSubmit} style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            background: "var(--bg-secondary)",
            padding: "8px 12px",
            borderRadius: "16px",
            border: "1px solid var(--border-color)",
            boxShadow: "0 4px 15px rgba(0, 0, 0, 0.02)"
          }}>
            <span style={{ display: "flex", alignItems: "center", color: "var(--text-muted)", marginLeft: "8px" }}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8"></circle>
                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
              </svg>
            </span>
            <input
              type="text"
              placeholder="e.g., 'What did we do on the second day of the Goa trip?'"
              value={askQuery}
              onChange={(e) => setAskQuery(e.target.value)}
              style={{
                flex: 1,
                border: "none",
                background: "transparent",
                outline: "none",
                color: "var(--text-primary)",
                fontSize: "0.95rem"
              }}
            />
            <button type="submit" className="primary-button" style={{ minHeight: "40px", padding: "0 20px" }}>
              Ask AI
            </button>
          </form>

          <div style={{ marginTop: "20px", display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <span style={{ fontSize: "0.82rem", fontWeight: "600", color: "var(--text-muted)", fontFamily: "Manrope, sans-serif" }}>Try asking:</span>
            <button onClick={() => navigate("/memories?q=second%20day%20in%20goa")} style={{ background: "transparent", border: "1px solid var(--border-color)", padding: "6px 12px", borderRadius: "10px", fontSize: "0.8rem", color: "var(--text-secondary)", cursor: "pointer", transition: "all 0.2s" }}>
              "Second day in Goa"
            </button>
            <button onClick={() => navigate("/memories?q=happiest%20moment")} style={{ background: "transparent", border: "1px solid var(--border-color)", padding: "6px 12px", borderRadius: "10px", fontSize: "0.8rem", color: "var(--text-secondary)", cursor: "pointer", transition: "all 0.2s" }}>
              "Happiest moment"
            </button>
          </div>
        </div>
      </section>

      {/* 2-COLUMN RESPONSIVE WORKSPACE */}
      <section className="dashboard-workspace-grid">
        
        {/* LEFT COLUMN: STORIES IN PROGRESS & AI SUGGESTIONS */}
        <div style={{ display: "flex", flexDirection: "column", gap: "25px" }}>
          
          {/* Stories In Progress */}
          <div style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-color)",
            borderRadius: "20px",
            padding: "24px",
            boxShadow: "0 12px 35px rgba(0,0,0,0.04)"
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.35rem", color: "var(--text-primary)", fontWeight: "400" }}>Stories in Progress</h3>
              <span style={{ fontSize: "0.75rem", fontWeight: "700", color: "var(--accent-primary)", fontFamily: "Manrope, sans-serif" }}>2 ACTIVE DRAFTS</span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
              {mockStoriesInProgress.map(story => (
                <div key={story.id} style={{
                  padding: "16px",
                  borderRadius: "14px",
                  background: "var(--bg-tertiary)",
                  border: "1px solid var(--border-color)",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.01)"
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
                    <strong style={{ fontSize: "0.95rem", color: "var(--text-primary)", fontFamily: "Manrope, sans-serif" }}>{story.title}</strong>
                    <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{story.draftType}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "15px", marginBottom: "6px" }}>
                    <div style={{ flex: 1, height: "6px", background: "var(--bg-secondary)", borderRadius: "3px", overflow: "hidden" }}>
                      <div style={{ width: `${story.progress}%`, height: "100%", background: "var(--accent-primary)", borderRadius: "3px" }}></div>
                    </div>
                    <span style={{ fontSize: "0.8rem", fontWeight: "700", color: "var(--accent-primary)", fontFamily: "Manrope, sans-serif" }}>{story.progress}%</span>
                  </div>
                  <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{story.lastUpdated}</span>
                </div>
              ))}
            </div>
          </div>

          {/* AI suggestions */}
          <div style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-color)",
            borderRadius: "20px",
            padding: "24px",
            boxShadow: "0 12px 35px rgba(0,0,0,0.04)"
          }}>
            <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.35rem", color: "var(--text-primary)", fontWeight: "400", marginBottom: "20px" }}>AI Suggestions</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {mockSuggestions.map(sug => (
                <div key={sug.id} style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "15px",
                  padding: "14px 18px",
                  borderRadius: "14px",
                  background: "var(--bg-tertiary)",
                  border: "1px solid var(--border-color)",
                  cursor: "pointer",
                  transition: "transform 0.2s"
                }} className="clickable-hover">
                  <span style={{ fontSize: "1.3rem", color: "var(--accent-primary)" }}>{sug.icon}</span>
                  <p style={{ fontSize: "0.9rem", color: "var(--text-primary)" }}>{sug.text}</p>
                  <span style={{ marginLeft: "auto", color: "var(--text-muted)", fontSize: "0.9rem" }}>→</span>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* RIGHT COLUMN: QUICK ACCESS (TIMELINE, PEOPLE, PLACES, TRIPS) */}
        <div style={{ display: "flex", flexDirection: "column", gap: "25px" }}>
          
          <div style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-color)",
            borderRadius: "20px",
            padding: "24px",
            boxShadow: "0 12px 35px rgba(0,0,0,0.04)"
          }}>
            <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.35rem", color: "var(--text-primary)", fontWeight: "400", marginBottom: "20px" }}>Memory Workspace</h3>            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
              
              <div onClick={() => navigate("/timeline")} style={{ padding: "10px 14px", borderRadius: "14px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px" }} className="clickable-hover">
                <span style={{ display: "flex", alignItems: "center", color: "var(--accent-primary)", flexShrink: 0 }}>
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10"></circle>
                    <polyline points="12 6 12 12 16 14"></polyline>
                  </svg>
                </span>
                <div style={{ textAlign: "left", overflow: "hidden" }}>
                  <strong style={{ display: "block", fontSize: "0.85rem", color: "var(--text-primary)", fontFamily: "Manrope, sans-serif", lineHeight: "1.2", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Timeline</strong>
                  <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", lineHeight: "1.2", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Organic nodes</span>
                </div>
              </div>

              <div onClick={() => navigate("/people")} style={{ padding: "10px 14px", borderRadius: "14px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px" }} className="clickable-hover">
                <span style={{ display: "flex", alignItems: "center", color: "var(--accent-primary)", flexShrink: 0 }}>
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                    <circle cx="9" cy="7" r="4"></circle>
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                    <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                  </svg>
                </span>
                <div style={{ textAlign: "left", overflow: "hidden" }}>
                  <strong style={{ display: "block", fontSize: "0.85rem", color: "var(--text-primary)", fontFamily: "Manrope, sans-serif", lineHeight: "1.2", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>People</strong>
                  <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", lineHeight: "1.2", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Relationships</span>
                </div>
              </div>

              <div onClick={() => navigate("/places")} style={{ padding: "10px 14px", borderRadius: "14px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px" }} className="clickable-hover">
                <span style={{ display: "flex", alignItems: "center", color: "var(--accent-primary)", flexShrink: 0 }}>
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                    <circle cx="12" cy="10" r="3"></circle>
                  </svg>
                </span>
                <div style={{ textAlign: "left", overflow: "hidden" }}>
                  <strong style={{ display: "block", fontSize: "0.85rem", color: "var(--text-primary)", fontFamily: "Manrope, sans-serif", lineHeight: "1.2", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Places</strong>
                  <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", lineHeight: "1.2", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Connected Maps</span>
                </div>
              </div>

              <div onClick={() => navigate("/memories")} style={{ padding: "10px 14px", borderRadius: "14px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px" }} className="clickable-hover">
                <span style={{ display: "flex", alignItems: "center", color: "var(--accent-primary)", flexShrink: 0 }}>
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 18H2a10 10 0 0 1 20 0Z"></path>
                    <path d="M12 2v16"></path>
                    <path d="M12 2a10 10 0 0 1 10 10H12"></path>
                  </svg>
                </span>
                <div style={{ textAlign: "left", overflow: "hidden" }}>
                  <strong style={{ display: "block", fontSize: "0.85rem", color: "var(--text-primary)", fontFamily: "Manrope, sans-serif", lineHeight: "1.2", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Trips</strong>
                  <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", lineHeight: "1.2", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Scenic logs</span>
                </div>
              </div>

            </div>
          </div>

        </div>
      </section>

      {/* FULL-WIDTH RECENT MEMORIES */}
      <section style={{ marginBottom: "30px" }}>
        <div style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          borderRadius: "20px",
          padding: "24px",
          boxShadow: "0 12px 35px rgba(0,0,0,0.04)"
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
            <div>
              <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.35rem", color: "var(--text-primary)", fontWeight: "400" }}>Recent Memories</h3>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.88rem", marginTop: "4px" }}>Your latest reconstructed moments across platforms.</p>
            </div>
            <button className="secondary-button" style={{ minHeight: "36px", padding: "0 16px", borderRadius: "10px", fontSize: "0.82rem" }} onClick={() => navigate("/memories")}>
              View all ({memories.length})
            </button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "20px" }}>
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