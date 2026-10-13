import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import { Camera, Heart, MoreVertical, Users, Sparkles, FileImage, Video, Music, FileText, Archive, Play, Share2, ExternalLink } from "lucide-react";
import { useToast } from "../../context/ToastContext";
import { getMediaKind, getMediaTypeLabel, normalizeMemoryRecord, selectMemoryCoverMedia, getVideoPosterUrl } from "../../utils/media";

const getMediaTypeIcon = (media) => {
  const kind = getMediaKind(media);
  if (kind === "image") return <FileImage size={16} />;
  if (kind === "video") return <Video size={16} />;
  if (kind === "audio") return <Music size={16} />;
  if (kind === "document") return <FileText size={16} />;
  if (kind === "archive") return <Archive size={16} />;
  return <FileImage size={16} />;
};

function MemoryCard({ memory, layout = "grid", presentation = "default", isMultiSelectActive = false, isSelected = false, onSelectToggle, onFavoriteToggle }) {
  const navigate = useNavigate();
  const { info } = useToast();
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [dropdownPosition, setDropdownPosition] = useState({ top: 0, right: 0 });
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [coverError, setCoverError] = useState(false);
  const moreButtonRef = useRef(null);
  const dropdownRef = useRef(null);

  const normalizedMemory = normalizeMemoryRecord(memory);
  const isList = layout === "list";
  const isLibraryCard = presentation === "library";
  const coverMedia = selectMemoryCoverMedia(normalizedMemory);
  const coverKind = coverMedia ? getMediaKind(coverMedia) : "other";
  const hasMedia = (normalizedMemory.mediaCount || 0) > 0;
  const hasVisualCover = Boolean(coverMedia && ["image", "video"].includes(coverKind));

  const updateDropdownPosition = () => {
    if (!moreButtonRef.current) return;
    const rect = moreButtonRef.current.getBoundingClientRect();
    setDropdownPosition({
      top: rect.bottom + 8,
      right: window.innerWidth - rect.right,
    });
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target) &&
        !moreButtonRef.current?.contains(event.target)
      ) {
        setShowMoreMenu(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (showMoreMenu) {
      updateDropdownPosition();
    }
  }, [showMoreMenu]);

  const handleCardClick = () => {
    if (isMultiSelectActive) {
      onSelectToggle?.(memory.id);
      return;
    }

    navigate(`/memories/${memory.id}`);
  };

  const getCleanTitle = () => {
    const title = memory.title || "Untitled Memory";
    return title.startsWith("Imported album ") ? title.replace("Imported album ", "") : title;
  };

  const getContext = () => {
    const title = memory.title || "";
    if (title.startsWith("Imported album ")) return "Imported album";
    return memory.description || "";
  };

  const getSource = () => {
    if (memory.sources && memory.sources.length > 0) {
      return memory.sources[0].name || "Unknown";
    }
    return "Device Upload";
  };

  const isRecent = () => {
    // If already viewed, don't show "Recently Added" badge
    if (memory.viewedAt) {
      return false;
    }

    // Check if memory was created within the last 7 days
    if (!memory.createdAt) {
      return false;
    }

    try {
      const createdDate = new Date(memory.createdAt);
      const now = new Date();
      const diffMs = now - createdDate;
      const diffDays = diffMs / (1000 * 60 * 60 * 24);

      // Show badge only if memory is less than 7 days old
      return diffDays < 7;
    } catch (err) {
      // If date parsing fails, don't show badge
      console.warn("Failed to parse memory createdAt:", err);
      return false;
    }
  };

  const formatDate = () => {
    if (!memory.dateFormatted) return "";
    if (memory.dateFormatted === "Recently Added" || memory.dateFormatted === "Date unavailable") {
      return memory.dateFormatted;
    }
    const date = new Date(memory.dateFormatted);
    if (isNaN(date.getTime())) {
      if (memory.createdAt) {
        const fallbackDate = new Date(memory.createdAt);
        if (!isNaN(fallbackDate.getTime())) {
          return fallbackDate.toLocaleDateString("en-US", { month: "short", year: "numeric" });
        }
      }
      return memory.dateFormatted;
    }
    return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  };

  const cleanTitle = getCleanTitle();
  const context = getContext();
  const source = getSource();
  const peopleCount = normalizedMemory.peopleCount || normalizedMemory.peopleIds?.length || 0;
  const mediaCount = normalizedMemory.mediaCount || 0;

  return (
    <div
      className={`memory-card-visual ${isList ? "list-layout" : ""} ${isLibraryCard ? "memory-library-card" : ""} ${isSelected ? "selected" : ""}`}
      onClick={handleCardClick}
      role="button"
      tabIndex={0}
      aria-label={`Memory: ${cleanTitle}`}
      aria-pressed={isSelected}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleCardClick();
        }
      }}
      style={{
        display: isList ? "flex" : "block",
        flexDirection: isList ? "row" : "column",
        gap: isList ? "1.5rem" : "0",
        background: "var(--bg-card)",
        border: isSelected ? "1px solid var(--accent-primary)" : "1px solid var(--border-color)",
        borderRadius: isList ? "12px" : isLibraryCard ? "18px" : "16px",
        overflow: "hidden",
        position: "relative",
        cursor: "pointer",
        transition: "all 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
      }}
      onMouseOver={(e) => {
        if (!isMultiSelectActive) {
          e.currentTarget.style.transform = `translateY(-${isLibraryCard ? "4px" : "2px"})`;
          e.currentTarget.style.boxShadow = "0 6px 20px rgba(124, 58, 237, 0.12)";
          e.currentTarget.style.borderColor = "rgba(168, 85, 247, 0.3)";
        }
      }}
      onMouseOut={(e) => {
        e.currentTarget.style.transform = "translateY(0)";
        e.currentTarget.style.boxShadow = "none";
        e.currentTarget.style.borderColor = isSelected ? "var(--accent-primary)" : "var(--border-color)";
      }}
    >
      <style>{`
        @media (max-width: 768px) {
          .memory-card-visual {
            min-height: ${isList ? "120px" : "280px"};
          }
          .card-media {
            height: ${isList ? "120px" : "180px"};
          }
          .card-title {
            font-size: 0.95rem;
          }
          .card-context {
            font-size: 0.75rem;
          }
        }
        @media (max-width: 480px) {
          .memory-card-visual {
            min-height: ${isList ? "110px" : "260px"};
          }
          .card-media {
            height: ${isList ? "110px" : "160px"};
          }
          .card-title {
            font-size: 0.9rem;
          }
        }
      `}</style>

      {isMultiSelectActive && (
        <div
          style={{
            position: "absolute",
            top: "12px",
            left: "12px",
            zIndex: 20,
            background: "rgba(8, 8, 12, 0.85)",
            borderRadius: "8px",
            padding: "6px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            border: "1px solid var(--border-color)",
            backdropFilter: "blur(8px)",
          }}
          onClick={(e) => {
            e.stopPropagation();
            onSelectToggle?.(memory.id);
          }}
        >
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => {}}
            style={{ width: "18px", height: "18px", cursor: "pointer", accentColor: "var(--accent-primary)" }}
          />
        </div>
      )}

      <div
        className="card-media"
        style={{
          width: isList ? "200px" : "100%",
          height: isList ? "130px" : isLibraryCard ? "220px" : "200px",
          flexShrink: 0,
          position: "relative",
          borderRadius: isList ? "8px" : "16px 16px 0 0",
          overflow: "hidden",
          transition: "transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
          background: hasMedia ? "transparent" : "linear-gradient(135deg, rgba(124, 58, 237, 0.1), rgba(15, 23, 42, 0.8))",
        }}
      >
        {coverMedia && coverKind === "image" && coverMedia.url && !imageError ? (
          <img
            src={coverMedia.url}
            alt={cleanTitle}
            loading="lazy"
            onLoad={() => setImageLoaded(true)}
            onError={() => {
              setImageError(true);
              setCoverError(true);
            }}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              transition: "transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
              opacity: imageLoaded ? 1 : 0.6,
            }}
            onMouseOver={(e) => {
              if (!isList) {
                e.currentTarget.style.transform = `scale(${isLibraryCard ? "1.02" : "1.05"})`;
              }
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.transform = "scale(1)";
            }}
          />
        ) : coverMedia && coverKind === "video" && coverMedia.url ? (
          <div style={{ position: "relative", width: "100%", height: "100%", background: "var(--bg-secondary)" }}>
            {!coverError ? (
              <>
                <img
                  src={getVideoPosterUrl(coverMedia)}
                  alt={cleanTitle}
                  loading="lazy"
                  style={{ width: "100%", height: "100%", objectFit: "cover", opacity: 0.72 }}
                  onError={() => setCoverError(true)}
                />
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background: "rgba(0,0,0,0.5)",
                      borderRadius: "50%",
                      width: "48px",
                      height: "48px",
                    }}
                  >
                    <Play size={20} style={{ color: "#fff", marginLeft: "2px" }} />
                  </div>
                </div>
              </>
            ) : (
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  color: "var(--accent-primary)",
                  background: "linear-gradient(135deg, rgba(124, 58, 237, 0.1), rgba(15, 23, 42, 0.8))",
                }}
              >
                <Video size={32} />
                <span style={{ fontSize: "0.75rem", fontWeight: "500" }}>Video</span>
              </div>
            )}
          </div>
        ) : coverMedia ? (
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "12px",
              color: "var(--text-muted)",
              background: "linear-gradient(135deg, rgba(124, 58, 237, 0.1), rgba(15, 23, 42, 0.8))",
            }}
          >
            {getMediaTypeIcon(coverMedia)}
            <span style={{ fontSize: "0.85rem", fontWeight: "500", color: "var(--text-muted)" }}>
              {getMediaTypeLabel(coverMedia)}
            </span>
          </div>
        ) : coverError ? (
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "12px",
              color: "var(--accent-primary)",
              background: "linear-gradient(135deg, rgba(124, 58, 237, 0.1), rgba(15, 23, 42, 0.8))",
            }}
          >
            {getMediaTypeIcon(coverMedia)}
            <span style={{ fontSize: "0.85rem", fontWeight: "500", color: "var(--text-muted)" }}>
              {mediaCount} media item{mediaCount !== 1 ? "s" : ""}
            </span>
          </div>
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "12px",
              color: "var(--text-muted)",
            }}
          >
            {mediaCount > 0 ? (
              <>
                <Camera size={32} strokeWidth={1.5} style={{ opacity: 0.6 }} />
                <span style={{ fontSize: "0.85rem", fontWeight: "500" }}>
                  {mediaCount} media item{mediaCount !== 1 ? "s" : ""}
                </span>
              </>
            ) : (
              <>
                <Sparkles size={32} strokeWidth={1.5} style={{ opacity: 0.6 }} />
                <span style={{ fontSize: "0.85rem", fontWeight: "500" }}>No media</span>
              </>
            )}
          </div>
        )}

        {hasVisualCover && !imageError && (
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              height: "50%",
              background: "linear-gradient(to top, rgba(8, 8, 12, 0.7) 0%, transparent 100%)",
              pointerEvents: "none",
            }}
          />
        )}

        {!isList && !isMultiSelectActive && hasMedia && !imageError && (
          <div
            style={{
              position: "absolute",
              top: "12px",
              right: "12px",
              display: "flex",
              gap: "8px",
              zIndex: 10,
            }}
          >
            <span
              style={{
                background: "rgba(8, 8, 12, 0.75)",
                backdropFilter: "blur(12px)",
                border: "1px solid rgba(255,255,255,0.15)",
                borderRadius: "20px",
                padding: "4px 10px",
                fontSize: "0.75rem",
                color: "#ffffff",
                fontWeight: "500",
                whiteSpace: "nowrap",
              }}
            >
              {source}
            </span>

            <span
              style={{
                background: "rgba(8, 8, 12, 0.75)",
                backdropFilter: "blur(12px)",
                border: "1px solid rgba(255,255,255,0.15)",
                borderRadius: "20px",
                padding: "4px 10px",
                fontSize: "0.75rem",
                color: "#ffffff",
                fontWeight: "500",
                display: "flex",
                alignItems: "center",
                gap: "4px",
              }}
            >
              <Camera size={12} strokeWidth={2} />
              {mediaCount}
            </span>
          </div>
        )}

        {!isList && !isMultiSelectActive && hasMedia && !imageError && (
          <div
            style={{
              position: "absolute",
              bottom: "12px",
              right: "12px",
              display: "flex",
              gap: "8px",
              zIndex: 10,
            }}
          >
            <button
              onClick={(e) => {
                e.stopPropagation();
                onFavoriteToggle?.(memory.id);
              }}
              aria-label={memory.favorite ? "Remove from favorites" : "Add to favorites"}
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "50%",
                background: "rgba(8, 8, 12, 0.75)",
                backdropFilter: "blur(12px)",
                border: "1px solid rgba(255,255,255,0.15)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                transition: "all 0.2s ease",
              }}
              onMouseOver={(e) => {
                e.currentTarget.style.background = "rgba(8, 8, 12, 0.9)";
                e.currentTarget.style.borderColor = "rgba(255,255,255,0.3)";
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.background = "rgba(8, 8, 12, 0.75)";
                e.currentTarget.style.borderColor = "rgba(255,255,255,0.15)";
              }}
            >
              <Heart
                size={16}
                strokeWidth={2}
                fill={memory.favorite ? "#ef4444" : "none"}
                color={memory.favorite ? "#ef4444" : "#ffffff"}
              />
            </button>

            <div style={{ position: "relative" }}>
              <button
                ref={moreButtonRef}
                onClick={(e) => {
                  e.stopPropagation();
                  updateDropdownPosition();
                  setShowMoreMenu(!showMoreMenu);
                }}
                aria-label="More options"
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "50%",
                  background: "rgba(8, 8, 12, 0.75)",
                  backdropFilter: "blur(12px)",
                  border: "1px solid rgba(255,255,255,0.15)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  transition: "all 0.2s ease",
                }}
                onMouseOver={(e) => {
                  e.currentTarget.style.background = "rgba(8, 8, 12, 0.9)";
                  e.currentTarget.style.borderColor = "rgba(255,255,255,0.3)";
                }}
                onMouseOut={(e) => {
                  e.currentTarget.style.background = "rgba(8, 8, 12, 0.75)";
                  e.currentTarget.style.borderColor = "rgba(255,255,255,0.15)";
                }}
              >
                <MoreVertical size={16} strokeWidth={2} color="#ffffff" />
              </button>

              {showMoreMenu &&
                createPortal(
                  <div
                    ref={dropdownRef}
                    style={{
                      position: "fixed",
                      top: `${dropdownPosition.top}px`,
                      right: `${dropdownPosition.right}px`,
                      background: "var(--bg-card)",
                      border: "1px solid var(--border-color)",
                      borderRadius: "12px",
                      boxShadow: "0 8px 24px rgba(0,0,0,0.15)",
                      padding: "8px",
                      minWidth: "160px",
                      zIndex: 9999,
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        navigate(`/memories/${memory.id}`);
                      }}
                      style={{
                        width: "100%",
                        padding: "8px 12px",
                        background: "none",
                        border: "none",
                        borderRadius: "6px",
                        color: "var(--text-secondary)",
                        fontSize: "0.85rem",
                        cursor: "pointer",
                        textAlign: "left",
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        transition: "all 0.2s ease",
                      }}
                      onMouseOver={(e) => {
                        e.currentTarget.style.background = "var(--bg-tertiary)";
                        e.currentTarget.style.color = "var(--text-primary)";
                      }}
                      onMouseOut={(e) => {
                        e.currentTarget.style.background = "transparent";
                        e.currentTarget.style.color = "var(--text-secondary)";
                      }}
                    >
                      <ExternalLink size={14} /> Open Memory
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMoreMenu(false);
                        const url = `${window.location.origin}/memories/${memory.id}`;
                        navigator.clipboard?.writeText(url).then(() => {
                          info("Memory link copied to clipboard");
                        }).catch(() => {
                          info("Memory link copied");
                        });
                      }}
                      style={{
                        width: "100%",
                        padding: "8px 12px",
                        background: "none",
                        border: "none",
                        borderRadius: "6px",
                        color: "var(--text-secondary)",
                        fontSize: "0.85rem",
                        cursor: "pointer",
                        textAlign: "left",
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        transition: "all 0.2s ease",
                      }}
                      onMouseOver={(e) => {
                        e.currentTarget.style.background = "var(--bg-tertiary)";
                        e.currentTarget.style.color = "var(--text-primary)";
                      }}
                      onMouseOut={(e) => {
                        e.currentTarget.style.background = "transparent";
                        e.currentTarget.style.color = "var(--text-secondary)";
                      }}
                    >
                      <Share2 size={14} /> Copy Link
                    </button>
                    {onFavoriteToggle && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowMoreMenu(false);
                          onFavoriteToggle(memory.id);
                        }}
                        style={{
                          width: "100%",
                          padding: "8px 12px",
                          background: "none",
                          border: "none",
                          borderRadius: "6px",
                          color: "var(--text-secondary)",
                          fontSize: "0.85rem",
                          cursor: "pointer",
                          textAlign: "left",
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          transition: "all 0.2s ease",
                        }}
                        onMouseOver={(e) => {
                          e.currentTarget.style.background = "var(--bg-tertiary)";
                          e.currentTarget.style.color = "var(--text-primary)";
                        }}
                        onMouseOut={(e) => {
                          e.currentTarget.style.background = "transparent";
                          e.currentTarget.style.color = "var(--text-secondary)";
                        }}
                      >
                        <Heart size={14} fill={memory.favorite ? "#ef4444" : "none"} color={memory.favorite ? "#ef4444" : "currentColor"} />
                        {memory.favorite ? "Unfavorite" : "Favorite"}
                      </button>
                    )}
                  </div>,
                  document.body
                )}
            </div>
          </div>
        )}

        {!isList && isRecent() && hasVisualCover && !imageError && (
          <div
            style={{
              position: "absolute",
              top: "12px",
              left: "12px",
              background: "rgba(124, 58, 237, 0.9)",
              backdropFilter: "blur(12px)",
              border: "1px solid rgba(255,255,255,0.2)",
              borderRadius: "6px",
              padding: "4px 10px",
              fontSize: "0.7rem",
              color: "#ffffff",
              fontWeight: "600",
              zIndex: 10,
            }}
          >
            Recently Added
          </div>
        )}
      </div>

      <div
        className="card-details"
        style={{
          padding: isList ? "0.25rem 0" : "16px",
          flexGrow: 1,
          display: "flex",
          flexDirection: "column",
          gap: "6px",
        }}
      >
        <h3
          className="card-title"
          style={{
            fontSize: "1rem",
            fontWeight: "600",
            color: "var(--text-primary)",
            margin: 0,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            lineHeight: "1.3",
          }}
        >
          {cleanTitle}
        </h3>

        {context && (
          <p
            className="card-context"
            style={{
              fontSize: "0.8rem",
              color: "var(--text-muted)",
              margin: 0,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              lineHeight: "1.2",
            }}
          >
            {context}
          </p>
        )}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            fontSize: "0.75rem",
            color: "var(--text-secondary)",
            marginTop: "auto",
            flexWrap: "wrap",
          }}
        >
          {formatDate() && (
            <>
              <span>{formatDate()}</span>
              <span style={{ opacity: 0.5 }}>·</span>
            </>
          )}
          <span>{source}</span>
          {peopleCount > 0 && (
            <>
              <span style={{ opacity: 0.5 }}>·</span>
              <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                <Users size={12} strokeWidth={2} />
                {peopleCount}
              </span>
            </>
          )}
          {mediaCount > 0 && !hasVisualCover && (
            <>
              <span style={{ opacity: 0.5 }}>·</span>
              <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                <Camera size={12} strokeWidth={2} />
                {mediaCount}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default MemoryCard;
