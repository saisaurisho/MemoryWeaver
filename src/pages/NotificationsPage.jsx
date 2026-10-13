import { useEffect, useMemo, useState, useCallback } from "react";
import {
  Archive, Bell, Check, CheckCircle2, Clock3,
  ShieldCheck, Sparkles, Trash2, UsersRound, X,
  AlertCircle, RefreshCw,
} from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import { notificationsAPI, friendsAPI } from "../services/api";

const FILTERS = [
  ["all", "All"], ["unread", "Unread"], ["requests", "Friend Requests"],
  ["ai", "AI"], ["system", "System"],
];

function iconFor(category) {
  const props = { size: 19, strokeWidth: 2 };
  if (category === "requests") return <UsersRound {...props} />;
  if (category === "ai") return <Sparkles {...props} />;
  return <ShieldCheck {...props} />;
}

function apiNotificationToCard(notification) {
  const category = notification.type === "friend_request" ? "requests"
    : notification.type === "success" ? "ai"
    : "system";

  return {
    id: notification._id,
    category,
    title: notification.type === "friend_request" ? "New friend request" : notification.message,
    description: notification.type === "friend_request" ? notification.message : "",
    time: notification.createdAt
      ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(notification.createdAt))
      : "Just now",
    unread: !notification.read,
    friendshipId: notification.friendshipId || null,
  };
}

