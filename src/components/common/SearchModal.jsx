import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Search, UserRound, X, Loader2, UserPlus, Check, Clock } from "lucide-react";
import { usersAPI, friendsAPI, searchAPI } from "../../services/api";

const DEBOUNCE_MS = 350;

function SearchModal({ isOpen, onClose }) {
  const [query, setQuery] = useState("");
  const [memories, setMemories] = useState([]);
  const [places, setPlaces] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [friendStatuses, setFriendStatuses] = useState({});
  const navigate = useNavigate();
  const debounceRef = useRef(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!isOpen) return;

    const trimmed = query.trim();
    clearTimeout(debounceRef.current);

    if (!trimmed) {
      const timer = setTimeout(() => {
        setMemories([]);
        setPlaces([]);
        setUsers([]);
        setError(null);
        setLoading(false);
      }, 0);
      return () => clearTimeout(timer);
    }

    const loadTimer = setTimeout(() => setLoading(true), 0);

    debounceRef.current = setTimeout(() => {
      const thisRequestId = ++requestIdRef.current;
      
      Promise.all([
        searchAPI.query(trimmed).catch(() => ({ memories: [], places: [], tags: [], people: [] })),
        usersAPI.search(trimmed).catch(() => [])
      ])
      .then(([searchRes, usersRes]) => {
        if (thisRequestId !== requestIdRef.current) return;
        setMemories(searchRes.memories || []);
        setPlaces(searchRes.places || []);
        setUsers(Array.isArray(usersRes) ? usersRes : []);
        setError(null);
      })
      .catch((err) => {
        if (thisRequestId !== requestIdRef.current) return;
        setError(err.message || "Search failed");
        setMemories([]);
        setPlaces([]);
        setUsers([]);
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

  useEffect(() => {
    if (users.length === 0) return;
    users.forEach((u) => {
      if (friendStatuses[u._id]) return;
      friendsAPI.status(u._id).then((res) => setFriendStatuses((prev) => ({ ...prev, [u._id]: res }))).catch(() => {});
    });
  }, [users]);

  useEffect(() => {
    if (!isOpen) {
      setQuery(""); setMemories([]); setPlaces([]); setUsers([]); setError(null); setFriendStatuses({});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleViewProfile = (userId) => { onClose(); navigate(`/people/${userId}`); };
  const handleViewMemory = (memId) => { onClose(); navigate(`/memories/${memId}`); };
  const handleViewPlace = (placeName) => { onClose(); navigate(`/places?search=${encodeURIComponent(placeName)}`); };

  const handleAddFriend = async (e, userId) => {
    e.stopPropagation();
    const current = friendStatuses[userId];
    if (current && current.status !== "none") return;
    try {
      const res = await friendsAPI.sendRequest(userId);
      setFriendStatuses((prev) => ({ ...prev, [userId]: { status: "pending", direction: "outgoing", friendshipId: res._id } }));
    } catch (err) {
      setError(err.message || "Failed to send friend request");
    }
  };

  const getButtonState = (userId) => {
    const fs = friendStatuses[userId];
    if (!fs || fs.status === "none") return { label: "Add", icon: <UserPlus size={18} strokeWidth={2} />, disabled: false };
    if (fs.status === "accepted") return { label: "Friends", icon: <Check size={16} strokeWidth={2} />, disabled: true };
    if (fs.status === "pending" && fs.direction === "outgoing") return { label: "Requested", icon: <Clock size={16} strokeWidth={2} />, disabled: true };
    if (fs.status === "pending" && fs.direction === "incoming") return { label: "Respond", icon: null, disabled: true };
    return { label: "Add", icon: <UserPlus size={18} strokeWidth={2} />, disabled: false };
  };

  const hasResults = memories.length > 0 || places.length > 0 || users.length > 0;

  return (
    <div className="search-modal-backdrop" onClick={onClose}>
      <div className="search-modal-container" onClick={(e) => e.stopPropagation()}>
        <div className="search-modal-input-wrapper">
          <span className="search-icon"><Search size={18} strokeWidth={2} /></span>
          <input type="text" placeholder="Search memories, people, places..." value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
          {loading && <Loader2 size={16} className="search-spinner" />}
          {query && !loading && (
            <button type="button" className="clear-query" onClick={() => setQuery("")}>
              <X size={16} strokeWidth={2} />
            </button>
          )}
        </div>

        <div className="search-modal-results">
          {error && <p className="search-error">{error}</p>}
          {!loading && !error && query.trim() && !hasResults && <p className="search-empty">No results found for "{query}"</p>}
          {!query.trim() && !loading && <p className="search-empty">Type to search across your memories, places, and people</p>}

          {hasResults && (
            <>
              {memories.length > 0 && (
                <div className="search-section">
                  <p className="search-label">MEMORIES</p>
                  {memories.slice(0, 5).map((m) => (
                    <div key={m._id} className="search-item" onClick={() => handleViewMemory(m._id)}>
                      <div className="search-item-info">
                        <strong>{m.title}</strong>
                        <span>{m.location ? `${m.location} • ` : ""}{m.dateFormatted || ""}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {places.length > 0 && (
                <div className="search-section">
                  <p className="search-label">PLACES</p>
                  {places.slice(0, 5).map((p, i) => (
                    <div key={i} className="search-item" onClick={() => handleViewPlace(p)}>
                      <div className="search-item-info">
                        <strong>{p}</strong>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {users.length > 0 && (
                <div className="search-section">
                  <p className="search-label">PEOPLE</p>
                  {users.slice(0, 5).map((u) => {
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
                        <button type="button" className="search-item-add-btn" disabled={btn.disabled} onClick={(e) => handleAddFriend(e, u._id)} title={btn.label}>
                          {btn.icon}
                          <span className="search-item-add-btn-label">{btn.label}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default SearchModal;