import { useState } from "react";
import { X, Music, Sparkles, Folder } from "lucide-react";

function VideoConfigPanel({ 
  isOpen, 
  onClose, 
  onConfirm, 
  memories = [],
  albums = [],
  initialAlbumId = "",
  isGenerating,
  currentUserId
}) {
  const [style, setStyle] = useState("nostalgic");
  const [duration, setDuration] = useState("30");
  const [music, setMusic] = useState("calm");
  const [selectedAlbumId, setSelectedAlbumId] = useState(initialAlbumId);

  const styles = [
    { id: "nostalgic", label: "Nostalgic", description: "Warm, emotional, reflective" },
    { id: "energetic", label: "Energetic", description: "Upbeat, dynamic, exciting" },
    { id: "cinematic", label: "Cinematic", description: "Dramatic, storytelling, epic" },
    { id: "minimal", label: "Minimal", description: "Clean, simple, elegant" }
  ];

  const musicOptions = [
    { id: "calm", label: "Calm & Emotional" },
    { id: "upbeat", label: "Upbeat & Happy" },
    { id: "dramatic", label: "Dramatic & Epic" },
    { id: "none", label: "No Music" }
  ];

  const durations = [
    { id: "15", label: "15s" },
    { id: "30", label: "30s" },
    { id: "60", label: "1 min" },
    { id: "90", label: "1.5 min" }
  ];

  if (!isOpen) return null;

  return (
    <div 
      className="video-config-backdrop"
      onClick={onClose}
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(0, 0, 0, 0.6)",
        backdropFilter: "blur(4px)",
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px"
      }}
    >
      <div
        className="video-config-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "500px",
          maxHeight: "85vh",
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          borderRadius: "16px",
          boxShadow: "var(--shadow-2xl)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden"
        }}
      >
        {/* Header */}
        <div style={{
          padding: "16px 20px",
          borderBottom: "1px solid var(--border-color)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexShrink: 0
        }}>
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: "10px"
          }}>
            <div style={{
              width: "36px",
              height: "36px",
              borderRadius: "50%",
              background: "var(--accent-transparent)",
              border: "1px solid var(--accent-border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center"
            }}>
              <Sparkles size={18} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
            </div>
            <div>
              <h2 style={{
                fontSize: "1.1rem",
                fontWeight: "600",
                color: "var(--text-primary)",
                margin: 0
              }}>
                Create Video Journal
              </h2>
              <p style={{
                fontSize: "0.8rem",
                color: "var(--text-secondary)",
                margin: 0
              }}>
                Select options for your video journal
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isGenerating}
            style={{
              background: "none",
              border: "none",
              color: "var(--text-muted)",
              cursor: isGenerating ? "not-allowed" : "pointer",
              padding: "6px",
              borderRadius: "8px"
            }}
            aria-label="Close video configuration"
          >
            <X size={18} strokeWidth={2} />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div style={{
          padding: "20px",
          flex: 1,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: "18px"
        }}>

          {/* Album Selection Dropdown */}
          <div>
            <label style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "0.85rem",
              fontWeight: "600",
              color: "var(--text-primary)",
              marginBottom: "6px"
            }}>
              <Folder size={15} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
              Target Memory Album
            </label>
            <select
              value={selectedAlbumId}
              onChange={(e) => setSelectedAlbumId(e.target.value)}
              disabled={isGenerating}
              style={{
                width: "100%",
                padding: "9px 12px",
                background: "var(--bg-tertiary)",
                border: "1px solid var(--border-color)",
                borderRadius: "10px",
                color: "var(--text-primary)",
                fontSize: "0.85rem",
                fontWeight: "500",
                outline: "none",
                cursor: isGenerating ? "not-allowed" : "pointer"
              }}
            >
              <option value="">Auto-detect / All Memories in Space</option>
              {albums.map((album) => (
                <option key={album._id || album.id} value={album._id || album.id}>
                  📁 {album.title || album.name || "Untitled Album"} ({album.mediaCount || (album.media ? album.media.length : 0)} items)
                </option>
              ))}
            </select>
          </div>

          {/* Style Selection */}
          <div>
            <label style={{
              display: "block",
              fontSize: "0.85rem",
              fontWeight: "600",
              color: "var(--text-primary)",
              marginBottom: "6px"
            }}>
              Style
            </label>
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, 1fr)",
              gap: "8px"
            }}>
              {styles.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setStyle(s.id)}
                  disabled={isGenerating}
                  style={{
                    padding: "10px",
                    background: style === s.id ? "var(--accent-transparent)" : "var(--bg-tertiary)",
                    border: style === s.id ? "1px solid var(--accent-border)" : "1px solid var(--border-color)",
                    borderRadius: "10px",
                    cursor: isGenerating ? "not-allowed" : "pointer",
                    textAlign: "left",
                    transition: "all 0.2s ease"
                  }}
                  aria-label={`Select ${s.label} style`}
                >
                  <div style={{
                    fontSize: "0.85rem",
                    fontWeight: "600",
                    color: style === s.id ? "var(--accent-primary)" : "var(--text-primary)"
                  }}>
                    {s.label}
                  </div>
                  <div style={{
                    fontSize: "0.72rem",
                    color: "var(--text-muted)",
                    marginTop: "2px"
                  }}>
                    {s.description}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Duration Selection */}
          <div>
            <label style={{
              display: "block",
              fontSize: "0.85rem",
              fontWeight: "600",
              color: "var(--text-primary)",
              marginBottom: "6px"
            }}>
              Duration
            </label>
            <div style={{
              display: "flex",
              gap: "8px"
            }}>
              {durations.map((d) => (
                <button
                  key={d.id}
                  onClick={() => setDuration(d.id)}
                  disabled={isGenerating}
                  style={{
                    flex: 1,
                    padding: "8px",
                    background: duration === d.id ? "var(--accent-transparent)" : "var(--bg-tertiary)",
                    border: duration === d.id ? "1px solid var(--accent-border)" : "1px solid var(--border-color)",
                    borderRadius: "8px",
                    fontSize: "0.85rem",
                    color: duration === d.id ? "var(--accent-primary)" : "var(--text-secondary)",
                    cursor: isGenerating ? "not-allowed" : "pointer",
                    fontWeight: "500",
                    transition: "all 0.2s ease"
                  }}
                  aria-label={`Select ${d.label} duration`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* Music Selection */}
          <div>
            <label style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "0.85rem",
              fontWeight: "600",
              color: "var(--text-primary)",
              marginBottom: "6px"
            }}>
              <Music size={15} strokeWidth={2} />
              Music
            </label>
            <div style={{
              display: "flex",
              gap: "6px",
              flexWrap: "wrap"
            }}>
              {musicOptions.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMusic(m.id)}
                  disabled={isGenerating}
                  style={{
                    padding: "6px 14px",
                    background: music === m.id ? "var(--accent-transparent)" : "var(--bg-tertiary)",
                    border: music === m.id ? "1px solid var(--accent-border)" : "1px solid var(--border-color)",
                    borderRadius: "20px",
                    fontSize: "0.8rem",
                    color: music === m.id ? "var(--accent-primary)" : "var(--text-secondary)",
                    cursor: isGenerating ? "not-allowed" : "pointer",
                    fontWeight: "500",
                    transition: "all 0.2s ease"
                  }}
                  aria-label={`Select ${m.label} music`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer (Always Visible) */}
        <div style={{
          padding: "16px 20px",
          borderTop: "1px solid var(--border-color)",
          display: "flex",
          gap: "12px",
          flexShrink: 0,
          background: "var(--bg-card)"
        }}>
          <button
            onClick={onClose}
            disabled={isGenerating}
            style={{
              flex: 1,
              padding: "10px",
              background: "transparent",
              border: "1px solid var(--border-color)",
              borderRadius: "10px",
              fontSize: "0.85rem",
              color: "var(--text-secondary)",
              cursor: isGenerating ? "not-allowed" : "pointer",
              fontWeight: "500"
            }}
          >
            Cancel
          </button>
          <button
            onClick={() => {
              const albumObj = albums.find(a => (a._id || a.id) === selectedAlbumId);
              onConfirm({ style, duration, music, includeStory: true, useSelectedOnly: false, albumId: selectedAlbumId, albumTitle: albumObj?.title });
            }}
            disabled={isGenerating}
            style={{
              flex: 2,
              padding: "10px",
              background: "var(--accent-gradient)",
              color: "#ffffff",
              border: "none",
              borderRadius: "10px",
              fontSize: "0.85rem",
              cursor: isGenerating ? "not-allowed" : "pointer",
              fontWeight: "600",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px"
            }}
          >
            {isGenerating ? (
              <span>Generating...</span>
            ) : (
              <>
                <Sparkles size={16} strokeWidth={2} />
                Create Video Journal
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default VideoConfigPanel;