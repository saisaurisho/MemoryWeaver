import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Sparkles, Clock3, UsersRound, MapPin, Compass, ArrowRight, UserRound, Home, Briefcase } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import { useMemSpace } from "../context/MemSpaceContext";
import { memoriesAPI } from "../services/api";
import CustomDialog from "../components/common/CustomDialog";

function DashboardPage() {
  const navigate = useNavigate();
  const { filterMemory, activeMemSpace, resolvedActiveMemSpaceId, renameSpace, deleteSpace } = useMemSpace();
  const [askQuery, setAskQuery] = useState("");
  const [memories, setMemories] = useState([]);

  // Icon mapping for default memory spaces
  const iconMap = {
    personal: UserRound,
    family: Home,
    friends: UsersRound,
    work: Briefcase
  };

  const renderIcon = (icon) => {
    // Lucide React component - safely render it
    if (typeof icon === "function") {
      const IconComponent = icon;
      return <IconComponent size={24} strokeWidth={2} />;
    }

    // Handle React component objects (like Lucide components)
    if (icon && typeof icon === "object" && icon.$$typeof) {
      try {
        const IconComponent = icon;
        return <IconComponent size={24} strokeWidth={2} />;
      } catch (e) {
        console.warn("Failed to render icon component:", e);
      }
    }

    // Use the known icon for default MemSpaces
    if (resolvedActiveMemSpaceId && iconMap[resolvedActiveMemSpaceId]) {
      const IconComponent = iconMap[resolvedActiveMemSpaceId];
      return <IconComponent size={24} strokeWidth={2} />;
    }

    // Custom MemSpaces normally store an emoji/string icon
    if (typeof icon === "string") {
      return icon;
    }

    // Safe fallback
    return "📁";
  };

  const [dialogConfig, setDialogConfig] = useState({
    isOpen: false,
    type: "alert",
    title: "",
    message: "",
    placeholder: "",
    defaultValue: "",
    options: [],
    confirmText: "Confirm",
    cancelText: "Cancel",
    onConfirm: () => {},
  });

  const showDialog = (config) => {
    setDialogConfig({
      isOpen: true,
      confirmText: "Confirm",
      cancelText: "Cancel",
      type: "alert",
      placeholder: "",
      defaultValue: "",
      options: [],
      onConfirm: () => {},
      ...config,
    });
  };

  const closeDialog = () => {
    setDialogConfig((prev) => ({ ...prev, isOpen: false }));
  };

  const isDefaultSpace = (id) => {
    return ["personal", "family", "friends", "work"].includes(id);
  };

  useEffect(() => {
    const fetchMemories = async () => {
      try {
        const data = await memoriesAPI.list();
        // Normalize _id to id
        const normalized = data.map((m) => ({ ...m, id: m._id }));
        setMemories(normalized.filter(filterMemory));
      } catch (err) {
        console.error("Failed to fetch memories for dashboard", err);
      }
    };
    fetchMemories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedActiveMemSpaceId]);

  const handleAddMemory = () => {
    // Handled in Layout/App
  };

  const handleAskSubmit = (e) => {
    e.preventDefault();
    if (!askQuery.trim()) return;
    navigate(`/memories?q=${encodeURIComponent(askQuery)}`);
  };

  // Mock Stories in Progress
  const mockStoriesInProgress = [];

  // Mock AI Suggestions based on active space
  const mockSuggestions = [];



  // Force render even if loading
  return (
    <AppLayout title="Welcome back" subtitle={activeMemSpace ? `PERSONAL WORKSPACE: ${activeMemSpace?.name?.toUpperCase()}` : "Loading..."} onAddMemory={handleAddMemory}>
      {/* ACTIVE MEMSPACE CONTROL HEADER */}
      <div style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: "25px",
        padding: "16px 24px",
        background: "var(--bg-card)",
        border: "1px solid var(--border-color)",
        borderRadius: "20px",
        boxShadow: "0 8px 30px rgba(0,0,0,0.02)"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span style={{ fontSize: "1.3rem", display: "flex", alignItems: "center" }}>
            {renderIcon(activeMemSpace?.icon)}
          </span>
          <div style={{ textAlign: "left" }}>
            <h4 style={{ margin: 0, fontFamily: "Manrope, sans-serif", fontSize: "0.95rem", fontWeight: "700", color: "var(--text-primary)" }}>
              {activeMemSpace?.name} Space
            </h4>
            <p style={{ margin: "2px 0 0", fontSize: "0.75rem", color: "var(--text-muted)" }}>
              {activeMemSpace?.description || "Custom memory space"}
            </p>
          </div>
        </div>
        <div style={{ display: "flex", gap: "10px" }}>
          <button
            onClick={() => {
              showDialog({
                type: "prompt",
                title: "Rename Memory Space",
                message: `Enter new name for "${activeMemSpace?.name}":`,
                defaultValue: activeMemSpace?.name,
                confirmText: "Rename",
                onConfirm: (newName) => {
                  if (newName && newName.trim()) {
                    renameSpace(resolvedActiveMemSpaceId, newName.trim());
                  }
                }
              });
            }}
            className="secondary-button compact"
            style={{ fontSize: "0.8rem", padding: "6px 12px" }}
          >
            Rename Space
          </button>
          {!isDefaultSpace(resolvedActiveMemSpaceId) && (
            <button
              onClick={() => {
                showDialog({
                  type: "confirm",
                  title: "Delete Memory Space",
                  message: `Are you sure you want to delete the space "${activeMemSpace?.name}"? This cannot be undone and will delete all memories in this space.`,
                  confirmText: "Delete Space",
                  cancelText: "Cancel",
                  onConfirm: () => {
                    deleteSpace(resolvedActiveMemSpaceId);
                  }
                });
              }}
              className="secondary-button compact danger"
              style={{ fontSize: "0.8rem", padding: "6px 12px", color: "var(--emotion-color)", border: "1px solid var(--emotion-color)" }}
            >
              Delete Space
            </button>
          )}
        </div>
      </div>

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
            <Sparkles size={12} strokeWidth={2} />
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
              <Search size={18} strokeWidth={2} />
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
            <button type="submit" className="primary-button">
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
              <span style={{ fontSize: "0.75rem", fontWeight: "700", color: "var(--accent-primary)", fontFamily: "Manrope, sans-serif" }}>{mockStoriesInProgress.length} ACTIVE DRAFTS</span>
            </div>

            {mockStoriesInProgress.length > 0 ? (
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
            ) : (
              <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", textAlign: "center", padding: "20px 0" }}>
                No active story drafts in progress.
              </p>
            )}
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
            {mockSuggestions.length > 0 ? (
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
                    <span style={{ marginLeft: "auto", color: "var(--text-muted)", fontSize: "0.9rem" }}><ArrowRight size={16} strokeWidth={2} /></span>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", textAlign: "center", padding: "20px 0" }}>
                No suggestions active at the moment.
              </p>
            )}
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
            <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.35rem", color: "var(--text-primary)", fontWeight: "400", marginBottom: "20px" }}>Quick Access</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              
              <div onClick={() => navigate("/timeline")} style={{ padding: "10px 14px", borderRadius: "14px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px" }} className="clickable-hover">
                <span style={{ display: "flex", alignItems: "center", color: "var(--accent-primary)", flexShrink: 0 }}>
                  <Clock3 size={22} strokeWidth={2} />
                </span>
                <div style={{ textAlign: "left", overflow: "hidden" }}>
                  <strong style={{ display: "block", fontSize: "0.85rem", color: "var(--text-primary)", fontFamily: "Manrope, sans-serif", lineHeight: "1.2", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Timeline</strong>
                  <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", lineHeight: "1.2", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Chronological log</span>
                </div>
              </div>

              <div onClick={() => navigate("/people")} style={{ padding: "10px 14px", borderRadius: "14px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px" }} className="clickable-hover">
                <span style={{ display: "flex", alignItems: "center", color: "var(--accent-primary)", flexShrink: 0 }}>
                  <UsersRound size={22} strokeWidth={2} />
                </span>
                <div style={{ textAlign: "left", overflow: "hidden" }}>
                  <strong style={{ display: "block", fontSize: "0.85rem", color: "var(--text-primary)", fontFamily: "Manrope, sans-serif", lineHeight: "1.2", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>People</strong>
                  <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", lineHeight: "1.2", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Relationships</span>
                </div>
              </div>

              <div onClick={() => navigate("/places")} style={{ padding: "10px 14px", borderRadius: "14px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px" }} className="clickable-hover">
                <span style={{ display: "flex", alignItems: "center", color: "var(--accent-primary)", flexShrink: 0 }}>
                  <MapPin size={22} strokeWidth={2} />
                </span>
                <div style={{ textAlign: "left", overflow: "hidden" }}>
                  <strong style={{ display: "block", fontSize: "0.85rem", color: "var(--text-primary)", fontFamily: "Manrope, sans-serif", lineHeight: "1.2", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Places</strong>
                  <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", lineHeight: "1.2", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Connected Maps</span>
                </div>
              </div>

              <div onClick={() => navigate("/memories")} style={{ padding: "10px 14px", borderRadius: "14px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", cursor: "pointer", display: "flex", alignItems: "center", gap: "12px" }} className="clickable-hover">
                <span style={{ display: "flex", alignItems: "center", color: "var(--accent-primary)", flexShrink: 0 }}>
                  <Compass size={22} strokeWidth={2} />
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
            <button className="secondary-button compact" onClick={() => navigate("/memories")}>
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

      <CustomDialog
        isOpen={dialogConfig.isOpen}
        type={dialogConfig.type}
        title={dialogConfig.title}
        message={dialogConfig.message}
        placeholder={dialogConfig.placeholder}
        defaultValue={dialogConfig.defaultValue}
        options={dialogConfig.options}
        confirmText={dialogConfig.confirmText}
        cancelText={dialogConfig.cancelText}
        onConfirm={(val) => {
          dialogConfig.onConfirm(val);
          closeDialog();
        }}
        onClose={closeDialog}
      />
    </AppLayout>
  );
}

export default DashboardPage;