function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadNotifications = useCallback(() => {
    let active = true;
    setLoading(true);
    setError(null);
    notificationsAPI.list()
      .then((data) => {
        if (active) setNotifications((Array.isArray(data) ? data : []).map(apiNotificationToCard));
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load notifications. Please try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const cleanup = loadNotifications();
    return cleanup;
  }, [loadNotifications]);

  useEffect(() => {
    localStorage.setItem("mw-notification-unread", String(notifications.filter((item) => item.unread && !item.archived).length));
    window.dispatchEvent(new Event("mw-notifications-changed"));
  }, [notifications]);

  const visibleNotifications = useMemo(() => notifications.filter((item) => {
    if (item.archived) return false;
    if (filter === "all") return true;
    if (filter === "unread") return item.unread && !item.resolved;
    return item.category === filter;
  }), [filter, notifications]);

  const updateNotification = (id, changes) => {
    setNotifications((items) => items.map((item) => item.id === id ? { ...item, ...changes } : item));
  };
  const markRead = (id) => {
    const item = notifications.find((notification) => notification.id === id);
    if (item?.unread) notificationsAPI.markRead(id).catch(() => {});
    updateNotification(id, { unread: false });
  };
  const markAllRead = () => {
    notifications.forEach((item) => {
      if (item.unread) notificationsAPI.markRead(item.id).catch(() => {});
    });
    setNotifications((items) => items.map((item) => ({ ...item, unread: false })));
  };
  const clearRead = () => setNotifications((items) => items.filter((item) => item.unread || item.archived));
  const deleteSelected = () => {
    selected.forEach((id) => notificationsAPI.remove(id).catch(() => {}));
    setNotifications((items) => items.filter((item) => !selected.has(item.id)));
    setSelected(new Set());
  };
  const archiveSelected = () => {
    setNotifications((items) => items.map((item) => selected.has(item.id) ? { ...item, archived: true, unread: false } : item));
    setSelected(new Set());
  };
  const toggleSelected = (id) => setSelected((items) => {
    const next = new Set(items);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  const resolveRequest = async (item, accepted) => {
    if (!item.friendshipId) return;
    
    // Disable the action buttons by setting a processing state
    updateNotification(item.id, { processing: true });
    
    try {
      if (accepted) {
        await friendsAPI.accept(item.friendshipId);
      } else {
        await friendsAPI.reject(item.friendshipId);
      }
      
      // Mark as read and update the notification state
      await notificationsAPI.markRead(item.id).catch(() => {});
      
      // Update the notification to show resolved state
      updateNotification(item.id, { 
        unread: false, 
        resolved: accepted ? "accepted" : "declined",
        processing: false
      });
      
      // Update the unread count in localStorage and notify listeners
      const currentUnread = Number(localStorage.getItem("mw-notification-unread") || 0);
      localStorage.setItem("mw-notification-unread", String(Math.max(0, currentUnread - 1)));
      window.dispatchEvent(new Event("mw-notifications-changed"));
      window.dispatchEvent(
        new CustomEvent("mw-friendship-changed", {
          detail: {
            friendshipId: item.friendshipId,
            status: accepted ? "accepted" : "none"
          }
        })
      );
      
      // Auto-archive resolved notifications after 3 seconds
      setTimeout(() => {
        updateNotification(item.id, { archived: true });
      }, 3000);
      
    } catch (err) {
      console.error("Failed to resolve friend request:", err?.message || err);
      updateNotification(item.id, { processing: false });
    }
  };

  return (
    <AppLayout title="Notifications" subtitle="YOUR MEMORYWEAVER ACTIVITY">
      <section className="notifications-page">
        <div className="notifications-heading">
          <div>
            <h2>Keep up with your memory space</h2>
            <p>Friend requests, AI progress, and account updates in one calm place.</p>
          </div>
          <div className="notifications-toolbar">
            <button className="secondary-button compact" onClick={markAllRead}><Check size={15} /> Mark all as read</button>
            <button className="notification-text-action" onClick={clearRead}>Clear read</button>
          </div>
        </div>

        <div className="notifications-filter-row" role="tablist" aria-label="Notification filters">
          {FILTERS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={filter === id} className={`notification-filter ${filter === id ? "active" : ""}`} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>

        {selected.size > 0 && (
          <div className="notification-bulk-bar">
            <span>{selected.size} selected</span>
            <div>
              <button onClick={archiveSelected}><Archive size={15} /> Archive</button>
              <button className="danger" onClick={deleteSelected}><Trash2 size={15} /> Delete</button>
            </div>
          </div>
        )}

        <div className="notification-list" aria-busy={loading}>
          {visibleNotifications.map((item) => (
            <article key={item.id} className={`notification-card ${item.unread ? "unread" : ""}`} onClick={() => markRead(item.id)}>
              <button className="notification-select" aria-label={`Select ${item.title}`} onClick={(event) => { event.stopPropagation(); toggleSelected(item.id); }}>
                {selected.has(item.id) ? <CheckCircle2 size={16} /> : <span />}
              </button>
              <div className={`notification-icon ${item.category}`}>{iconFor(item.category)}</div>
              <div className="notification-content">
                <div className="notification-card-header">
                  <h3>{item.title}</h3>
                  {item.unread && <span className="notification-unread-dot" aria-label="Unread" />}
                </div>
                {item.description && <p>{item.description}</p>}
                <div className="notification-meta"><Clock3 size={12} /> {item.time}</div>
                {item.category === "requests" && !item.resolved && (
                  <div className="notification-actions" onClick={(event) => event.stopPropagation()}>
                    <button 
                      className="primary-button compact" 
                      onClick={() => resolveRequest(item, true)}
                      disabled={item.processing}
                      style={{ opacity: item.processing ? 0.6 : 1, cursor: item.processing ? "not-allowed" : "pointer" }}
                    >
                      {item.processing ? "Processing..." : <><Check size={12} /> Accept</>}
                    </button>
                    <button 
                      className="secondary-button compact" 
                      onClick={() => resolveRequest(item, false)}
                      disabled={item.processing}
                      style={{ opacity: item.processing ? 0.6 : 1, cursor: item.processing ? "not-allowed" : "pointer" }}
                    >
                      {item.processing ? "Processing..." : <><X size={12} /> Decline</>}
                    </button>
                  </div>
                )}
                {item.resolved && (
                  <span className="notification-resolved">
                    <CheckCircle2 size={12} /> 
                    {item.resolved === "accepted" ? "You are now friends" : "Request declined"}
                  </span>
                )}
              </div>
            </article>
          ))}
          {error && !loading && (
            <div style={{
              padding: "48px 24px",
              textAlign: "center",
              background: "var(--bg-card)",
              borderRadius: "16px",
              border: "1px solid var(--border-color)",
              margin: "24px 0",
            }}>
              <AlertCircle size={32} style={{ color: "var(--color-danger, #ef4444)", margin: "0 auto 12px" }} />
              <h3 style={{ fontSize: "1.1rem", fontWeight: "600", marginBottom: "8px" }}>Unable to Load Notifications</h3>
              <p style={{ color: "var(--text-secondary)", marginBottom: "16px", fontSize: "0.9rem" }}>{error}</p>
              <button
                onClick={loadNotifications}
                className="secondary-button compact"
                style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
              >
                <RefreshCw size={14} /> Try Again
              </button>
            </div>
          )}
          {!visibleNotifications.length && !loading && !error && (
            <div className="notifications-empty">
              <Bell size={32} />
              <h3>You&apos;re all caught up.</h3>
              <p>No notifications match this view right now.</p>
            </div>
          )}
        </div>
      </section>
    </AppLayout>
  );
}

export default NotificationsPage;