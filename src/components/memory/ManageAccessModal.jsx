import { useState, useEffect } from "react";
import { X, ShieldOff, Loader2 } from "lucide-react";
import { memoriesAPI } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import { getDefaultAvatar } from "../../utils/avatar";

function ManageAccessModal({ memoryId, onClose }) {
  const { success, error: toastError } = useToast();
  const [friends, setFriends] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchFriends = async () => {
      try {
        setLoading(true);
        const data = await memoriesAPI.getRestrictions(memoryId);
        setFriends(data);
      } catch (err) {
        console.error("Failed to load friends list", err);
        setError(err.message || "Failed to load friends");
      } finally {
        setLoading(false);
      }
    };
    fetchFriends();
  }, [memoryId]);

  function toggleRestricted(friendId) {
    setFriends((prev) =>
      prev.map((f) =>
        f._id === friendId ? { ...f, restricted: !f.restricted } : f
      )
    );
  }

  async function handleSave() {
    setSaving(true);
    setError("");
    try {
      const restrictedUsers = friends.filter((f) => f.restricted).map((f) => f._id);
      await memoriesAPI.updateRestrictions(memoryId, restrictedUsers);
      success("Access restrictions updated");
      onClose();
    } catch (err) {
      console.error("Failed to save restrictions", err);
      setError(err.message || "Failed to save changes");
      toastError(err.message || "Failed to save changes");
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-overlay"
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}
      onClick={onClose}
    >
      <div
        className="modal-content"
        style={{
          background: "var(--bg-card)",
          borderRadius: "16px",
          padding: "24px",
          width: "420px",
          maxWidth: "90vw",
          maxHeight: "80vh",
          overflowY: "auto",
          border: "1px solid var(--border-color)",
          boxShadow: "var(--shadow-lg)",
          backdropFilter: "blur(10px)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
          <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
            <ShieldOff size={18} strokeWidth={2} />
            Manage Access
          </h3>
          <button
            onClick={onClose}
            style={{ background: "transparent", border: "none", cursor: "pointer", color: "var(--text-secondary)" }}
          >
            <X size={20} />
          </button>
        </div>
        <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginTop: 0, marginBottom: "16px" }}>
          All your friends can view this memory by default. Toggle a friend off to hide it from them.
        </p>

        {loading ? (
          <div style={{ textAlign: "center", padding: "30px", color: "var(--text-secondary)" }}>
            <Loader2 size={20} className="spin" /> Loading friends...
          </div>
        ) : friends.length === 0 ? (
          <div style={{ textAlign: "center", padding: "30px", color: "var(--text-secondary)" }}>
            You don't have any friends yet.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {friends.map((friend) => (
              <div
                key={friend._id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "10px 12px",
                  background: "var(--bg-tertiary)",
                  borderRadius: "10px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  {(() => {
                    const defaultAvatar = getDefaultAvatar(friend.name || "Friend");
                    return (
                      <img
                        src={friend.profilePicture || defaultAvatar}
                        alt={friend.name}
                        style={{ width: "32px", height: "32px", borderRadius: "50%", objectFit: "cover" }}
                        onError={(e) => {
                          if (e.target.src !== defaultAvatar) {
                            e.target.src = defaultAvatar;
                          }
                        }}
                      />
                    );
                  })()}
                  <span style={{ fontSize: "0.9rem" }}>{friend.name}</span>
                </div>

                <label style={{ display: "inline-flex", alignItems: "center", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={!friend.restricted}
                    onChange={() => toggleRestricted(friend._id)}
                    style={{ display: "none" }}
                  />
                  <span
                    style={{
                      fontSize: "0.78rem",
                      fontWeight: 600,
                      padding: "6px 12px",
                      borderRadius: "20px",
                      background: friend.restricted ? "rgba(220, 38, 38, 0.15)" : "rgba(34, 197, 94, 0.15)",
                      color: friend.restricted ? "#dc2626" : "#22c55e",
                      border: friend.restricted ? "1px solid rgba(220, 38, 38, 0.3)" : "1px solid rgba(34, 197, 94, 0.3)",
                      transition: "all 0.2s ease",
                    }}
                  >
                    {friend.restricted ? "Restricted" : "Can View"}
                  </span>
                </label>
              </div>
            ))}
          </div>
        )}

        {error && (
          <p style={{ color: "#dc2626", fontSize: "0.85rem", marginTop: "12px" }}>{error}</p>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
          <button
            onClick={onClose}
            disabled={saving}
            className="secondary-button compact"
            style={{ padding: "8px 16px", opacity: saving ? 0.6 : 1 }}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || loading}
            className="primary-button compact"
            style={{ padding: "8px 16px", opacity: saving ? 0.6 : 1 }}
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ManageAccessModal;