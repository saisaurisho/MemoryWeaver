import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Archive, Bell, Check, CheckCircle2, Clock3,
  ShieldCheck, Sparkles, Trash2, UsersRound, X,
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
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    notificationsAPI.list()
      .then((data) => {
        if (active) setNotifications((Array.isArray(data) ? data : []).map(apiNotificationToCard));
      })
      .catch(() => {})
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    localStorage.setItem("mw-notification-unread", String(notifications.filter((item) => item.unread && !item.archived).length));
    window.dispatchEvent(new Event("mw-notifications-changed"));
  }, [notifications]);

  const visibleNotifications = useMemo(() => notifications.filter((item) => {
    if (item.archived) return false;
    if (filter === "all") return true;
    if (filter === "unread") return item.unread;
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
    try {
      if (accepted) {
        await friendsAPI.accept(item.friendshipId);
      } else {
        await friendsAPI.reject(item.friendshipId);
      }
      updateNotification(item.id, { unread: false, resolved: accepted ? "accepted" : "declined" });
      notificationsAPI.markRead(item.id).catch(() => {});
    } catch (err) {
      console.error("Failed to resolve friend request:", err.message);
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
                {selected.has(item.id) ? <CheckCircle2 size={19} /> : <span />}
              </button>
              <div className={`notification-icon ${item.category}`}>{iconFor(item.category)}</div>
              <div className="notification-content">
                <div className="notification-card-title"><h3>{item.title}</h3>{item.unread && <span className="notification-unread-dot" aria-label="Unread" />}</div>
                <p>{item.description}</p>
                <div className="notification-meta"><Clock3 size={14} /> {item.time}</div>
                {item.category === "requests" && !item.resolved && (
                  <div className="notification-actions" onClick={(event) => event.stopPropagation()}>
                    <button className="primary-button compact" onClick={() => resolveRequest(item, true)}><Check size={15} /> Accept</button>
                    <button className="secondary-button compact" onClick={() => resolveRequest(item, false)}><X size={15} /> Decline</button>
                  </div>
                )}
                {item.resolved && <span className="notification-resolved"><CheckCircle2 size={15} /> Request {item.resolved}</span>}
              </div>
            </article>
          ))}
          {!visibleNotifications.length && !loading && (
            <div className="notifications-empty"><Bell size={34} /><h3>You&apos;re all caught up.</h3><p>No notifications match this view right now.</p></div>
          )}
        </div>
      </section>
    </AppLayout>
  );
}

export default NotificationsPage;