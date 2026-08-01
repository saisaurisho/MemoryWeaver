
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bell, Search, Plus } from "lucide-react";

function Topbar({ title, subtitle, onOpenSearch, onOpenAddModal }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(() => Number(localStorage.getItem("mw-notification-unread") || 3));

  useEffect(() => {
    const refreshUnreadCount = () => setUnreadCount(Number(localStorage.getItem("mw-notification-unread") || 0));
    window.addEventListener("mw-notifications-changed", refreshUnreadCount);
    return () => window.removeEventListener("mw-notifications-changed", refreshUnreadCount);
  }, []);

  const getSearchPlaceholder = () => {
    const path = location.pathname;
    if (path.startsWith("/people")) return "Search people... (⌘K)";
    if (path.startsWith("/places")) return "Search places... (⌘K)";
    if (path.startsWith("/sources")) return "Search sources... (⌘K)";
    if (path.startsWith("/timeline")) return "Search timeline... (⌘K)";
    if (path.startsWith("/settings")) return "Search settings... (⌘K)";
    if (path.startsWith("/profile")) return "Search profile... (⌘K)";
    return "Search memories... (⌘K)";
  };

  return (
    <header className="dashboard-topbar">
      <div>
        <p className="dashboard-date">{subtitle || "MULTIMODAL MEMORY SPACE"}</p>
        <h1>{title || "Welcome back"}</h1>
      </div>

      <div className="dashboard-top-actions">
        <button className="notification-bell-button" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`} onClick={() => navigate("/notifications")}>
          <Bell size={19} strokeWidth={2} />
          {unreadCount > 0 && <span className="notification-bell-badge">{unreadCount > 9 ? "9+" : unreadCount}</span>}
        </button>
        <button
          className="dashboard-search-button"
          aria-label="Search"
          onClick={onOpenSearch}
        >
          <span className="search-icon"><Search size={18} strokeWidth={2} /></span>
          <span className="search-text">{getSearchPlaceholder()}</span>
        </button>

        <button className="add-memory-button" onClick={onOpenAddModal}>
          <Plus size={18} strokeWidth={2} />
          <span className="add-text">Add Memory</span>
        </button>
      </div>
    </header>
  );
}

export default Topbar;
