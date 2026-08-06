import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bell, Search, Plus } from "lucide-react";

function PageHeader({ title, subtitle, onOpenSearch, onOpenAddModal }) {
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
    if (path.startsWith("/people")) return "Search people... (Ctrl+K)";
    if (path.startsWith("/places")) return "Search places... (Ctrl+K)";
    if (path.startsWith("/sources")) return "Search sources... (Ctrl+K)";
    if (path.startsWith("/timeline")) return "Search timeline... (Ctrl+K)";
    if (path.startsWith("/settings")) return "Search settings... (Ctrl+K)";
    if (path.startsWith("/profile")) return "Search profile... (Ctrl+K)";
    return "Search memories... (Ctrl+K)";
  };

  return (
    <header className="page-header">
      <div className="page-header-copy">
        <p className="page-header-kicker">{subtitle || "MULTIMODAL MEMORY SPACE"}</p>
        <h1 className="page-header-title">{title || "Welcome back"}</h1>
      </div>

      <div className="page-header-actions">
        <button
          className="notification-bell-button"
          aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
          onClick={() => navigate("/notifications")}
        >
          <Bell size={19} strokeWidth={2} />
          {unreadCount > 0 && <span className="notification-bell-badge">{unreadCount > 9 ? "9+" : unreadCount}</span>}
        </button>

        <button
          className="dashboard-search-button page-header-search-button"
          aria-label="Search"
          onClick={onOpenSearch}
        >
          <span className="search-icon"><Search size={18} strokeWidth={2} /></span>
          <span className="search-text">{getSearchPlaceholder()}</span>
        </button>

        <button className="add-memory-button page-header-add-button" onClick={onOpenAddModal}>
          <Plus size={18} strokeWidth={2} />
          <span className="add-text">Add Memory</span>
        </button>
      </div>
    </header>
  );
}

export default PageHeader;
