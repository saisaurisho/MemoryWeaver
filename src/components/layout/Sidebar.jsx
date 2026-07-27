import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useMemSpace } from "../../context/MemSpaceContext";
import { authAPI } from "../../services/api";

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
  const [user, setUser] = useState(null);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);

  useEffect(() => {
    async function fetchUser() {
      try {
        const data = await authAPI.getProfile();
        if (data && data.user) {
          setUser(data.user);
        }
      } catch (err) {
        console.error("Error loading user profile in sidebar:", err);
      }
    }
    fetchUser();
  }, []);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (isProfileMenuOpen && !e.target.closest(".dashboard-sidebar-bottom")) {
        setIsProfileMenuOpen(false);
      }
    };
    window.addEventListener("click", handleOutsideClick);
    return () => window.removeEventListener("click", handleOutsideClick);
  }, [isProfileMenuOpen]);

  const userName = user?.name || "Guest User";
  const userEmail = user?.email || "guest@memoryweaver.com";
  const userInitials = user?.name
    ? user.name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2)
    : "G";

  const navigation = [
    { name: "Home", path: "/app", icon: "⌂" },
    { name: "Memories", path: "/memories", icon: "◫" },
    { name: "Ask Memories", path: "/ask", icon: "✦" },
    { name: "Timeline", path: "/timeline", icon: "◷" },
    { name: "People", path: "/people", icon: "👥" },
    { name: "Places", path: "/places", icon: "📍" },
    { name: "Sources", path: "/sources", icon: "⊕" }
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
    <aside className="dashboard-sidebar" style={{ display: "flex", flexDirection: "column", height: "100vh", position: "relative", overflow: "hidden" }}>
      <Link to="/dashboard" className="dashboard-logo" style={{ marginBottom: "1.5rem", flexShrink: 0 }}>
        <span className="dashboard-logo-icon">◈</span>
        MemoryWeaver
      </Link>

      {/* 1. FIXED NAVIGATION AT THE TOP */}
      <div className="dashboard-nav-container" style={{ flexShrink: 0 }}>
        <nav className="dashboard-nav" style={{ marginTop: "0", marginBottom: "1.5rem" }}>
          <p className="dashboard-nav-label" style={{ margin: "0 12px 8px" }}>NAVIGATION</p>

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
      </div>

      {/* 2. FIXED MEMSPACES TITLE LABEL */}
      <div className="memspace-header-container" style={{ flexShrink: 0, marginBottom: "0.5rem" }}>
        <p className="dashboard-nav-label" style={{ margin: "0 12px 8px" }}>MEMSPACE</p>
      </div>

      {/* 3. SCROLLABLE MEMSPACES CONTENT AREA */}
      <div className="memspace-section" style={{ marginBottom: "1.5rem", flexGrow: 1, overflowY: "auto" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          {memSpaces.map((space) => {
            const isSelected = space.id === activeMemSpaceId;
            return (
              <button
                key={space.id}
                onClick={() => setActiveMemSpaceId(space.id)}
                className={`dashboard-nav-item ${isSelected ? "active" : ""}`}
                style={{
                  textTransform: "capitalize",
                  background: isSelected ? "var(--accent-transparent)" : "transparent",
                  border: isSelected ? "1px solid var(--accent-border)" : "1px solid transparent",
                  height: "38px"
                }}
              >
                <span className="dashboard-nav-icon" style={{ color: isSelected ? "var(--accent-primary)" : "var(--text-secondary)" }}>{space.icon}</span>
                <span className="nav-item-text" style={{ flexGrow: 1, fontWeight: isSelected ? "600" : "400" }}>{space.name}</span>
                {!isDefaultSpace(space.id) && (
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSpace(space.id);
                    }}
                    style={{ 
                      background: "none", 
                      border: "none", 
                      color: "var(--text-muted)", 
                      fontSize: "12px", 
                      padding: "4px",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center"
                    }}
                    title="Delete custom space"
                    aria-label={`Delete custom space ${space.name}`}
                  >
                    ✕
                  </button>
                )}
              </button>
            );
          })}
        </div>

        {isCreatingSpace ? (
          <form onSubmit={handleCreateSpaceSubmit} style={{ marginTop: "0.5rem", padding: "0 13px" }}>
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
            className="dashboard-nav-item"
            style={{ color: "var(--accent-primary)", background: "transparent", border: "none" }}
          >
            <span className="dashboard-nav-icon">+</span>
            <span className="nav-item-text">Create New Space</span>
          </button>
        )}
      </div>

      {/* 4. PROFILE MENU POPUP AND FLAT TRIGGER STUCK TO THE BOTTOM */}
      <div className="dashboard-sidebar-bottom" style={{ borderTop: "1px solid var(--border-color-subtle)", padding: "12px 0 0", display: "flex", flexDirection: "column", gap: "0", marginTop: "auto", position: "relative", flexShrink: 0 }}>
        
        {/* Profile Popover Menu like ChatGPT */}
        {isProfileMenuOpen && (
          <div 
            style={{
              position: "absolute",
              bottom: "60px",
              left: "12px",
              right: "12px",
              background: "var(--bg-tertiary)",
              border: "1px solid var(--border-color)",
              borderRadius: "16px",
              boxShadow: "0 10px 30px rgba(0, 0, 0, 0.25)",
              padding: "8px",
              zIndex: 200,
              display: "flex",
              flexDirection: "column",
              gap: "4px"
            }}
          >
            {/* User details header */}
            <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 12px" }}>
              <div style={{
                width: "28px",
                height: "28px",
                borderRadius: "50%",
                background: "var(--accent-gradient)",
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: "700",
                fontSize: "12px",
                flexShrink: 0
              }}>
                {userInitials}
              </div>
              <div style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
                <span style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-primary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {userName}
                </span>
                <span style={{ fontSize: "10px", color: "var(--text-secondary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {userEmail}
                </span>
              </div>
            </div>

            <div style={{ height: "1px", background: "var(--border-color-subtle)", margin: "4px 0" }} />

            {/* Profile option */}
            <button
              onClick={() => {
                setIsProfileMenuOpen(false);
                navigate("/profile");
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "8px 12px",
                background: "transparent",
                border: "none",
                borderRadius: "8px",
                color: "var(--text-primary)",
                fontSize: "12px",
                cursor: "pointer",
                textAlign: "left",
                transition: "background 0.15s ease"
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = "var(--bg-card)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
            >
              <span style={{ fontSize: "14px" }}>👤</span>
              Profile
            </button>

            {/* Settings option */}
            <button
              onClick={() => {
                setIsProfileMenuOpen(false);
                navigate("/settings");
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "8px 12px",
                background: "transparent",
                border: "none",
                borderRadius: "8px",
                color: "var(--text-primary)",
                fontSize: "12px",
                cursor: "pointer",
                textAlign: "left",
                transition: "background 0.15s ease"
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = "var(--bg-card)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
            >
              <span style={{ fontSize: "14px" }}>⚙</span>
              Settings
            </button>

            <div style={{ height: "1px", background: "var(--border-color-subtle)", margin: "4px 0" }} />

            {/* Log out option */}
            <button
              onClick={() => {
                setIsProfileMenuOpen(false);
                authAPI.logout();
                navigate("/login");
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "8px 12px",
                background: "transparent",
                border: "none",
                borderRadius: "8px",
                color: "var(--emotion-color)",
                fontSize: "12px",
                cursor: "pointer",
                textAlign: "left",
                transition: "background 0.15s ease"
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = "var(--bg-card)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
            >
              <span style={{ fontSize: "14px" }}>↳</span>
              Log out
            </button>
          </div>
        )}

        {/* Profile Pill Trigger Button stuck to the bottom */}
        <div 
          onClick={() => setIsProfileMenuOpen(prev => !prev)}
          className={`dashboard-nav-item ${isProfileMenuOpen || location.pathname === "/profile" ? "active" : ""}`}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            padding: "14px 18px",
            borderRadius: "0",
            cursor: "pointer",
            width: "100%",
            height: "auto",
            border: "none",
            borderTop: "1px solid var(--border-color-subtle)",
            background: isProfileMenuOpen || location.pathname === "/profile" ? "var(--accent-transparent)" : "transparent"
          }}
        >
          <div style={{
            width: "32px",
            height: "32px",
            borderRadius: "50%",
            background: "var(--accent-gradient)",
            color: "#ffffff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: "700",
            fontSize: "13px",
            flexShrink: 0
          }}>
            {userInitials}
          </div>
          <div style={{ display: "flex", flexDirection: "column", overflow: "hidden", flexGrow: 1, textAlign: "left" }}>
            <span style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-primary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", lineHeight: "1.2" }}>
              {userName}
            </span>
            <span style={{ fontSize: "11px", color: "var(--text-secondary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", lineHeight: "1.2" }}>
              {userEmail}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
