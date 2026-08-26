import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bell, Search, Plus } from "lucide-react";
import { notificationsAPI } from "../../services/api";

function PageHeader({ title, subtitle, onOpenSearch, onOpenAddModal }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchUnreadCount = () => {
    notificationsAPI
      .list()
      .then((res) => {
        const notifications = Array.isArray(res) ? res : res?.notifications || [];
        const unread = notifications.filter((n) => !n.read).length;
        setUnreadCount(unread);
      })
      .catch(() => {
        // fail silently, badge just won't update this cycle
      });
  };

  useEffect(() => {
    fetchUnreadCount();

    // Poll every 30s so the badge stays fresh without a websocket
    const interval = setInterval(fetchUnreadCount, 30000);

    // Keep supporting manual refresh triggers from elsewhere in the app
    window.addEventListener("mw-notifications-changed", fetchUnreadCount);

    return () => {
      clearInterval(interval);
      window.removeEventListener("mw-notifications-changed", fetchUnreadCount);
    };
  }, []);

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
          <span className="search-icon"><Search size={16} strokeWidth={2.5} /></span>
          <span className="search-text">{getSearchPlaceholder()}</span>
          <div className="search-shortcut">
            <kbd>Ctrl</kbd> <kbd>K</kbd>
          </div>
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