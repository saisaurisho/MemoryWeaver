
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

  // Handle Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        onOpenSearch?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onOpenSearch]);

  const getSearchPlaceholder = () => {
    const path = location.pathname;
    if (path.startsWith("/people")) return "Search people...";
    if (path.startsWith("/places")) return "Search places...";
    if (path.startsWith("/ask-memory-weaver")) return "Search Ask MemoryWeaver...";
    if (path.startsWith("/timeline")) return "Search timeline...";
    if (path.startsWith("/settings")) return "Search settings...";
    if (path.startsWith("/profile")) return "Search profile...";
    return "Search memories...";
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
          title="Search (Ctrl+K)"
        >
          <span className="search-icon"><Search size={16} strokeWidth={2} /></span>
          <span className="search-text">{getSearchPlaceholder()}</span>
          <span className="search-shortcut">Ctrl K</span>
        </button>

        <button className="add-memory-button" onClick={onOpenAddModal} aria-label="Add new memory">
          <Plus size={16} strokeWidth={2} />
          <span className="add-text">Add Memory</span>
        </button>
      </div>
    </header>
  );
}

export default Topbar;
