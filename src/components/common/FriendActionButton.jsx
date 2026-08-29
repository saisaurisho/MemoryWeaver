import { useState, useEffect, useCallback } from "react";
import { UserPlus, UserCheck, Clock, Check, X, UserMinus, Loader2 } from "lucide-react";
import { friendsAPI, getCurrentUserId } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import CustomDialog from "./CustomDialog";

/**
 * Universal FriendActionButton Component
 * Handles the complete relationship lifecycle consistently across the entire app:
 * 1. Not friends -> "Add Friend"
 * 2. Request sent by current user -> "Request Sent" & "Cancel Request"
 * 3. Incoming request -> "Accept" & "Decline"
 * 4. Already friends -> "Friends" & "Remove Friend" (with confirmation)
 * 5. Self user -> cleanly hidden / no self-friendship
 */
function FriendActionButton({
  userId,
  userName = "this user",
  initialStatus = null, // { status: "none"|"pending"|"accepted"|"self", direction: "outgoing"|"incoming", friendshipId: "..." }
  size = "default", // "default" | "compact" | "large"
  showSelfBadge = false,
  onStatusChange,
  className = "",
  style = {}
}) {
  const { success, error: toastError } = useToast();
  const currentUserId = getCurrentUserId();
  const isSelf = currentUserId && userId && currentUserId.toString() === userId.toString();

  const [relationState, setRelationState] = useState(() => {
    if (isSelf) return { status: "self" };
    if (initialStatus) {
      if (typeof initialStatus === "string") {
        return { status: initialStatus, direction: "outgoing" };
      }
      return initialStatus;
    }
    return null; // Will fetch
  });

  const [loading, setLoading] = useState(!initialStatus && !isSelf);
  const [actionLoading, setActionLoading] = useState(false);
  const [showRemoveDialog, setShowRemoveDialog] = useState(false);

  // Sync relation state when initialStatus prop changes
  useEffect(() => {
    if (isSelf) {
      setRelationState({ status: "self" });
      setLoading(false);
      return;
    }
    if (initialStatus) {
      if (typeof initialStatus === "string") {
        setRelationState({ status: initialStatus, direction: "outgoing" });
      } else {
        setRelationState(initialStatus);
      }
      setLoading(false);
    }
  }, [initialStatus, isSelf]);

  // Fetch status if not provided
  useEffect(() => {
    if (isSelf || !userId) {
      setLoading(false);
      return;
    }

    let isMounted = true;
    if (!initialStatus) {
      setLoading(true);
      friendsAPI
        .status(userId)
        .then((res) => {
          if (isMounted) {
            setRelationState(res || { status: "none" });
          }
        })
        .catch(() => {
          if (isMounted) {
            setRelationState({ status: "none" });
          }
        })
        .finally(() => {
          if (isMounted) setLoading(false);
        });
    }

    // Listen for global friendship changes
    const handleGlobalChange = (e) => {
      if (!isMounted) return;
      const detail = e.detail;
      if (detail && detail.userId === userId) {
        setRelationState({
          status: detail.status,
          direction: detail.direction,
          friendshipId: detail.friendshipId
        });
      }
    };

    window.addEventListener("mw-friendship-changed", handleGlobalChange);
    return () => {
      isMounted = false;
      window.removeEventListener("mw-friendship-changed", handleGlobalChange);
    };
  }, [userId, isSelf, initialStatus]);

  const notifyChange = useCallback(
    (newState) => {
      setRelationState(newState);
      if (onStatusChange) onStatusChange(newState);
      window.dispatchEvent(
        new CustomEvent("mw-friendship-changed", {
          detail: {
            userId,
            ...newState
          }
        })
      );
    },
    [userId, onStatusChange]
  );

  // Action: Send Friend Request
  const handleSendRequest = async (e) => {
    e?.stopPropagation();
    if (actionLoading || !userId) return;
    setActionLoading(true);

    try {
      const res = await friendsAPI.sendRequest(userId);
      const newState = {
        status: "pending",
        direction: "outgoing",
        friendshipId: res?._id || res?.friendshipId
      };
      notifyChange(newState);
      success("Friend request sent!");
    } catch (err) {
      toastError(err.message || "Failed to send friend request");
    } finally {
      setActionLoading(false);
    }
  };

  // Action: Cancel Outgoing Friend Request
  const handleCancelRequest = async (e) => {
    e?.stopPropagation();
    if (actionLoading) return;
    setActionLoading(true);

    try {
      let friendshipId = relationState?.friendshipId;
      if (!friendshipId) {
        // Find friendshipId via status call if missing
        const st = await friendsAPI.status(userId);
        friendshipId = st?.friendshipId;
      }

      if (friendshipId) {
        await friendsAPI.cancelRequest(friendshipId);
      }
      const newState = { status: "none", direction: null, friendshipId: null };
      notifyChange(newState);
      success("Friend request cancelled");
    } catch (err) {
      toastError(err.message || "Failed to cancel friend request");
    } finally {
      setActionLoading(false);
    }
  };

  // Action: Accept Incoming Friend Request
  const handleAcceptRequest = async (e) => {
    e?.stopPropagation();
    if (actionLoading) return;
    setActionLoading(true);

    try {
      let friendshipId = relationState?.friendshipId;
      if (!friendshipId) {
        const st = await friendsAPI.status(userId);
        friendshipId = st?.friendshipId;
      }

      if (friendshipId) {
        await friendsAPI.accept(friendshipId);
      }
      const newState = { status: "accepted", direction: null, friendshipId };
      notifyChange(newState);
      success("Friend request accepted!");
    } catch (err) {
      toastError(err.message || "Failed to accept friend request");
    } finally {
      setActionLoading(false);
    }
  };

  // Action: Decline Incoming Friend Request
  const handleDeclineRequest = async (e) => {
    e?.stopPropagation();
    if (actionLoading) return;
    setActionLoading(true);

    try {
      let friendshipId = relationState?.friendshipId;
      if (!friendshipId) {
        const st = await friendsAPI.status(userId);
        friendshipId = st?.friendshipId;
      }

      if (friendshipId) {
        await friendsAPI.reject(friendshipId);
      }
      const newState = { status: "none", direction: null, friendshipId: null };
      notifyChange(newState);
      success("Friend request declined");
    } catch (err) {
      toastError(err.message || "Failed to decline friend request");
    } finally {
      setActionLoading(false);
    }
  };

  // Action: Remove Friend (Confirmed)
  const handleRemoveFriend = async () => {
    setShowRemoveDialog(false);
    if (actionLoading) return;
    setActionLoading(true);

    try {
      let friendshipId = relationState?.friendshipId;
      if (!friendshipId) {
        // Query friends list or status to find friendshipId
        const st = await friendsAPI.status(userId);
        friendshipId = st?.friendshipId;
      }

      if (friendshipId) {
        await friendsAPI.remove(friendshipId);
      }
      const newState = { status: "none", direction: null, friendshipId: null };
      notifyChange(newState);
      success(`Removed ${userName} from friends`);
    } catch (err) {
      toastError(err.message || "Failed to remove friend");
    } finally {
      setActionLoading(false);
    }
  };

  // If viewing own profile or self
  if (isSelf || relationState?.status === "self") {
    if (showSelfBadge) {
      return (
        <span
          className="badge-self"
          style={{
            display: "inline-flex",
            alignItems: "center",
            padding: size === "compact" ? "3px 8px" : "6px 12px",
            background: "rgba(168, 85, 247, 0.12)",
            color: "var(--accent-primary, #a855f7)",
            borderRadius: "12px",
            fontSize: size === "compact" ? "11px" : "13px",
            fontWeight: "600",
            ...style
          }}
        >
          You
        </span>
      );
    }
    return null;
  }

  // Initial loading skeleton
  if (loading) {
    return (
      <button
        type="button"
        disabled
        className={`secondary-button compact ${className}`}
        style={{
          opacity: 0.5,
          cursor: "default",
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          ...style
        }}
      >
        <Loader2 size={13} className="spin" />
        {size !== "compact" && <span>Loading...</span>}
      </button>
    );
  }

  const isCompact = size === "compact";
  const status = relationState?.status || "none";
  const direction = relationState?.direction;

  // 1. NOT FRIENDS STATE
  if (status === "none" || status === "rejected") {
    return (
      <button
        type="button"
        disabled={actionLoading}
        onClick={handleSendRequest}
        className={`primary-button ${isCompact ? "compact" : ""} ${className}`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: isCompact ? "4px" : "8px",
          padding: isCompact ? "6px 12px" : "8px 18px",
          fontSize: isCompact ? "12px" : "14px",
          cursor: actionLoading ? "not-allowed" : "pointer",
          opacity: actionLoading ? 0.7 : 1,
          ...style
        }}
      >
        {actionLoading ? (
          <Loader2 size={isCompact ? 13 : 15} className="spin" />
        ) : (
          <UserPlus size={isCompact ? 13 : 15} strokeWidth={2} />
        )}
        <span>{actionLoading ? "Sending..." : "Add Friend"}</span>
      </button>
    );
  }

  // 2. REQUEST SENT (OUTGOING PENDING)
  if (status === "pending" && direction === "outgoing") {
    return (
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          ...style
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "5px",
            background: "rgba(255, 255, 255, 0.08)",
            color: "var(--text-secondary, #B8B0C8)",
            border: "1px solid rgba(255, 255, 255, 0.12)",
            padding: isCompact ? "5px 10px" : "7px 14px",
            borderRadius: "8px",
            fontSize: isCompact ? "12px" : "13px",
            fontWeight: "600"
          }}
        >
          <Clock size={isCompact ? 12 : 14} strokeWidth={2} />
          {isCompact ? "Sent" : "Request Sent"}
        </span>

        <button
          type="button"
          disabled={actionLoading}
          onClick={handleCancelRequest}
          title="Cancel Friend Request"
          className={`secondary-button ${isCompact ? "compact" : ""}`}
          style={{
            padding: isCompact ? "5px 8px" : "7px 12px",
            fontSize: isCompact ? "11px" : "13px",
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            color: "#f87171",
            borderColor: "rgba(239, 68, 68, 0.3)",
            background: "rgba(239, 68, 68, 0.06)",
            cursor: actionLoading ? "not-allowed" : "pointer"
          }}
        >
          {actionLoading ? (
            <Loader2 size={12} className="spin" />
          ) : (
            <X size={13} strokeWidth={2} />
          )}
          <span>Cancel</span>
        </button>
      </div>
    );
  }

  // 3. INCOMING REQUEST PENDING
  if (status === "pending" && direction === "incoming") {
    return (
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          ...style
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          disabled={actionLoading}
          onClick={handleAcceptRequest}
          className={`primary-button ${isCompact ? "compact" : ""}`}
          style={{
            padding: isCompact ? "5px 10px" : "8px 16px",
            fontSize: isCompact ? "12px" : "13px",
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            background: "linear-gradient(135deg, #10b981, #059669)",
            borderColor: "transparent",
            cursor: actionLoading ? "not-allowed" : "pointer"
          }}
        >
          {actionLoading ? (
            <Loader2 size={12} className="spin" />
          ) : (
            <Check size={13} strokeWidth={2.5} />
          )}
          <span>Accept</span>
        </button>

        <button
          type="button"
          disabled={actionLoading}
          onClick={handleDeclineRequest}
          className={`secondary-button ${isCompact ? "compact" : ""}`}
          style={{
            padding: isCompact ? "5px 8px" : "8px 12px",
            fontSize: isCompact ? "12px" : "13px",
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            color: "var(--text-secondary)",
            cursor: actionLoading ? "not-allowed" : "pointer"
          }}
        >
          <X size={13} strokeWidth={2} />
          <span>Decline</span>
        </button>
      </div>
    );
  }

  // 4. ALREADY FRIENDS STATE
  if (status === "accepted") {
    return (
      <>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            ...style
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              background: "rgba(34, 197, 94, 0.12)",
              color: "#22c55e",
              border: "1px solid rgba(34, 197, 94, 0.25)",
              padding: isCompact ? "5px 10px" : "7px 14px",
              borderRadius: "8px",
              fontSize: isCompact ? "12px" : "13px",
              fontWeight: "600"
            }}
          >
            <Check size={isCompact ? 12 : 14} strokeWidth={2.5} />
            Friends
          </span>

          <button
            type="button"
            disabled={actionLoading}
            onClick={(e) => {
              e.stopPropagation();
              setShowRemoveDialog(true);
            }}
            title={`Remove ${userName} from friends`}
            className={`secondary-button ${isCompact ? "compact" : ""}`}
            style={{
              padding: isCompact ? "5px 8px" : "7px 12px",
              fontSize: isCompact ? "11px" : "13px",
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              color: "var(--text-muted)",
              borderColor: "var(--border-color)",
              background: "transparent",
              cursor: actionLoading ? "not-allowed" : "pointer"
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.color = "#ef4444";
              e.currentTarget.style.borderColor = "rgba(239, 68, 68, 0.4)";
              e.currentTarget.style.background = "rgba(239, 68, 68, 0.08)";
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.color = "var(--text-muted)";
              e.currentTarget.style.borderColor = "var(--border-color)";
              e.currentTarget.style.background = "transparent";
            }}
          >
            {actionLoading ? (
              <Loader2 size={12} className="spin" />
            ) : (
              <UserMinus size={13} strokeWidth={2} />
            )}
            <span>{isCompact ? "Remove" : "Unfriend"}</span>
          </button>
        </div>

        {/* Remove Friend Confirmation Dialog */}
        <CustomDialog
          isOpen={showRemoveDialog}
          type="confirm"
          title="Remove Friend"
          message={`Are you sure you want to remove ${userName} from your friends? They will no longer be able to view your shared memories.`}
          confirmText="Remove Friend"
          cancelText="Keep Friend"
          onConfirm={handleRemoveFriend}
          onClose={() => setShowRemoveDialog(false)}
        />
      </>
    );
  }

  return null;
}

export default FriendActionButton;
