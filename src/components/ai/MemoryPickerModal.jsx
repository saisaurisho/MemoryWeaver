import { useState, useEffect } from "react";
import { X, Search, Filter, Check, Calendar, Heart, Camera, MapPin } from "lucide-react";
import { memoriesAPI } from "../../services/api";

function MemoryPickerModal({ 
  isOpen, 
  onClose, 
  onConfirm, 
  preSelectedMemories = [],
  currentMemSpaceId,
  currentUserId
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [filterType, setFilterType] = useState("all"); // all, my, shared, friends
  const [selectedMemories, setSelectedMemories] = useState(new Set(preSelectedMemories.map(m => m.id)));
  const [memories, setMemories] = useState([]);
  const [filteredMemories, setFilteredMemories] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  
  // Advanced filters
  const [hasPhotosFilter, setHasPhotosFilter] = useState(false);
  const [hasVideoFilter, setHasVideoFilter] = useState(false);
  const [favoritesFilter, setFavoritesFilter] = useState(false);

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadMemories = async () => {
    setIsLoading(true);
    try {
      // For now, load from current memspace - this would be extended to include shared memories
      const data = await memoriesAPI.list(currentMemSpaceId);
      setMemories(data || []);
    } catch (err) {
      console.error("Failed to load memories for picker", err);
      setMemories([]);
    } finally {
      setIsLoading(false);
    }
  };

  const filterMemories = () => {
    let filtered = [...memories];

    // Search filter
    if (debouncedSearchQuery.trim()) {
      const query = debouncedSearchQuery.toLowerCase();
      filtered = filtered.filter(memory => 
        memory.title?.toLowerCase().includes(query) ||
        memory.description?.toLowerCase().includes(query) ||
        memory.location?.toLowerCase().includes(query) ||
        memory.subtitle?.toLowerCase().includes(query)
      );
    }

    // Type filter
    if (filterType !== "all") {
      if (filterType === "my") {
        filtered = filtered.filter(m => m.userId === currentUserId || m.isOwner);
      } else if (filterType === "shared") {
        filtered = filtered.filter(m => m.userId !== currentUserId && !m.isOwner);
      } else if (filterType === "memspace") {
        // Already filtered by currentMemSpaceId
      }
    }

    // Advanced filters
    if (hasPhotosFilter) {
      filtered = filtered.filter(m => m.mediaCount > 0);
    }
    if (hasVideoFilter) {
      filtered = filtered.filter(m => m.mediaCount > 0); // Would need actual video count
    }
    if (favoritesFilter) {
      filtered = filtered.filter(m => m.isFavorite || m.favorite);
    }

    setFilteredMemories(filtered);
  };

  useEffect(() => {
    if (isOpen && currentMemSpaceId) {
      setTimeout(() => loadMemories(), 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, currentMemSpaceId]);

  useEffect(() => {
    setTimeout(() => filterMemories(), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memories, debouncedSearchQuery, filterType, hasPhotosFilter, hasVideoFilter, favoritesFilter]);

  const toggleMemorySelection = (memoryId) => {
    const newSelected = new Set(selectedMemories);
    if (newSelected.has(memoryId)) {
      newSelected.delete(memoryId);
    } else {
      newSelected.add(memoryId);
    }
    setSelectedMemories(newSelected);
  };

  const handleConfirm = () => {
    const selectedMemoryObjects = memories.filter(m => selectedMemories.has(m.id));
    onConfirm(selectedMemoryObjects);
    onClose();
  };

  const getAccessBadge = (memory) => {
    const isOwner = memory.userId === currentUserId || memory.isOwner;
    if (!isOwner) {
      return {
        text: "Shared with you",
        color: "#ff6b6b",
        bg: "rgba(255, 107, 107, 0.1)"
      };
    }
    return {
      text: "Your memory",
      color: "var(--text-secondary)",
      bg: "var(--bg-tertiary)"
    };
  };

  if (!isOpen) return null;

  const selectedCount = selectedMemories.size;

  return (
    <div 
      className="search-modal-backdrop"
      onClick={onClose}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(0, 0, 0, 0.5)",
        backdropFilter: "blur(4px)",
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center"
      }}
    >
      <div
        className="memory-picker-modal"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "90%",
          maxWidth: "900px",
          maxHeight: "85vh",
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          borderRadius: "16px",
          boxShadow: "var(--shadow-xl)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden"
        }}
      >
        {/* Header */}
        <div style={{
          padding: "20px 24px",
          borderBottom: "1px solid var(--border-color)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between"
        }}>
          <div>
            <h2 style={{
              fontSize: "1.25rem",
              fontWeight: "600",
              color: "var(--text-primary)",
              margin: "0 0 4px 0"
            }}>
              Select memories
            </h2>
            <p style={{
              fontSize: "0.85rem",
              color: "var(--text-secondary)",
              margin: 0
            }}>
              Choose memories MemoryWeaver can use as context
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--text-secondary)",
              cursor: "pointer",
              padding: "8px"
            }}
          >
            <X size={20} strokeWidth={2} />
          </button>
        </div>

        {/* Search and Filters */}
        <div style={{
          padding: "16px 24px",
          borderBottom: "1px solid var(--border-color-subtle)",
          display: "flex",
          flexDirection: "column",
          gap: "12px"
        }}>
          {/* Search Bar */}
          <div style={{
            position: "relative"
          }}>
            <Search 
              size={16} 
              strokeWidth={2} 
              style={{
                position: "absolute",
                left: "12px",
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)"
              }} 
            />
            <input
              type="text"
              placeholder="Search memories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: "100%",
                padding: "10px 12px 10px 40px",
                background: "var(--bg-tertiary)",
                border: "1px solid var(--border-color)",
                borderRadius: "10px",
                fontSize: "0.9rem",
                color: "var(--text-primary)",
                outline: "none"
              }}
            />
          </div>

          {/* Filter Tabs */}
          <div style={{
            display: "flex",
            gap: "8px",
            flexWrap: "wrap"
          }}>
            {[
              { id: "all", label: "All" },
              { id: "my", label: "My Memories" },
              { id: "shared", label: "Shared With Me" },
              { id: "memspace", label: "Current MemSpace" }
            ].map((filter) => (
              <button
                key={filter.id}
                onClick={() => setFilterType(filter.id)}
                style={{
                  padding: "6px 14px",
                  background: filterType === filter.id ? "var(--accent-transparent)" : "var(--bg-tertiary)",
                  border: filterType === filter.id ? "1px solid var(--accent-border)" : "1px solid var(--border-color)",
                  borderRadius: "20px",
                  fontSize: "0.85rem",
                  color: filterType === filter.id ? "var(--accent-primary)" : "var(--text-secondary)",
                  cursor: "pointer",
                  fontWeight: "500",
                  transition: "all 0.2s ease"
                }}
              >
                {filter.label}
              </button>
            ))}

            <button
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              style={{
                padding: "6px 12px",
                background: showAdvancedFilters ? "var(--accent-transparent)" : "var(--bg-tertiary)",
                border: showAdvancedFilters ? "1px solid var(--accent-border)" : "1px solid var(--border-color)",
                borderRadius: "20px",
                fontSize: "0.85rem",
                color: showAdvancedFilters ? "var(--accent-primary)" : "var(--text-secondary)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "4px"
              }}
            >
              <Filter size={14} strokeWidth={2} />
              Filters
            </button>
          </div>

          {/* Advanced Filters */}
          {showAdvancedFilters && (
            <div style={{
              display: "flex",
              gap: "12px",
              flexWrap: "wrap",
              padding: "12px",
              background: "var(--bg-tertiary)",
              borderRadius: "8px",
              border: "1px solid var(--border-color-subtle)"
            }}>
              <label style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "0.85rem",
                color: "var(--text-secondary)",
                cursor: "pointer"
              }}>
                <input
                  type="checkbox"
                  checked={hasPhotosFilter}
                  onChange={(e) => setHasPhotosFilter(e.target.checked)}
                  style={{ accentColor: "var(--accent-primary)" }}
                />
                <Camera size={14} strokeWidth={2} />
                Has Photos
              </label>

              <label style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "0.85rem",
                color: "var(--text-secondary)",
                cursor: "pointer"
              }}>
                <input
                  type="checkbox"
                  checked={hasVideoFilter}
                  onChange={(e) => setHasVideoFilter(e.target.checked)}
                  style={{ accentColor: "var(--accent-primary)" }}
                />
                <Camera size={14} strokeWidth={2} />
                Has Video
              </label>

              <label style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "0.85rem",
                color: "var(--text-secondary)",
                cursor: "pointer"
              }}>
                <input
                  type="checkbox"
                  checked={favoritesFilter}
                  onChange={(e) => setFavoritesFilter(e.target.checked)}
                  style={{ accentColor: "var(--accent-primary)" }}
                />
                <Heart size={14} strokeWidth={2} />
                Favorites
              </label>
            </div>
          )}
        </div>

        {/* Memory Grid */}
        <div style={{
          flex: 1,
          overflowY: "auto",
          padding: "20px 24px"
        }}>
          {isLoading ? (
            <div style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "40px",
              color: "var(--text-muted)"
            }}>
              Loading memories...
            </div>
          ) : filteredMemories.length === 0 ? (
            <div style={{
              textAlign: "center",
              padding: "40px",
              color: "var(--text-muted)"
            }}>
              No memories found matching your filters
            </div>
          ) : (
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
              gap: "16px"
            }}>
              {filteredMemories.map((memory) => {
                const isSelected = selectedMemories.has(memory.id);
                const accessBadge = getAccessBadge(memory);
                
                return (
                  <div
                    key={memory.id}
                    onClick={() => toggleMemorySelection(memory.id)}
                    style={{
                      position: "relative",
                      background: "var(--bg-card)",
                      border: isSelected ? "2px solid var(--accent-primary)" : "1px solid var(--border-color)",
                      borderRadius: "12px",
                      overflow: "hidden",
                      cursor: "pointer",
                      transition: "all 0.2s ease",
                      ...(isSelected ? {
                        boxShadow: "0 0 0 3px rgba(124, 58, 237, 0.1)"
                      } : {})
                    }}
                    role="checkbox"
                    aria-checked={isSelected}
                  >
                    {/* Selection Indicator */}
                    {isSelected && (
                      <div style={{
                        position: "absolute",
                        top: "8px",
                        right: "8px",
                        width: "24px",
                        height: "24px",
                        background: "var(--accent-primary)",
                        borderRadius: "50%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        zIndex: 10
                      }}>
                        <Check size={14} strokeWidth={2} color="#ffffff" />
                      </div>
                    )}

                    {/* Cover Image */}
                    {memory.coverImage ? (
                      <img
                        src={memory.coverImage}
                        alt={memory.title}
                        style={{
                          width: "100%",
                          height: "120px",
                          objectFit: "cover"
                        }}
                      />
                    ) : (
                      <div style={{
                        width: "100%",
                        height: "120px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        background: "var(--bg-tertiary)"
                      }}>
                        <Camera size={24} strokeWidth={2} style={{ color: "var(--text-muted)" }} />
                      </div>
                    )}

                    {/* Content */}
                    <div style={{ padding: "12px" }}>
                      <h4 style={{
                        fontSize: "0.9rem",
                        fontWeight: "600",
                        color: "var(--text-primary)",
                        margin: "0 0 6px 0",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap"
                      }}>
                        {memory.title}
                      </h4>

                      {/* Access Badge */}
                      <div style={{
                        display: "inline-block",
                        padding: "2px 8px",
                        background: accessBadge.bg,
                        border: `1px solid ${accessBadge.color}20`,
                        borderRadius: "12px",
                        fontSize: "0.7rem",
                        color: accessBadge.color,
                        fontWeight: "500",
                        marginBottom: "8px"
                      }}>
                        {accessBadge.text}
                      </div>

                      {/* Metadata */}
                      <div style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        fontSize: "0.75rem",
                        color: "var(--text-muted)",
                        flexWrap: "wrap"
                      }}>
                        <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                          <Camera size={12} strokeWidth={2} />
                          {memory.mediaCount || 0}
                        </span>
                        {memory.dateFormatted && (
                          <>
                            <span>•</span>
                            <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                              <Calendar size={12} strokeWidth={2} />
                              {memory.dateFormatted}
                            </span>
                          </>
                        )}
                        {memory.location && (
                          <>
                            <span>•</span>
                            <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                              <MapPin size={12} strokeWidth={2} />
                              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "80px" }}>{memory.location}</span>
                            </span>
                          </>
                        )}
                      </div>

                      {/* Favorite Indicator */}
                      {(memory.isFavorite || memory.favorite) && (
                        <div style={{
                          position: "absolute",
                          top: "8px",
                          left: "8px",
                          background: "rgba(255,255,255,0.9)",
                          borderRadius: "50%",
                          padding: "4px"
                        }}>
                          <Heart size={14} strokeWidth={2} fill="#ef4444" style={{ color: "#ef4444" }} />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: "16px 24px",
          borderTop: "1px solid var(--border-color)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between"
        }}>
          <div style={{
            fontSize: "0.9rem",
            color: "var(--text-secondary)"
          }}>
            {selectedCount} {selectedCount === 1 ? 'memory' : 'memories'} selected
          </div>
          <div style={{
            display: "flex",
            gap: "12px"
          }}>
            <button
              onClick={onClose}
              style={{
                padding: "10px 20px",
                background: "transparent",
                border: "1px solid var(--border-color)",
                borderRadius: "10px",
                fontSize: "0.9rem",
                color: "var(--text-secondary)",
                cursor: "pointer",
                fontWeight: "500"
              }}
            >
              Cancel
            </button>
            <button
              onClick={handleConfirm}
              disabled={selectedCount === 0}
              style={{
                padding: "10px 20px",
                background: selectedCount > 0 ? "var(--accent-gradient)" : "var(--bg-tertiary)",
                color: selectedCount > 0 ? "#ffffff" : "var(--text-muted)",
                border: "none",
                borderRadius: "10px",
                fontSize: "0.9rem",
                cursor: selectedCount > 0 ? "pointer" : "not-allowed",
                fontWeight: "600"
              }}
            >
              Add {selectedCount} {selectedCount === 1 ? 'Memory' : 'Memories'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default MemoryPickerModal;