import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useMemSpace } from "../../context/MemSpaceContext";

function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { 
    memSpaces, 
    activeMemSpaceId, 
    setActiveMemSpaceId, 
    createSpace, 
    deleteSpace 
  } = useMemSpace();

  const [isCreatingSpace, setIsCreatingSpace] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState("");

  const navigation = [
    { name: "Home", path: "/app", icon: "⌂" },
    { name: "Memories", path: "/memories", icon: "◫" },
    { name: "Ask Memories", path: "/ask", icon: "✦" },
    { name: "Timeline", path: "/timeline", icon: "◷" },
    { name: "People", path: "/people", icon: "👥" },
    { name: "Places", path: "/places", icon: "📍" },
    { name: "Sources", path: "/sources", icon: "⊕" },
    { name: "About", path: "/about", icon: "ℹ" }
  ];

  const isActive = (path) => {
    if (path === "/app" && (location.pathname === "/app" || location.pathname === "/dashboard")) return true;
    if (path !== "/app" && location.pathname.startsWith(path)) return true;
    return false;
  };

  const handleCreateSpaceSubmit = (e) => {
    e.preventDefault();
    if (!newSpaceName.trim()) return;
    createSpace(newSpaceName);
    setNewSpaceName("");
    setIsCreatingSpace(false);
  };

  const isDefaultSpace = (id) => {
    return ["personal", "family", "friends", "work"].includes(id);
  };

  return (
    <aside className="dashboard-sidebar" style={{ display: "flex", flexDirection: "column", height: "100vh", overflowY: "auto" }}>
      <Link to="/dashboard" className="dashboard-logo">
        <span className="dashboard-logo-icon">◈</span>
        MemoryWeaver
      </Link>

      {/* MEMSPACE SIDEBAR ACCORDION LIST - FITS NATURALLY */}
      <div className="memspace-section" style={{ padding: "0 1.2rem", marginBottom: "1.5rem" }}>
        <p className="dashboard-nav-label" style={{ marginBottom: "0.5rem" }}>MEMSPACE</p>
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          {memSpaces.map((space) => {
            const isSelected = space.id === activeMemSpaceId;
            return (
              <button
                key={space.id}
                onClick={() => setActiveMemSpaceId(space.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  width: "100%",
                  padding: "8px 12px",
                  background: isSelected ? "var(--accent-glow)" : "transparent",
                  border: isSelected ? "1px solid var(--accent-border)" : "1px solid transparent",
                  borderRadius: "6px",
                  color: isSelected ? "var(--text-primary)" : "var(--text-secondary)",
                  fontSize: "13px",
                  cursor: "pointer",
                  textAlign: "left",
                  fontWeight: isSelected ? "600" : "400",
                  transition: "all 0.15s ease"
                }}
              >
                <span style={{ fontSize: "14px" }}>{space.icon}</span>
                <span style={{ flexGrow: 1, textTransform: "capitalize" }}>{space.name}</span>
                {!isDefaultSpace(space.id) && (
                  <span 
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSpace(space.id);
                    }}
                    style={{ color: "var(--text-muted)", fontSize: "12px", padding: "2px" }}
                    title="Delete custom space"
                  >
                    ✕
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {isCreatingSpace ? (
          <form onSubmit={handleCreateSpaceSubmit} style={{ marginTop: "0.5rem" }}>
            <input 
              type="text" 
              placeholder="Space name..." 
              value={newSpaceName}
              onChange={(e) => setNewSpaceName(e.target.value)}
              required
              style={{ width: "100%", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", padding: "6px 8px", borderRadius: "4px", fontSize: "12px", marginBottom: "6px" }}
            />
            <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
              <button type="button" onClick={() => setIsCreatingSpace(false)} style={{ fontSize: "11px", padding: "3px 8px", background: "transparent", color: "var(--text-secondary)", border: "1px solid var(--border-color)", borderRadius: "4px", cursor: "pointer" }}>Cancel</button>
              <button type="submit" style={{ fontSize: "11px", padding: "3px 8px", background: "var(--accent-gradient)", color: "white", border: "none", borderRadius: "4px", cursor: "pointer" }}>Create</button>
            </div>
          </form>
        ) : (
          <button 
            onClick={() => setIsCreatingSpace(true)} 
            style={{ display: "block", marginTop: "0.6rem", background: "none", border: "none", color: "var(--accent-primary)", fontSize: "12px", cursor: "pointer", padding: "0 12px" }}
          >
            + Create New Space
          </button>
        )}
      </div>

      <nav className="dashboard-nav" style={{ flexGrow: 1 }}>
        <p className="dashboard-nav-label">NAVIGATION</p>

        {navigation.map((item) => (
          <button
            key={item.name}
            className={`dashboard-nav-item ${isActive(item.path) ? "active" : ""}`}
            onClick={() => navigate(item.path)}
          >
            <span className="dashboard-nav-icon">{item.icon}</span>
            <span className="nav-item-text">{item.name}</span>
          </button>
        ))}
      </nav>

      <div className="dashboard-sidebar-bottom" style={{ borderTop: "1px solid var(--border-color-subtle)", padding: "10px 0" }}>
        <button
          className={`dashboard-nav-item ${location.pathname === "/settings" ? "active" : ""}`}
          onClick={() => navigate("/settings")}
          style={{ width: "100%" }}
        >
          <span className="dashboard-nav-icon">⚙</span>
          <span className="nav-item-text">Settings</span>
        </button>
      </div>
    </aside>
  );
}

export default Sidebar;
