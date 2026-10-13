import React, { useState, useEffect, useMemo } from "react";
import { X, Search, Check, Folder, Users, Image as ImageIcon } from "lucide-react";
import { memoriesAPI, friendsAPI } from "../../services/api";

function MemorySourcePickerModal({
  isOpen,
  onClose,
  onConfirm,
  preSelectedSources = [],
  currentMemSpaceId,
  currentUserId,
  confirmLabel = "Select",
}) {
  const [searchQuery, setSearchQuery] = useState("");
  // Local selection state inside the modal (set of IDs)
  const [selectedIds, setSelectedIds] = useState(new Set());
  // Mapping of id -> object so we retain full memory details upon confirm
  const [sourceMap, setSourceMap] = useState(new Map());

  const [ownMemories, setOwnMemories] = useState([]);
  const [friendGroups, setFriendGroups] = useState([]);
  const [loadingOwn, setLoadingOwn] = useState(false);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [errorOwn, setErrorOwn] = useState(null);
  const [errorFriends, setErrorFriends] = useState(null);

  // Sync preSelectedSources when modal opens
  useEffect(() => {
    if (isOpen) {
      const initialIds = new Set();
      const initialMap = new Map();
      preSelectedSources.forEach((s) => {
        const id = s.id || s._id;
        if (id) {
          initialIds.add(String(id));
          initialMap.set(String(id), s);
        }
      });
      setSelectedIds(initialIds);
      setSourceMap(initialMap);
      setSearchQuery("");
    }
  }, [isOpen, preSelectedSources]);

  // Load user's own memories & albums
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setLoadingOwn(true);
    setErrorOwn(null);

    memoriesAPI
      .list(currentMemSpaceId)
      .then((res) => {
        if (!isMounted) return;
        const list = Array.isArray(res) ? res : res.memories || res.data || [];
        const formatted = list.map((m) => {
          const id = String(m._id || m.id);
          const cover =
            m.coverImage ||
            (Array.isArray(m.media) && m.media[0]?.url) ||
            null;
          const count =
            Array.isArray(m.media) && m.media.length > 0
              ? m.media.length
              : m.mediaCount || 0;
          return {
            ...m,
            id,
            _id: id,
            title: m.title || "Untitled Memory",
            mediaCount: count,
            coverImage: cover,
            isFriendMemory: false,
          };
        });
        setOwnMemories(formatted);
        // Register into source map
        setSourceMap((prev) => {
          const next = new Map(prev);
          formatted.forEach((item) => next.set(item.id, item));
          return next;
        });
      })
      .catch((err) => {
        if (isMounted) setErrorOwn(err.message || "Failed to load own memories");
      })
      .finally(() => {
        if (isMounted) setLoadingOwn(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, currentMemSpaceId]);

  // Load friends' shared memories
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setLoadingFriends(true);
    setErrorFriends(null);

    friendsAPI
      .getSharedMemories()
      .then((groups) => {
        if (!isMounted) return;
        const list = Array.isArray(groups) ? groups : [];
        setFriendGroups(list);
        // Register friend memories into source map
        setSourceMap((prev) => {
          const next = new Map(prev);
          list.forEach((g) => {
            (g.memories || []).forEach((m) => {
              const id = String(m._id || m.id);
              next.set(id, { ...m, id, _id: id, isFriendMemory: true });
            });
          });
          return next;
        });
      })
      .catch((err) => {
        if (isMounted) setErrorFriends(err.message || "Failed to load friends' memories");
      })
      .finally(() => {
        if (isMounted) setLoadingFriends(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  // ESC key handler
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Toggle item selection
  const toggleItem = (item) => {
    const id = String(item.id || item._id);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });

    setSourceMap((prev) => {
      const next = new Map(prev);
      next.set(id, item);
      return next;
    });
  };

  // Confirm selection
  const handleSelectConfirm = () => {
    const selectedList = [];
    selectedIds.forEach((id) => {
      const obj = sourceMap.get(id);
      if (obj) selectedList.push(obj);
    });
    onConfirm(selectedList);
    onClose();
  };

  // Filtered own memories
  const q = searchQuery.trim().toLowerCase();
  const filteredOwnMemories = useMemo(() => {
    if (!q) return ownMemories;
    return ownMemories.filter(
      (m) =>
        m.title?.toLowerCase().includes(q) ||
        m.subtitle?.toLowerCase().includes(q) ||
        m.location?.toLowerCase().includes(q)
    );
  }, [ownMemories, q]);

  // Filtered friend groups
  const filteredFriendGroups = useMemo(() => {
    return friendGroups
      .map((g) => {
        const matchesFriendName = g.friendName?.toLowerCase().includes(q);
        const filteredMemories = (g.memories || []).filter(
          (m) =>
            matchesFriendName ||
            m.title?.toLowerCase().includes(q) ||
            m.subtitle?.toLowerCase().includes(q) ||
            m.location?.toLowerCase().includes(q)
        );
        return {
          ...g,
          memories: filteredMemories,
        };
      })
      .filter((g) => g.memories && g.memories.length > 0);
  }, [friendGroups, q]);

  // Select all own memories (respects active search filter)
  const handleSelectAllOwn = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredOwnMemories.forEach((m) => next.add(String(m.id || m._id)));
      return next;
    });
    setSourceMap((prev) => {
      const next = new Map(prev);
      filteredOwnMemories.forEach((m) => next.set(String(m.id || m._id), m));
      return next;
    });
  };

  // Clear all own memories (respects active search filter)
  const handleClearAllOwn = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredOwnMemories.forEach((m) => next.delete(String(m.id || m._id)));
      return next;
    });
  };

  // Select all memories for a specific friend (respects active search filter)
  const handleSelectAllFriend = (friendMemories = []) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      friendMemories.forEach((m) => next.add(String(m.id || m._id)));
      return next;
    });
    setSourceMap((prev) => {
      const next = new Map(prev);
      friendMemories.forEach((m) => next.set(String(m.id || m._id), m));
      return next;
    });
  };

  // Clear all memories for a specific friend (respects active search filter)
  const handleClearAllFriend = (friendMemories = []) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      friendMemories.forEach((m) => next.delete(String(m.id || m._id)));
      return next;
    });
  };

  const isAllOwnSelected =
    filteredOwnMemories.length > 0 &&
    filteredOwnMemories.every((m) => selectedIds.has(String(m.id || m._id)));
  const hasOwnSelected =
    filteredOwnMemories.some((m) => selectedIds.has(String(m.id || m._id)));

  if (!isOpen) return null;

  const totalSelected = selectedIds.size;

  return (
    <div
      className="search-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Select memories"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(10, 10, 20, 0.6)",
        backdropFilter: "blur(6px)",
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div
        className="memory-source-picker-modal"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "680px",
          maxHeight: "85vh",
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          borderRadius: "18px",
          boxShadow: "var(--shadow-2xl)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          animation: "fadeIn 0.15s ease-out",
        }}
      >
        {/* ── Modal Header ── */}
        <div
          style={{
            padding: "18px 24px",
            borderBottom: "1px solid var(--border-color)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div>
            <h2
              style={{
                fontSize: "1.2rem",
                fontWeight: "700",
                color: "var(--text-primary)",
                margin: 0,
                letterSpacing: "-0.01em",
              }}
            >
              Select memories
            </h2>
            <p
              style={{
                fontSize: "0.82rem",
                color: "var(--text-muted)",
                margin: "3px 0 0 0",
              }}
            >
              Choose memories to use for video journal generation
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              background: "var(--bg-tertiary)",
              border: "1px solid var(--border-color)",
              borderRadius: "8px",
              color: "var(--text-secondary)",
              cursor: "pointer",
              padding: "6px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              transition: "all 0.15s ease",
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* ── Search Bar ── */}
        <div
          style={{
            padding: "14px 24px",
            borderBottom: "1px solid var(--border-color-subtle)",
          }}
        >
          <div
            style={{
              position: "relative",
              display: "flex",
              alignItems: "center",
            }}
          >
            <Search
              size={16}
              style={{
                position: "absolute",
                left: "12px",
                color: "var(--text-muted)",
                pointerEvents: "none",
              }}
            />
            <input
              type="text"
              placeholder="Search memories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: "100%",
                padding: "9px 12px 9px 36px",
                background: "var(--bg-tertiary)",
                border: "1px solid var(--border-color)",
                borderRadius: "10px",
                fontSize: "0.88rem",
                color: "var(--text-primary)",
                outline: "none",
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                style={{
                  position: "absolute",
                  right: "10px",
                  background: "transparent",
                  border: "none",
                  color: "var(--text-muted)",
                  cursor: "pointer",
                  padding: "4px",
                  display: "flex",
                  alignItems: "center",
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* ── Modal Body (Scrollable) ── */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "18px 24px",
            display: "flex",
            flexDirection: "column",
            gap: "24px",
          }}
        >
          {/* ──── SECTION 1: MY MEMORIES ──── */}
          <div>
            <div
              className="picker-section-header"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "10px",
              }}
            >
              <div
                style={{
                  fontSize: "0.76rem",
                  fontWeight: "700",
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  color: "var(--text-muted)",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <Folder size={14} style={{ color: "var(--accent-primary)" }} />
                <span>MY MEMORIES</span>
                <span style={{ opacity: 0.6 }}>({filteredOwnMemories.length})</span>
              </div>

              {filteredOwnMemories.length > 0 && (
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <button
                    type="button"
                    onClick={handleSelectAllOwn}
                    disabled={isAllOwnSelected}
                    style={{
                      background: "none",
                      border: "none",
                      color: isAllOwnSelected ? "var(--text-muted)" : "var(--accent-primary)",
                      cursor: isAllOwnSelected ? "default" : "pointer",
                      fontSize: "0.76rem",
                      fontWeight: "600",
                      padding: 0,
                      opacity: isAllOwnSelected ? 0.5 : 1,
                      transition: "opacity 0.15s ease",
                    }}
                  >
                    Select all
                  </button>
                  <span style={{ color: "var(--border-color)", fontSize: "0.76rem" }}>•</span>
                  <button
                    type="button"
                    onClick={handleClearAllOwn}
                    disabled={!hasOwnSelected}
                    style={{
                      background: "none",
                      border: "none",
                      color: hasOwnSelected ? "var(--text-secondary)" : "var(--text-muted)",
                      cursor: hasOwnSelected ? "default" : "pointer",
                      fontSize: "0.76rem",
                      fontWeight: "500",
                      padding: 0,
                      opacity: hasOwnSelected ? 1 : 0.5,
                      transition: "opacity 0.15s ease",
                    }}
                  >
                    Clear all
                  </button>
                </div>
              )}
            </div>

            {loadingOwn ? (
              <div
                style={{
                  padding: "20px 0",
                  textAlign: "center",
                  color: "var(--text-muted)",
                  fontSize: "0.85rem",
                }}
              >
                Loading your memories...
              </div>
            ) : errorOwn ? (
              <div
                style={{
                  padding: "12px",
                  background: "rgba(239, 68, 68, 0.08)",
                  borderRadius: "8px",
                  color: "#ef4444",
                  fontSize: "0.82rem",
                }}
              >
                {errorOwn}
              </div>
            ) : filteredOwnMemories.length === 0 ? (
              <div
                style={{
                  padding: "16px",
                  textAlign: "center",
                  background: "var(--bg-tertiary)",
                  borderRadius: "10px",
                  color: "var(--text-muted)",
                  fontSize: "0.85rem",
                }}
              >
                {searchQuery
                  ? "No matching memories found."
                  : "You don't have any selectable memories yet."}
              </div>
            ) : (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                }}
              >
                {filteredOwnMemories.map((memory) => {
                  const isSelected = selectedIds.has(String(memory.id || memory._id));
                  return (
                    <div
                      key={memory.id || memory._id}
                      onClick={() => toggleItem(memory)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                        padding: "10px 14px",
                        borderRadius: "10px",
                        background: isSelected
                          ? "var(--accent-transparent)"
                          : "var(--bg-tertiary)",
                        border: `1px solid ${
                          isSelected ? "var(--accent-border)" : "var(--border-color)"
                        }`,
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                      }}
                    >
                      {/* Checkbox */}
                      <div
                        style={{
                          width: "18px",
                          height: "18px",
                          borderRadius: "5px",
                          border: `1.5px solid ${
                            isSelected ? "var(--accent-primary)" : "var(--border-color)"
                          }`,
                          background: isSelected ? "var(--accent-primary)" : "transparent",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          transition: "all 0.15s ease",
                        }}
                      >
                        {isSelected && <Check size={12} strokeWidth={3} color="#ffffff" />}
                      </div>

                      {/* Thumbnail */}
                      <div
                        style={{
                          width: "36px",
                          height: "36px",
                          borderRadius: "8px",
                          background: "var(--bg-card)",
                          border: "1px solid var(--border-color)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          overflow: "hidden",
                          flexShrink: 0,
                        }}
                      >
                        {memory.coverImage ? (
                          <img
                            src={memory.coverImage}
                            alt=""
                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                          />
                        ) : (
                          <ImageIcon size={18} style={{ color: "var(--text-muted)" }} />
                        )}
                      </div>

                      {/* Info */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: "0.88rem",
                            fontWeight: "600",
                            color: "var(--text-primary)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {memory.title}
                        </div>
                        <div
                          style={{
                            fontSize: "0.75rem",
                            color: "var(--text-muted)",
                            marginTop: "2px",
                          }}
                        >
                          {memory.mediaCount} {memory.mediaCount === 1 ? "item" : "items"}
                          {memory.dateFormatted ? ` • ${memory.dateFormatted}` : ""}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ──── SECTION 2: FRIENDS' MEMORIES ──── */}
          <div>
            <div
              style={{
                fontSize: "0.76rem",
                fontWeight: "700",
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                color: "var(--text-muted)",
                marginBottom: "10px",
                display: "flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <Users size={14} style={{ color: "var(--accent-primary)" }} />
              <span>FRIENDS' MEMORIES</span>
            </div>

            {loadingFriends ? (
              <div
                style={{
                  padding: "20px 0",
                  textAlign: "center",
                  color: "var(--text-muted)",
                  fontSize: "0.85rem",
                }}
              >
                Loading shared memories...
              </div>
            ) : errorFriends ? (
              <div
                style={{
                  padding: "12px",
                  background: "rgba(239, 68, 68, 0.08)",
                  borderRadius: "8px",
                  color: "#ef4444",
                  fontSize: "0.82rem",
                }}
              >
                {errorFriends}
              </div>
            ) : filteredFriendGroups.length === 0 ? (
              <div
                style={{
                  padding: "16px",
                  textAlign: "center",
                  background: "var(--bg-tertiary)",
                  borderRadius: "10px",
                  color: "var(--text-muted)",
                  fontSize: "0.85rem",
                }}
              >
                {searchQuery
                  ? "No matching shared memories found."
                  : friendGroups.length === 0
                  ? "No shared memories from friends yet."
                  : "No shared memories available."}
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                {filteredFriendGroups.map((group) => (
                  <div
                    key={group.friendId}
                    style={{
                      background: "var(--bg-tertiary)",
                      border: "1px solid var(--border-color)",
                      borderRadius: "12px",
                      padding: "12px 14px",
                    }}
                  >
                    {/* Friend Sub-header */}
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        marginBottom: "10px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                        }}
                      >
                        <div
                          style={{
                            width: "24px",
                            height: "24px",
                            borderRadius: "50%",
                            background: "var(--accent-primary)",
                            color: "#ffffff",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "0.75rem",
                            fontWeight: "700",
                            overflow: "hidden",
                          }}
                        >
                          {group.friendProfilePicture ? (
                            <img
                              src={group.friendProfilePicture}
                              alt=""
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            />
                          ) : (
                            (group.friendName || "F").charAt(0).toUpperCase()
                          )}
                        </div>
                        <span
                          style={{
                            fontSize: "0.85rem",
                            fontWeight: "600",
                            color: "var(--text-primary)",
                          }}
                        >
                          {group.friendName}
                        </span>
                        <span
                          style={{
                            fontSize: "0.75rem",
                            color: "var(--text-muted)",
                          }}
                        >
                          ({group.memories.length} {group.memories.length === 1 ? "memory" : "memories"})
                        </span>
                      </div>

                      {group.memories.length > 0 && (
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <button
                            type="button"
                            onClick={() => handleSelectAllFriend(group.memories)}
                            disabled={group.memories.every((m) => selectedIds.has(String(m.id || m._id)))}
                            style={{
                              background: "none",
                              border: "none",
                              color: group.memories.every((m) => selectedIds.has(String(m.id || m._id)))
                                ? "var(--text-muted)"
                                : "var(--accent-primary)",
                              cursor: group.memories.every((m) => selectedIds.has(String(m.id || m._id)))
                                ? "default"
                                : "pointer",
                              fontSize: "0.76rem",
                              fontWeight: "600",
                              padding: 0,
                              opacity: group.memories.every((m) => selectedIds.has(String(m.id || m._id))) ? 0.5 : 1,
                              transition: "opacity 0.15s ease",
                            }}
                          >
                            Select all
                          </button>
                          <span style={{ color: "var(--border-color)", fontSize: "0.76rem" }}>•</span>
                          <button
                            type="button"
                            onClick={() => handleClearAllFriend(group.memories)}
                            disabled={!group.memories.some((m) => selectedIds.has(String(m.id || m._id)))}
                            style={{
                              background: "none",
                              border: "none",
                              color: group.memories.some((m) => selectedIds.has(String(m.id || m._id)))
                                ? "var(--text-secondary)"
                                : "var(--text-muted)",
                              cursor: group.memories.some((m) => selectedIds.has(String(m.id || m._id)))
                                ? "default"
                                : "pointer",
                              fontSize: "0.76rem",
                              fontWeight: "500",
                              padding: 0,
                              opacity: group.memories.some((m) => selectedIds.has(String(m.id || m._id))) ? 1 : 0.5,
                              transition: "opacity 0.15s ease",
                            }}
                          >
                            Clear all
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Friend's memories */}
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      {group.memories.map((memory) => {
                        const isSelected = selectedIds.has(String(memory.id || memory._id));
                        return (
                          <div
                            key={memory.id || memory._id}
                            onClick={() => toggleItem(memory)}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "12px",
                              padding: "8px 12px",
                              borderRadius: "8px",
                              background: isSelected
                                ? "var(--accent-transparent)"
                                : "var(--bg-card)",
                              border: `1px solid ${
                                isSelected ? "var(--accent-border)" : "var(--border-color)"
                              }`,
                              cursor: "pointer",
                              transition: "all 0.15s ease",
                            }}
                          >
                            <div
                              style={{
                                width: "18px",
                                height: "18px",
                                borderRadius: "5px",
                                border: `1.5px solid ${
                                  isSelected ? "var(--accent-primary)" : "var(--border-color)"
                                }`,
                                background: isSelected ? "var(--accent-primary)" : "transparent",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                flexShrink: 0,
                                transition: "all 0.15s ease",
                              }}
                            >
                              {isSelected && <Check size={12} strokeWidth={3} color="#ffffff" />}
                            </div>

                            <div
                              style={{
                                width: "32px",
                                height: "32px",
                                borderRadius: "6px",
                                background: "var(--bg-tertiary)",
                                border: "1px solid var(--border-color)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                overflow: "hidden",
                                flexShrink: 0,
                              }}
                            >
                              {memory.coverImage ? (
                                <img
                                  src={memory.coverImage}
                                  alt=""
                                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                />
                              ) : (
                                <ImageIcon size={16} style={{ color: "var(--text-muted)" }} />
                              )}
                            </div>

                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  fontSize: "0.85rem",
                                  fontWeight: "600",
                                  color: "var(--text-primary)",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {memory.title}
                              </div>
                              <div
                                style={{
                                  fontSize: "0.72rem",
                                  color: "var(--text-muted)",
                                }}
                              >
                                {memory.mediaCount} items • Shared by {group.friendName}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ── Modal Footer ── */}
        <div
          style={{
            padding: "16px 24px",
            borderTop: "1px solid var(--border-color)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "var(--bg-card)",
          }}
        >
          <div
            style={{
              fontSize: "0.88rem",
              color: "var(--text-secondary)",
              fontWeight: "500",
            }}
          >
            {totalSelected} {totalSelected === 1 ? "memory" : "memories"} selected
          </div>

          <div style={{ display: "flex", gap: "10px" }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: "8px 16px",
                background: "transparent",
                border: "1px solid var(--border-color)",
                borderRadius: "10px",
                fontSize: "0.85rem",
                color: "var(--text-secondary)",
                cursor: "pointer",
                fontWeight: "500",
                transition: "all 0.15s ease",
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSelectConfirm}
              style={{
                padding: "8px 18px",
                background: "var(--accent-gradient)",
                color: "#ffffff",
                border: "none",
                borderRadius: "10px",
                fontSize: "0.85rem",
                cursor: "pointer",
                fontWeight: "600",
                boxShadow: "0 2px 8px rgba(124, 58, 237, 0.25)",
                transition: "all 0.15s ease",
              }}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default MemorySourcePickerModal;
