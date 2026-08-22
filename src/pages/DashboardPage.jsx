import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Clock3, UsersRound, MapPin, Compass, Plus, FolderOpen } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import AddMemoryModal from "../components/common/AddMemoryModal";
import { useMemSpace } from "../context/MemSpaceContext";
import { memoriesAPI } from "../services/api";

function DashboardPage() {
  const navigate = useNavigate();
  const { filterMemory, activeMemSpace, resolvedActiveMemSpaceId } = useMemSpace();
  const [memories, setMemories] = useState([]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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

    // Custom MemSpaces normally store an emoji/string icon
    if (typeof icon === "string") {
      return icon;
    }

    // Safe fallback
    return "📁";
  };

  useEffect(() => {
    const fetchMemories = async () => {
      if (!resolvedActiveMemSpaceId) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);
        const data = await memoriesAPI.list(resolvedActiveMemSpaceId);
        // Normalize _id to id
        const normalized = data.map((m) => ({ ...m, id: m._id }));
        setMemories(normalized.filter(filterMemory));
      } catch (err) {
        console.error("Failed to fetch memories for dashboard", err);
        setError(err.message || "Failed to load memories");
        setMemories([]);
      } finally {
        setLoading(false);
      }
    };
    fetchMemories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedActiveMemSpaceId]);

  const handleAddMemory = () => {
    setIsAddModalOpen(true);
  };

  const handleMemoryAdded = (newMemory) => {
    // Reload memories after adding
    setMemories(prev => [...prev, newMemory]);
  };



  // Force render even if loading
  return (
    <AppLayout title="Welcome back" subtitle={activeMemSpace ? `PERSONAL WORKSPACE: ${activeMemSpace?.name?.toUpperCase()}` : "Loading..."} onAddMemory={handleAddMemory}>
      {/* ACTIVE MEMSPACE CONTROL HEADER */}
      <div style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: "25px",
        padding: "20px 28px",
        background: "var(--bg-card)",
        border: "1px solid var(--border-color)",
        borderRadius: "20px",
        boxShadow: "0 8px 30px rgba(0,0,0,0.02)"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div style={{
            width: "56px",
            height: "56px",
            borderRadius: "16px",
            background: "var(--accent-transparent)",
            border: "1px solid var(--accent-border)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "1.5rem"
          }}>
            {renderIcon(activeMemSpace?.icon)}
          </div>
          <div style={{ textAlign: "left" }}>
            <div style={{ 
              display: "flex", 
              alignItems: "center", 
              gap: "8px",
              marginBottom: "4px"
            }}>
              <h4 style={{ 
                margin: 0, 
                fontFamily: "DM Serif Display, serif", 
                fontSize: "1.4rem", 
                fontWeight: "400", 
                color: "var(--text-primary)",
                letterSpacing: "-0.5px"
              }}>
                {activeMemSpace?.name}
              </h4>
              <span style={{
                fontSize: "0.75rem",
                fontWeight: "600",
                color: "var(--accent-primary)",
                background: "var(--accent-transparent)",
                padding: "4px 10px",
                borderRadius: "20px",
                border: "1px solid var(--accent-border)"
              }}>
                ACTIVE
              </span>
            </div>
            <p style={{ 
              margin: 0, 
              fontSize: "0.85rem", 
              color: "var(--text-muted)",
              fontWeight: "500"
            }}>
              {activeMemSpace?.description || "Custom memory space"}
            </p>
          </div>
        </div>
      </div>

      {/* LOADING STATE */}
      {loading && (
        <div style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "60px 40px",
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          borderRadius: "20px",
          marginBottom: "30px"
        }}>
          <div style={{
            width: "48px",
            height: "48px",
            borderRadius: "50%",
            border: "3px solid var(--accent-border)",
            borderTopColor: "var(--accent-primary)",
            animation: "spin 1s linear infinite",
            marginBottom: "16px"
          }}></div>
          <p style={{ margin: 0, color: "var(--text-secondary)" }}>Loading memories...</p>
        </div>
      )}

      {/* ERROR STATE */}
      {error && !loading && (
        <div style={{
          padding: "20px",
          background: "rgba(239, 68, 68, 0.1)",
          border: "1px solid rgba(239, 68, 68, 0.3)",
          borderRadius: "12px",
          marginBottom: "30px",
          color: "#ef4444"
        }}>
          {error}
        </div>
      )}

      {/* NO SPACE SELECTED STATE */}
      {!loading && !error && !resolvedActiveMemSpaceId && (
        <div style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "60px 40px",
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          borderRadius: "20px",
          marginBottom: "30px",
          textAlign: "center"
        }}>
          <FolderOpen size={48} strokeWidth={1.5} style={{ color: "var(--text-muted)", marginBottom: "16px" }} />
          <h3 style={{ margin: "0 0 8px 0", color: "var(--text-primary)" }}>No memory space selected</h3>
          <p style={{ margin: 0, color: "var(--text-secondary)", marginBottom: "20px" }}>
            Create a memory space to start organizing your memories.
          </p>
          <button 
            onClick={() => navigate("/settings")}
            className="primary-button"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "12px 24px"
            }}
          >
            <Plus size={18} strokeWidth={2} />
            Create Space
          </button>
        </div>
      )}

      
      {/* ADD MEMORY HERO SECTION - Show when we have an active space */}
      {!loading && !error && resolvedActiveMemSpaceId && (
        <section className="dashboard-add-memory-hero" style={{
          background: "linear-gradient(135deg, rgba(88, 28, 135, 0.35), rgba(15, 23, 42, 0.8)), radial-gradient(circle at top right, rgba(168, 85, 247, 0.15), transparent)",
          border: "1px solid rgba(168, 85, 247, 0.25)",
          borderRadius: "20px",
          padding: "40px",
          marginBottom: "30px",
          position: "relative",
          overflow: "hidden"
        }}>
          <div style={{ position: "relative", zIndex: 2, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: "24px" }}>
            <div style={{ maxWidth: "600px" }}>
              <span className="sparkle-pill" style={{ 
                display: "inline-flex", alignItems: "center", gap: "8px", padding: "5px 12px", 
                background: "rgba(168, 85, 247, 0.15)", border: "1px solid rgba(168, 85, 247, 0.3)", 
                borderRadius: "20px", color: "#c084fc", fontSize: "0.85rem", fontWeight: "600", marginBottom: "16px" 
              }}>
                <Plus size={14} strokeWidth={2.5} /> Create New
              </span>
              <h2 style={{ fontFamily: "DM Serif Display, serif", fontSize: "2.5rem", color: "#ffffff", marginBottom: "12px", fontWeight: "400" }}>
                Preserve a moment
              </h2>
              <p style={{ color: "#a1a1aa", fontSize: "1.05rem", lineHeight: "1.5" }}>
                Bring photos, videos, and stories together into a single memory before it gets lost in the noise.
              </p>
            </div>

            <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", justifyContent: "center", width: "100%", marginTop: "8px" }}>
              <button 
                onClick={handleAddMemory}
                className="primary-button"
                style={{
                  display: "flex", flexDirection: "column", alignItems: "center", gap: "12px",
                  padding: "24px 32px", fontSize: "1.1rem", fontWeight: "700",
                  borderRadius: "16px", background: "var(--accent-primary)", color: "#ffffff",
                  border: "1px solid rgba(255,255,255,0.1)",
                  boxShadow: "0 8px 25px rgba(124, 58, 237, 0.35)",
                  transition: "all 0.2s ease",
                  minWidth: "220px"
                }}
                onMouseOver={(e) => { e.currentTarget.style.transform = "translateY(-4px)"; e.currentTarget.style.boxShadow = "0 12px 30px rgba(124, 58, 237, 0.5)"; }}
                onMouseOut={(e) => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = "0 8px 25px rgba(124, 58, 237, 0.35)"; }}
              >
                <Plus size={28} strokeWidth={2.5} />
                Add Memory
                <span style={{ fontSize: "0.8rem", fontWeight: "500", color: "rgba(255,255,255,0.8)" }}>Upload or import photos</span>
              </button>
            </div>
          </div>
        </section>
      )}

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
              <span style={{ fontSize: "0.75rem", fontWeight: "700", color: "var(--accent-primary)", fontFamily: "Manrope, sans-serif" }}>0 ACTIVE DRAFTS</span>
            </div>

            <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", textAlign: "center", padding: "20px 0" }}>
              No active story drafts in progress.
            </p>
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
                <div style={{ textAlign: "left", overflow: "hidden", flex: 1 }}>
                  <strong style={{ display: "block", fontSize: "0.85rem", color: "var(--text-primary)", fontFamily: "Manrope, sans-serif", lineHeight: "1.2", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Memories</strong>
                  <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", lineHeight: "1.2", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{memories.length > 0 ? `${memories.length} saved` : "All memories"}</span>
                </div>
                {memories.length > 0 && (
                  <span style={{ fontSize: "0.7rem", fontWeight: "700", color: "var(--accent-primary)", background: "var(--accent-transparent)", padding: "2px 8px", borderRadius: "10px", border: "1px solid var(--accent-border)", flexShrink: 0 }}>
                    {memories.length}
                  </span>
                )}
              </div>

            </div>
          </div>

        </div>
      </section>

      {/* FULL-WIDTH RECENT MEMORIES - Only show when we have memories */}
      {!loading && !error && memories.length > 0 && resolvedActiveMemSpaceId && (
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
      )}

      <AddMemoryModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAdd={handleMemoryAdded}
      />
    </AppLayout>
  );
}

export default DashboardPage;