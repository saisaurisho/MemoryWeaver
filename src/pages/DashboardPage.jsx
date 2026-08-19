import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Sparkles, Clock3, UsersRound, MapPin, Compass, ArrowRight, UserRound, Home, Briefcase, Plus, Image, FileText, Download } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import AddMemoryModal from "../components/common/AddMemoryModal";
import { useMemSpace } from "../context/MemSpaceContext";
import { memoriesAPI } from "../services/api";

function DashboardPage() {
  const navigate = useNavigate();
  const { filterMemory, activeMemSpace, resolvedActiveMemSpaceId, renameSpace, deleteSpace } = useMemSpace();
  const [askQuery, setAskQuery] = useState("");
  const [memories, setMemories] = useState([]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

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
    setIsAddModalOpen(true);
  };

  const handleMemoryAdded = (newMemory) => {
    // Reload memories after adding
    setMemories(prev => [...prev, newMemory]);
  };

  const handleAskSubmit = (e) => {
    e.preventDefault();
    if (!askQuery.trim()) return;
    navigate(`/memories?q=${encodeURIComponent(askQuery)}`);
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
      </div>

      {/* ADD MEMORY HERO SECTION */}
      <section className="dashboard-add-memory-hero" style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border-color)",
        borderRadius: "20px",
        padding: "40px",
        boxShadow: "0 12px 35px rgba(0,0,0,0.04)",
        marginBottom: "30px",
        position: "relative",
        overflow: "hidden"
      }}>
        <div style={{ position: "relative", zIndex: 2, display: "flex", alignItems: "center", gap: "40px" }}>
          {/* Left Content */}
          <div style={{ flex: 1, minWidth: 0 }}>
            {memories.length === 0 ? (
              <>
                <h2 style={{ fontFamily: "DM Serif Display, serif", fontSize: "2.5rem", color: "var(--text-primary)", marginBottom: "12px", fontWeight: "400" }}>
                  Start your memory collection
                </h2>
                <p style={{ color: "var(--text-secondary)", fontSize: "1.1rem", marginBottom: "20px", lineHeight: "1.6" }}>
                  Add your first memory and begin weaving your moments together.
                </p>
                <button 
                  onClick={handleAddMemory}
                  className="primary-button"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "12px",
                    padding: "18px 36px",
                    fontSize: "1.15rem",
                    fontWeight: "700",
                    borderRadius: "12px",
                    boxShadow: "0 8px 25px rgba(124, 58, 237, 0.25)",
                    transition: "all 0.2s ease"
                  }}
                  onMouseOver={(e) => e.currentTarget.style.transform = "translateY(-2px)"}
                  onMouseOut={(e) => e.currentTarget.style.transform = "translateY(0)"}
                >
                  <Plus size={22} strokeWidth={2.5} />
                  Add Your First Memory
                </button>
                <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", marginTop: "16px", lineHeight: "1.5" }}>
                  Bring photos, videos, documents, and other moments together in one memory.
                </p>
              </>
            ) : (
              <>
                <h2 style={{ fontFamily: "DM Serif Display, serif", fontSize: "2.2rem", color: "var(--text-primary)", marginBottom: "8px", fontWeight: "400" }}>
                  Add a memory
                </h2>
                <p style={{ color: "var(--text-secondary)", fontSize: "1rem", marginBottom: "20px", lineHeight: "1.5" }}>
                  Preserve a moment before it gets lost in the noise.
                </p>
                <button 
                  onClick={handleAddMemory}
                  className="primary-button"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "12px",
                    padding: "16px 32px",
                    fontSize: "1.1rem",
                    fontWeight: "700",
                    borderRadius: "12px",
                    boxShadow: "0 8px 25px rgba(124, 58, 237, 0.25)",
                    transition: "all 0.2s ease"
                  }}
                  onMouseOver={(e) => e.currentTarget.style.transform = "translateY(-2px)"}
                  onMouseOut={(e) => e.currentTarget.style.transform = "translateY(0)"}
                >
                  <Plus size={20} strokeWidth={2.5} />
                  Add Memory
                </button>
                <p style={{ color: "var(--text-muted)", fontSize: "0.9rem", marginTop: "16px", lineHeight: "1.5" }}>
                  Bring photos, videos, documents, and other moments together in one memory.
                </p>
              </>
            )}
          </div>

          {/* Right Content - Media Types */}
          <div style={{ 
            display: "flex", 
            flexDirection: "column", 
            gap: "16px",
            padding: "24px",
            background: "var(--bg-tertiary)",
            borderRadius: "16px",
            border: "1px solid var(--border-color)",
            minWidth: "200px"
          }}>
            <div style={{ fontSize: "0.85rem", fontWeight: "600", color: "var(--text-muted)", marginBottom: "8px" }}>
              Add to your memory:
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", color: "var(--text-secondary)", fontSize: "0.95rem" }}>
              <Image size={18} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
              <span>Photos</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", color: "var(--text-secondary)", fontSize: "0.95rem" }}>
              <Image size={18} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
              <span>Videos</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", color: "var(--text-secondary)", fontSize: "0.95rem" }}>
              <FileText size={18} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
              <span>Documents</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", color: "var(--text-secondary)", fontSize: "0.95rem" }}>
              <Download size={18} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
              <span>Imports</span>
            </div>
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
              <span style={{ fontSize: "0.75rem", fontWeight: "700", color: "var(--accent-primary)", fontFamily: "Manrope, sans-serif" }}>0 ACTIVE DRAFTS</span>
            </div>

            <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", textAlign: "center", padding: "20px 0" }}>
              No active story drafts in progress.
            </p>
          </div>

          {/* AI Search */}
          <div style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-color)",
            borderRadius: "20px",
            padding: "24px",
            boxShadow: "0 12px 35px rgba(0,0,0,0.04)"
          }}>
            <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.35rem", color: "var(--text-primary)", fontWeight: "400", marginBottom: "20px" }}>AI Memory Search</h3>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", marginBottom: "16px" }}>
              Ask your memories anything using natural language.
            </p>
            <form onSubmit={handleAskSubmit} style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              background: "var(--bg-tertiary)",
              padding: "10px 14px",
              borderRadius: "12px",
              border: "1px solid var(--border-color)"
            }}>
              <span style={{ display: "flex", alignItems: "center", color: "var(--text-muted)" }}>
                <Search size={16} strokeWidth={2} />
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
                  fontSize: "0.9rem"
                }}
              />
              <button type="submit" className="primary-button" style={{ padding: "8px 16px", fontSize: "0.85rem" }}>
                Ask AI
              </button>
            </form>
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

      <AddMemoryModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAdd={handleMemoryAdded}
      />
    </AppLayout>
  );
}

export default DashboardPage;