import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Search, UserRound, X, Loader2, UserPlus, Check, Clock, MapPin, Image as ImageIcon, Sparkles } from "lucide-react";
import { usersAPI, friendsAPI, searchAPI } from "../../services/api";
import { useMemSpace } from "../../context/MemSpaceContext";

const DEBOUNCE_MS = 350;

function SearchModal({ isOpen, onClose }) {
  const { resolvedActiveMemSpaceId } = useMemSpace();
  const [query, setQuery] = useState("");
  const [memories, setMemories] = useState([]);
  const [places, setPlaces] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [friendStatuses, setFriendStatuses] = useState({});
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const navigate = useNavigate();
  const debounceRef = useRef(null);
  const requestIdRef = useRef(0);
  const inputRef = useRef(null);
  const resultsRef = useRef(null);

  // Get initials for avatar fallback
  const getInitials = (name) => {
    if (!name) return "??";
    return name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2);
  };

  // Highlight matching text
  const highlightMatch = (text, query) => {
    if (!query || !text) return text;
    const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    return text.replace(regex, '<span style="color: #D8B4FE; font-weight: 600;">$1</span>');
  };

  // Rank results
  const rankResults = (items, query) => {
    if (!query) return items;
    const q = query.toLowerCase();
    return items.sort((a, b) => {
      const aName = (a.title || a.name || a.displayName || "").toLowerCase();
      const bName = (b.title || b.name || b.displayName || "").toLowerCase();
      const aUsername = (a.username || "").toLowerCase();
      const bUsername = (b.username || "").toLowerCase();

      // Exact match first
      if (aName === q && bName !== q) return -1;
      if (bName === q && aName !== q) return 1;

      // Starts with match
      if (aName.startsWith(q) && !bName.startsWith(q)) return -1;
      if (bName.startsWith(q) && !aName.startsWith(q)) return 1;

      // Username match
      if (aUsername === q && bUsername !== q) return -1;
      if (bUsername === q && aUsername !== q) return 1;

      // Contains match
      if (aName.includes(q) && !bName.includes(q)) return -1;
      if (bName.includes(q) && !aName.includes(q)) return 1;

      return 0;
    });
  };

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
        setSelectedIndex(-1);
      }, 0);
      return () => clearTimeout(timer);
    }

    const loadTimer = setTimeout(() => setLoading(true), 0);

    debounceRef.current = setTimeout(() => {
      const thisRequestId = ++requestIdRef.current;
      
      Promise.all([
        searchAPI.query(trimmed, resolvedActiveMemSpaceId).catch(() => ({ memories: [], places: [], tags: [], people: [] })),
        usersAPI.search(trimmed).catch(() => [])
      ])
      .then(([searchRes, usersRes]) => {
        if (thisRequestId !== requestIdRef.current) return;
        setMemories(rankResults(searchRes.memories || [], trimmed));
        setPlaces(rankResults(searchRes.places || [], trimmed));
        setUsers(rankResults(Array.isArray(usersRes) ? usersRes : [], trimmed));
        setError(null);
        setSelectedIndex(-1);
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
  }, [query, isOpen, resolvedActiveMemSpaceId]);

  useEffect(() => {
    if (users.length === 0) return;
    users.forEach((u) => {
      if (friendStatuses[u._id]) return;
      friendsAPI.status(u._id).then((res) => setFriendStatuses((prev) => ({ ...prev, [u._id]: res }))).catch(() => {});
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [users]);

  // Reset state when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setTimeout(() => {
        setQuery("");
        setMemories([]);
        setPlaces([]);
        setUsers([]);
        setError(null);
        setFriendStatuses({});
        setSelectedIndex(-1);
      }, 0);
    } else {
      // Focus input when opened
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  // Navigation handlers (wrapped in useCallback for stable dependencies)
  const handleViewProfile = useCallback((userId) => { onClose(); navigate(`/people/${userId}`); }, [onClose, navigate]);
  const handleViewMemory = useCallback((memId) => { onClose(); navigate(`/memories/${memId}`); }, [onClose, navigate]);
  const handleViewPlace = useCallback((placeName) => { onClose(); navigate(`/places?search=${encodeURIComponent(placeName)}`); }, [onClose, navigate]);

  const handleAddFriend = useCallback(async (e, userId) => {
    e.stopPropagation();
    const current = friendStatuses[userId];
    if (current && current.status !== "none") return;
    try {
      const res = await friendsAPI.sendRequest(userId);
      setFriendStatuses((prev) => ({ ...prev, [userId]: { status: "pending", direction: "outgoing", friendshipId: res._id } }));
    } catch (err) {
      setError(err.message || "Failed to send friend request");
    }
  }, [friendStatuses]);

  const getButtonState = useCallback((userId) => {
    const fs = friendStatuses[userId];
    if (!fs || fs.status === "none") return { label: "Add", icon: <UserPlus size={14} strokeWidth={2} />, disabled: false };
    if (fs.status === "accepted") return { label: "Friends", icon: <Check size={12} strokeWidth={2} />, disabled: true };
    if (fs.status === "pending" && fs.direction === "outgoing") return { label: "Requested", icon: <Clock size={12} strokeWidth={2} />, disabled: true };
    if (fs.status === "pending" && fs.direction === "incoming") return { label: "Respond", icon: null, disabled: true };
    return { label: "Add", icon: <UserPlus size={14} strokeWidth={2} />, disabled: false };
  }, [friendStatuses]);

  const hasResults = memories.length > 0 || places.length > 0 || users.length > 0;
  const allResults = useMemo(() => [
    ...memories.map(m => ({ type: 'memory', item: m })),
    ...places.map(p => ({ type: 'place', item: p })),
    ...users.map(u => ({ type: 'user', item: u }))
  ], [memories, places, users]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => (prev + 1) % allResults.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev => prev <= 0 ? allResults.length - 1 : prev - 1);
      } else if (e.key === 'Enter' && selectedIndex >= 0) {
        e.preventDefault();
        const selected = allResults[selectedIndex];
        if (selected.type === 'memory') handleViewMemory(selected.item._id);
        else if (selected.type === 'place') handleViewPlace(selected.item);
        else if (selected.type === 'user') handleViewProfile(selected.item._id);
      } else if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, selectedIndex, allResults, handleViewMemory, handleViewPlace, handleViewProfile, onClose]);

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(28, 18, 48, 0.48)",
        backdropFilter: "blur(16px) saturate(120%)",
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        animation: "fadeIn 180ms ease",
        padding: "16px"
      }}
      onClick={onClose}
    >
      {/* Subtle lavender radial glow */}
      <div
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          width: "100%",
          height: "100%",
          background: "radial-gradient(circle at 50% 20%, rgba(168, 85, 247, 0.14), transparent 55%)",
          pointerEvents: "none"
        }}
      />

      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "680px",
          maxHeight: "85vh",
          background: "linear-gradient(145deg, rgba(29, 24, 55, 0.98), rgba(35, 27, 63, 0.97))",
          border: "1px solid rgba(168, 85, 247, 0.30)",
          borderRadius: "22px",
          boxShadow: "0 24px 80px rgba(32, 20, 55, 0.45), 0 0 40px rgba(124, 58, 237, 0.10)",
          overflow: "hidden",
          animation: "searchModalIn 200ms ease",
          display: "flex",
          flexDirection: "column"
        }}
      >
        {/* Search Header */}
        <div
          style={{
            height: "68px",
            display: "flex",
            alignItems: "center",
            padding: "0 24px",
            borderBottom: "1px solid rgba(255, 255, 255, 0.07)",
            position: "relative"
          }}
        >
          <Search size={18} strokeWidth={2} style={{ color: "#A855F7", marginRight: "12px", flexShrink: 0 }} />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search memories, people, places..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{
              flex: 1,
              background: "transparent",
              border: "none",
              color: "#F8F5FF",
              fontSize: "15px",
              outline: "none",
              fontFamily: "inherit"
            }}
            autoFocus
          />
          {loading && (
            <Loader2 size={16} style={{ color: "#A855F7", animation: "spin 1s linear infinite", marginRight: "12px" }} />
          )}
          <button
            onClick={onClose}
            style={{
              width: "32px",
              height: "32px",
              borderRadius: "8px",
              background: "transparent",
              border: "none",
              color: "#E9D5FF",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              transition: "background 0.15s ease"
            }}
            onMouseOver={(e) => e.currentTarget.style.background = "rgba(168, 85, 247, 0.15)"}
            onMouseOut={(e) => e.currentTarget.style.background = "transparent"}
          >
            <X size={16} strokeWidth={2} />
          </button>
        </div>

        {/* Results Area */}
        <div
          ref={resultsRef}
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "0",
            maxHeight: "calc(85vh - 68px)",
            scrollbarWidth: "thin",
            scrollbarColor: "rgba(168, 85, 247, 0.3) rgba(36, 28, 65, 0.3)"
          }}
          onScroll={(e) => {
            // Smooth scrolling behavior
            e.currentTarget.style.scrollBehavior = "smooth";
          }}
        >
          {error && (
            <div style={{ padding: "40px 24px", textAlign: "center" }}>
              <Sparkles size={32} strokeWidth={1.5} style={{ color: "#A855F7", marginBottom: "12px" }} />
              <p style={{ color: "#F8F5FF", fontSize: "15px", marginBottom: "8px" }}>Something went wrong</p>
              <p style={{ color: "#A8A0BD", fontSize: "13px", marginBottom: "16px" }}>We couldn't search your memories right now.</p>
              <button
                onClick={() => setQuery("")}
                style={{
                  padding: "10px 20px",
                  borderRadius: "10px",
                  background: "rgba(168, 85, 247, 0.15)",
                  border: "1px solid rgba(168, 85, 247, 0.3)",
                  color: "#E9D5FF",
                  fontSize: "14px",
                  fontWeight: "600",
                  cursor: "pointer"
                }}
              >
                Try Again
              </button>
            </div>
          )}

          {!loading && !error && query.trim() && !hasResults && (
            <div style={{ padding: "40px 24px", textAlign: "center" }}>
              <Sparkles size={32} strokeWidth={1.5} style={{ color: "#A855F7", marginBottom: "12px" }} />
              <p style={{ color: "#F8F5FF", fontSize: "15px", marginBottom: "8px" }}>No memories found</p>
              <p style={{ color: "#A8A0BD", fontSize: "13px" }}>Nothing matches "{query}"</p>
              <p style={{ color: "#A8A0BD", fontSize: "12px", marginTop: "12px" }}>Try another name, place, or memory.</p>
            </div>
          )}

          {!query.trim() && !loading && !error && (
            <div style={{ padding: "40px 24px", textAlign: "center" }}>
              <Sparkles size={32} strokeWidth={1.5} style={{ color: "#A855F7", marginBottom: "12px" }} />
              <p style={{ color: "#F8F5FF", fontSize: "15px", marginBottom: "8px" }}>Search your memories</p>
              <p style={{ color: "#A8A0BD", fontSize: "13px", marginBottom: "20px" }}>Find memories, people, and places across your active MemSpace.</p>
              <div style={{ display: "flex", gap: "24px", justifyContent: "center" }}>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
                  <ImageIcon size={16} strokeWidth={2} style={{ color: "#A855F7" }} />
                  <span style={{ fontSize: "11px", color: "#A8A0BD", fontWeight: "600", letterSpacing: "0.05em" }}>MEMORIES</span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
                  <UserRound size={16} strokeWidth={2} style={{ color: "#A855F7" }} />
                  <span style={{ fontSize: "11px", color: "#A8A0BD", fontWeight: "600", letterSpacing: "0.05em" }}>PEOPLE</span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px" }}>
                  <MapPin size={16} strokeWidth={2} style={{ color: "#A855F7" }} />
                  <span style={{ fontSize: "11px", color: "#A8A0BD", fontWeight: "600", letterSpacing: "0.05em" }}>PLACES</span>
                </div>
              </div>
            </div>
          )}

          {loading && (
            <div style={{ padding: "40px 24px" }}>
              {[1, 2, 3].map((i) => (
                <div key={i} style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "16px",
                  padding: "12px 16px",
                  marginBottom: "8px",
                  borderRadius: "12px",
                  background: "rgba(36, 28, 65, 0.5)"
                }}>
                  <div style={{
                    width: "48px",
                    height: "48px",
                    borderRadius: "10px",
                    background: "linear-gradient(90deg, rgba(168, 85, 247, 0.2), rgba(124, 58, 237, 0.15))",
                    animation: "shimmer 1.5s infinite"
                  }} />
                  <div style={{ flex: 1 }}>
                    <div style={{
                      width: "120px",
                      height: "14px",
                      borderRadius: "4px",
                      background: "rgba(168, 85, 247, 0.15)",
                      marginBottom: "6px",
                      animation: "shimmer 1.5s infinite"
                    }} />
                    <div style={{
                      width: "80px",
                      height: "12px",
                      borderRadius: "4px",
                      background: "rgba(168, 85, 247, 0.1)",
                      animation: "shimmer 1.5s infinite"
                    }} />
                  </div>
                </div>
              ))}
            </div>
          )}

          {hasResults && (
            <>
              {memories.length > 0 && (
                <div style={{ marginBottom: "24px" }}>
                  <div style={{
                    fontSize: "12px",
                    fontWeight: "700",
                    color: "#A855F7",
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    marginBottom: "12px",
                    paddingLeft: "24px"
                  }}>
                    MEMORIES
                  </div>
                  {memories.slice(0, 8).map((m) => (
                    <div
                      key={m._id}
                      onClick={() => handleViewMemory(m._id)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "16px",
                        padding: "12px 24px",
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                        background: selectedIndex === allResults.findIndex(r => r.type === 'memory' && r.item._id === m._id)
                          ? "rgba(168, 85, 247, 0.13)"
                          : "transparent",
                        borderLeft: selectedIndex === allResults.findIndex(r => r.type === 'memory' && r.item._id === m._id)
                          ? "2px solid #A855F7"
                          : "2px solid transparent"
                      }}
                      onMouseOver={(e) => {
                        if (selectedIndex !== allResults.findIndex(r => r.type === 'memory' && r.item._id === m._id)) {
                          e.currentTarget.style.background = "rgba(168, 85, 247, 0.10)";
                          e.currentTarget.style.borderLeft = "2px solid rgba(168, 85, 247, 0.12)";
                        }
                      }}
                      onMouseOut={(e) => {
                        if (selectedIndex !== allResults.findIndex(r => r.type === 'memory' && r.item._id === m._id)) {
                          e.currentTarget.style.background = "transparent";
                          e.currentTarget.style.borderLeft = "2px solid transparent";
                        }
                      }}
                    >
                      <div
                        style={{
                          width: "48px",
                          height: "48px",
                          borderRadius: "10px",
                          overflow: "hidden",
                          flexShrink: 0,
                          background: "rgba(36, 28, 65, 0.5)"
                        }}
                      >
                        {m.coverImage ? (
                          <img
                            src={m.coverImage}
                            alt={m.title}
                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                          />
                        ) : (
                          <div style={{
                            width: "100%",
                            height: "100%",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: "linear-gradient(135deg, #7C3AED, #A855F7)",
                            color: "#fff",
                            fontSize: "14px",
                            fontWeight: "700"
                          }}>
                            <ImageIcon size={20} strokeWidth={2} />
                          </div>
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            color: "#F8F5FF",
                            fontSize: "14px",
                            fontWeight: "600",
                            marginBottom: "4px",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap"
                          }}
                          dangerouslySetInnerHTML={{ __html: highlightMatch(m.title, query) }}
                        />
                        <div style={{ color: "#A8A0BD", fontSize: "12px" }}>
                          {m.location ? `${m.location} · ` : ""}{m.dateFormatted || ""}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {places.length > 0 && (
                <div style={{ marginBottom: "24px" }}>
                  <div style={{
                    fontSize: "12px",
                    fontWeight: "700",
                    color: "#A855F7",
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    marginBottom: "12px",
                    paddingLeft: "24px"
                  }}>
                    PLACES
                  </div>
                  {places.slice(0, 8).map((p, idx) => (
                    <div
                      key={idx}
                      onClick={() => handleViewPlace(p)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "16px",
                        padding: "12px 24px",
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                        background: selectedIndex === allResults.findIndex(r => r.type === 'place' && r.item === p)
                          ? "rgba(168, 85, 247, 0.13)"
                          : "transparent",
                        borderLeft: selectedIndex === allResults.findIndex(r => r.type === 'place' && r.item === p)
                          ? "2px solid #A855F7"
                          : "2px solid transparent"
                      }}
                      onMouseOver={(e) => {
                        if (selectedIndex !== allResults.findIndex(r => r.type === 'place' && r.item === p)) {
                          e.currentTarget.style.background = "rgba(168, 85, 247, 0.10)";
                          e.currentTarget.style.borderLeft = "2px solid rgba(168, 85, 247, 0.12)";
                        }
                      }}
                      onMouseOut={(e) => {
                        if (selectedIndex !== allResults.findIndex(r => r.type === 'place' && r.item === p)) {
                          e.currentTarget.style.background = "transparent";
                          e.currentTarget.style.borderLeft = "2px solid transparent";
                        }
                      }}
                    >
                      <MapPin size={16} strokeWidth={2} style={{ color: "#A855F7", flexShrink: 0 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            color: "#F8F5FF",
                            fontSize: "14px",
                            fontWeight: "600",
                            marginBottom: "4px",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap"
                          }}
                          dangerouslySetInnerHTML={{ __html: highlightMatch(p, query) }}
                        />
                        <div style={{ color: "#A8A0BD", fontSize: "12px" }}>
                          Recently Added
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {users.length > 0 && (
                <div style={{ marginBottom: "16px" }}>
                  <div style={{
                    fontSize: "12px",
                    fontWeight: "700",
                    color: "#A855F7",
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    marginBottom: "12px",
                    paddingLeft: "24px"
                  }}>
                    PEOPLE
                  </div>
                  {users.slice(0, 8).map((u) => {
                    const btn = getButtonState(u._id);
                    const fs = friendStatuses[u._id];
                    return (
                      <div
                        key={u._id}
                        onClick={() => handleViewProfile(u._id)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "16px",
                          padding: "12px 24px",
                          cursor: "pointer",
                          transition: "all 0.15s ease",
                          background: selectedIndex === allResults.findIndex(r => r.type === 'user' && r.item._id === u)
                            ? "rgba(168, 85, 247, 0.13)"
                            : "transparent",
                          borderLeft: selectedIndex === allResults.findIndex(r => r.type === 'user' && r.item._id === u)
                            ? "2px solid #A855F7"
                            : "2px solid transparent"
                        }}
                        onMouseOver={(e) => {
                          if (selectedIndex !== allResults.findIndex(r => r.type === 'user' && r.item._id === u)) {
                            e.currentTarget.style.background = "rgba(168, 85, 247, 0.10)";
                            e.currentTarget.style.borderLeft = "2px solid rgba(168, 85, 247, 0.12)";
                          }
                        }}
                        onMouseOut={(e) => {
                          if (selectedIndex !== allResults.findIndex(r => r.type === 'user' && r.item._id === u)) {
                            e.currentTarget.style.background = "transparent";
                            e.currentTarget.style.borderLeft = "2px solid transparent";
                          }
                        }}
                      >
                        <div
                          style={{
                            width: "44px",
                            height: "44px",
                            borderRadius: "50%",
                            overflow: "hidden",
                            flexShrink: 0,
                            background: "linear-gradient(135deg, #7C3AED, #A855F7)",
                            color: "#fff",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "13px",
                            fontWeight: "700"
                          }}
                        >
                          {u.profilePicture ? (
                            <img
                              src={u.profilePicture}
                              alt={u.name}
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                              onError={(e) => {
                                e.target.style.display = "none";
                                e.target.parentElement.textContent = getInitials(u.displayName || u.name);
                              }}
                            />
                          ) : (
                            getInitials(u.displayName || u.name)
                          )}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              color: "#F8F5FF",
                              fontSize: "14px",
                              fontWeight: "600",
                              marginBottom: "4px",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap"
                            }}
                            dangerouslySetInnerHTML={{ __html: highlightMatch(u.displayName || u.name, query) }}
                          />
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <span style={{ color: "#A8A0BD", fontSize: "12px" }}>
                              {u.username ? `@${u.username}` : ""}
                            </span>
                            {fs && fs.status === "accepted" && (
                              <span style={{
                                background: "rgba(168, 85, 247, 0.14)",
                                color: "#D8B4FE",
                                padding: "2px 8px",
                                borderRadius: "12px",
                                fontSize: "11px",
                                fontWeight: "600"
                              }}>
                                Friends ✓
                              </span>
                            )}
                            {fs && fs.status === "pending" && (
                              <span style={{
                                background: "rgba(255, 255, 255, 0.06)",
                                color: "#B8B0C8",
                                padding: "2px 8px",
                                borderRadius: "12px",
                                fontSize: "11px",
                                fontWeight: "600"
                              }}>
                                {fs.direction === "outgoing" ? "Requested" : "Respond"}
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={btn.disabled}
                          onClick={(e) => handleAddFriend(e, u._id)}
                          style={{
                            background: btn.disabled ? "rgba(255, 255, 255, 0.06)" : "rgba(168, 85, 247, 0.15)",
                            border: btn.disabled ? "1px solid rgba(255, 255, 255, 0.1)" : "1px solid rgba(168, 85, 247, 0.3)",
                            color: btn.disabled ? "#B8B0C8" : "#E9D5FF",
                            padding: "6px 12px",
                            borderRadius: "8px",
                            fontSize: "12px",
                            fontWeight: "600",
                            cursor: btn.disabled ? "not-allowed" : "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                            transition: "all 0.15s ease"
                          }}
                          title={btn.label}
                        >
                          {btn.icon}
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