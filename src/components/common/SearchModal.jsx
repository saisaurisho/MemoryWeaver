import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Search, UserRound, X, Loader2, UserPlus, Check, Clock } from "lucide-react";
import { usersAPI, friendsAPI } from "../../services/api";

const DEBOUNCE_MS = 350;

function SearchModal({ isOpen, onClose }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [friendStatuses, setFriendStatuses] = useState({}); // { userId: { status, direction, friendshipId } }
  const navigate = useNavigate();
  const debounceRef = useRef(null);
  const requestIdRef = useRef(0); // guards against out-of-order responses

  // Debounced search on every keystroke
  useEffect(() => {
    if (!isOpen) return;

    const trimmed = query.trim();
    clearTimeout(debounceRef.current);

    if (!trimmed) {
      const timer = setTimeout(() => {
        setResults([]);
        setError(null);
        setLoading(false);
      }, 0);
      return () => clearTimeout(timer);
    }

    let loadTimer;
    const timerSet = setTimeout(() => {
      setLoading(true);
    }, 0);
    loadTimer = timerSet;

    debounceRef.current = setTimeout(() => {
      const thisRequestId = ++requestIdRef.current;
      usersAPI
        .search(trimmed)
        .then((res) => {
          if (thisRequestId !== requestIdRef.current) return; // stale response, ignore
          setResults(Array.isArray(res) ? res : []);
          setError(null);
        })
        .catch((err) => {
          if (thisRequestId !== requestIdRef.current) return;
          setError(err.message || "Search failed");
          setResults([]);
        })
        .finally(() => {
          if (thisRequestId !== requestIdRef.current) return;
          setLoading(false);
        });
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(loadTimer);
      clearTimeout(debounceRef.current);
    };
  }, [query, isOpen]);

  // Fetch friendship status for any newly loaded results
  useEffect(() => {
    if (results.length === 0) return;

    results.forEach((u) => {
      if (friendStatuses[u._id]) return; // already fetched, skip
      friendsAPI
        .status(u._id)
        .then((res) => {
          setFriendStatuses((prev) => ({ ...prev, [u._id]: res }));
        })
        .catch(() => {
          // silently ignore - button just stays in default "Add" state
        });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results]);

  // Reset state when modal closes
  useEffect(() => {
    if (!isOpen) {
      const timer = setTimeout(() => {
        setQuery("");
        setResults([]);
        setError(null);
        setFriendStatuses({});
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleViewProfile = (userId) => {
    onClose();
    navigate(`/people/${userId}`);
  };

  const handleAddFriend = async (e, userId) => {
    e.stopPropagation();

    // optimistic-ish guard: don't double fire while pending
    const current = friendStatuses[userId];
    if (current && current.status !== "none") return;

    try {
      const res = await friendsAPI.sendRequest(userId);
      setFriendStatuses((prev) => ({
        ...prev,
        [userId]: { status: "pending", direction: "outgoing", friendshipId: res._id },
      }));
    } catch (err) {
      console.error("Friend request failed:", err.message);
      setError(err.message || "Failed to send friend request");
    }
  };

  const getButtonState = (userId) => {
    const fs = friendStatuses[userId];
    if (!fs || fs.status === "none") {
      return { label: "Add", icon: <UserPlus size={18} strokeWidth={2} />, disabled: false };
    }
    if (fs.status === "accepted") {
      return { label: "Friends", icon: <Check size={16} strokeWidth={2} />, disabled: true };
    }
    if (fs.status === "pending" && fs.direction === "outgoing") {
      return { label: "Requested", icon: <Clock size={16} strokeWidth={2} />, disabled: true };
    }
    if (fs.status === "pending" && fs.direction === "incoming") {
      return { label: "Respond", icon: null, disabled: true };
    }
    return { label: "Add", icon: <UserPlus size={18} strokeWidth={2} />, disabled: false };
  };

  return (
    <div className="search-modal-backdrop" onClick={onClose}>
      <div className="search-modal-container" onClick={(e) => e.stopPropagation()}>
        <div className="search-modal-input-wrapper">
          <span className="search-icon"><Search size={18} strokeWidth={2} /></span>
          <input
            type="text"
            placeholder="Search by username or name..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          {loading && <Loader2 size={16} className="search-spinner" />}
          {query && !loading && (
            <button type="button" className="clear-query" onClick={() => setQuery("")}>
              <X size={16} strokeWidth={2} />
            </button>
          )}
        </div>

        <div className="search-modal-results">
          {error && <p className="search-error">{error}</p>}

          {!loading && !error && query.trim() && results.length === 0 && (
            <p className="search-empty">{`No users found for "${query}"`}</p>
          )}

          {!query.trim() && !loading && (
            <p className="search-empty">Search for people by username or name</p>
          )}

          {results.length > 0 && (
            <div className="search-section">
              <p className="search-label">PEOPLE</p>
              {results.map((u) => {
                const btn = getButtonState(u._id);
                return (
                  <div key={u._id} className="search-item" onClick={() => handleViewProfile(u._id)}>
                    {u.profilePicture ? (
                      <img src={u.profilePicture} alt={u.name} className="search-item-avatar" />
                    ) : (
                      <UserRound size={20} strokeWidth={2} style={{ flexShrink: 0 }} />
                    )}
                    <div className="search-item-info">
                      <strong>{u.displayName || u.name}</strong>
                      <span>{u.username ? `@${u.username}` : ""}</span>
                    </div>
                    <button
                      type="button"
                      className="search-item-add-btn"
                      disabled={btn.disabled}
                      onClick={(e) => handleAddFriend(e, u._id)}
                      title={btn.label}
                    >
                      {btn.icon}
                      <span className="search-item-add-btn-label">{btn.label}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default SearchModal;