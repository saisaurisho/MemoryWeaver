import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { authAPI } from "../../services/api";

function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [userProfile, setUserProfile] = useState(null);

  useEffect(() => {
    async function loadProfile() {
      try {
        const data = await authAPI.getProfile();
        if (data && data.user) {
          setUserProfile(data.user);
        }
      } catch (err) {
        // Fallback silently
      }
    }
    loadProfile();
  }, []);

  const userInitials = userProfile?.name
    ? userProfile.name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2)
    : "G";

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

  return (
    <aside className="dashboard-sidebar">
      <Link to="/dashboard" className="dashboard-logo">
        <span className="dashboard-logo-icon">◈</span>
        MemoryWeaver
      </Link>

      <nav className="dashboard-nav">
        <p className="dashboard-nav-label">MEMORY SPACE</p>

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

      <div className="dashboard-sidebar-bottom">
        <button
          className={`dashboard-nav-item ${location.pathname === "/settings" ? "active" : ""}`}
          onClick={() => navigate("/settings")}
        >
          <span className="dashboard-nav-icon">⚙</span>
          <span className="nav-item-text">Settings</span>
        </button>

        <div className="dashboard-user clickable" onClick={() => navigate("/profile")}>
          <div className="dashboard-avatar">{userInitials}</div>
          <div className="dashboard-user-info">
            <strong>{userProfile?.name || "Guest User"}</strong>
            <span>{userProfile?.email || "guest@memoryweaver.com"}</span>
          </div>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
