import { useState } from "react";
import { X, Play, Music, Sparkles, Check } from "lucide-react";

function VideoConfigPanel({ 
  isOpen, 
  onClose, 
  onConfirm, 
  memories = [],
  isGenerating,
  currentUserId
}) {
  const [style, setStyle] = useState("nostalgic");
  const [duration, setDuration] = useState("30");
  const [music, setMusic] = useState("calm");
  const [includeStory, setIncludeStory] = useState(true);
  const [useSelectedOnly, setUseSelectedOnly] = useState(true);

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
    { id: "15", label: "15 seconds" },
    { id: "30", label: "30 seconds" },
    { id: "60", label: "1 minute" },
    { id: "90", label: "1.5 minutes" }
  ];

  const totalMedia = memories.reduce((sum, m) => sum + (m.mediaCount || 0), 0);

  // Calculate ownership breakdown
  const ownership = memories.reduce((acc, m) => {
    const isOwner = m.userId === currentUserId || m.isOwner;
    if (isOwner) acc.yours++;
    else acc.shared++;
    return acc;
  }, { yours: 0, shared: 0 });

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
        justifyContent: "center"
      }}
    >
      <div
        className="video-config-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "90%",
          maxWidth: "550px",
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
          padding: "20px 24px",
          borderBottom: "1px solid var(--border-color)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between"
        }}>
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: "12px"
          }}>
            <div style={{
              width: "40px",
              height: "40px",
              borderRadius: "50%",
              background: "var(--accent-transparent)",
              border: "1px solid var(--accent-border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center"
            }}>
              <Sparkles size={20} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
            </div>
            <div>
              <h2 style={{
                fontSize: "1.25rem",
                fontWeight: "600",
                color: "var(--text-primary)",
                margin: "0 0 4px 0"
              }}>
                Create your memory video
              </h2>
              <p style={{
                fontSize: "0.85rem",
                color: "var(--text-secondary)",
                margin: 0
              }}>
                Configure your video settings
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
              padding: "8px",
              borderRadius: "8px"
            }}
            aria-label="Close video configuration"
          >
            <X size={20} strokeWidth={2} />
          </button>
        </div>

        {/* Content */}
        <div style={{
          padding: "24px",
          display: "flex",
          flexDirection: "column",
          gap: "20px"
        }}>
          {/* Memory Summary */}
          <div style={{
            padding: "16px",
            background: "var(--bg-tertiary)",
            border: "1px solid var(--border-color)",
            borderRadius: "12px",
            display: "flex",
            alignItems: "center",
            gap: "16px"
          }}>
            <div style={{
              width: "60px",
              height: "60px",
              borderRadius: "8px",
              background: "var(--accent-transparent)",
              border: "1px solid var(--accent-border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden"
            }}>
              {memories[0]?.coverImage ? (
                <img
                  src={memories[0].coverImage}
                  alt=""
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <Play size={24} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
              )}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{
                fontSize: "0.8rem",
                color: "var(--text-muted)",
                marginBottom: "4px"
              }}>
                Using {memories.length} memories
              </div>
              <div style={{
                fontSize: "1.1rem",
                fontWeight: "600",
                color: "var(--text-primary)",
                marginBottom: "4px"
              }}>
                {ownership.yours} yours • {ownership.shared} shared
              </div>
              <div style={{
                fontSize: "0.85rem",
                color: "var(--text-secondary)"
              }}>
                {totalMedia} items total
              </div>
            </div>
          </div>

          {/* Style Selection */}
          <div>
            <label style={{
              display: "block",
              fontSize: "0.85rem",
              fontWeight: "600",
              color: "var(--text-primary)",
              marginBottom: "8px"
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
                    padding: "12px",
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
                    fontSize: "0.9rem",
                    fontWeight: "600",
                    color: style === s.id ? "var(--accent-primary)" : "var(--text-primary)",
                    marginBottom: "2px"
                  }}>
                    {s.label}
                  </div>
                  <div style={{
                    fontSize: "0.75rem",
                    color: "var(--text-muted)"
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
              marginBottom: "8px"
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
                    padding: "10px",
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
              gap: "8px",
              fontSize: "0.85rem",
              fontWeight: "600",
              color: "var(--text-primary)",
              marginBottom: "8px"
            }}>
              <Music size={16} strokeWidth={2} />
              Music
            </label>
            <div style={{
              display: "flex",
              gap: "8px",
              flexWrap: "wrap"
            }}>
              {musicOptions.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMusic(m.id)}
                  disabled={isGenerating}
                  style={{
                    padding: "8px 16px",
                    background: music === m.id ? "var(--accent-transparent)" : "var(--bg-tertiary)",
                    border: music === m.id ? "1px solid var(--accent-border)" : "1px solid var(--border-color)",
                    borderRadius: "20px",
                    fontSize: "0.85rem",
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

          {/* Story Toggle */}
          <div style={{
            padding: "12px",
            background: "var(--bg-tertiary)",
            border: "1px solid var(--border-color)",
            borderRadius: "10px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between"
          }}>
            <div>
              <div style={{
                fontSize: "0.9rem",
                fontWeight: "600",
                color: "var(--text-primary)",
                marginBottom: "2px"
              }}>
                Auto-generated story
              </div>
              <div style={{
                fontSize: "0.8rem",
                color: "var(--text-muted)"
              }}>
                Let AI create a narrative for your video
              </div>
            </div>
            <button
              onClick={() => setIncludeStory(!includeStory)}
              disabled={isGenerating}
              style={{
                width: "48px",
                height: "28px",
                background: includeStory ? "var(--accent-primary)" : "var(--bg-card)",
                border: includeStory ? "1px solid var(--accent-primary)" : "1px solid var(--border-color)",
                borderRadius: "14px",
                cursor: isGenerating ? "not-allowed" : "pointer",
                position: "relative",
                transition: "all 0.2s ease"
              }}
              aria-label={includeStory ? "Disable auto-generated story" : "Enable auto-generated story"}
            >
              <div style={{
                position: "absolute",
                top: "3px",
                left: includeStory ? "auto" : "3px",
                right: includeStory ? "3px" : "auto",
                width: "20px",
                height: "20px",
                background: "#ffffff",
                borderRadius: "50%",
                transition: "all 0.2s ease"
              }}>
                {includeStory && <Check size={12} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />}
              </div>
            </button>
          </div>

          {/* Use Selected Only Toggle */}
          <div style={{
            padding: "12px",
            background: "var(--bg-tertiary)",
            border: "1px solid var(--border-color)",
            borderRadius: "10px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between"
          }}>
            <div>
              <div style={{
                fontSize: "0.9rem",
                fontWeight: "600",
                color: "var(--text-primary)",
                marginBottom: "2px"
              }}>
                Use selected memories only
              </div>
              <div style={{
                fontSize: "0.8rem",
                color: "var(--text-muted)"
              }}>
                Don't retrieve additional memories
              </div>
            </div>
            <button
              onClick={() => setUseSelectedOnly(!useSelectedOnly)}
              disabled={isGenerating}
              style={{
                width: "48px",
                height: "28px",
                background: useSelectedOnly ? "var(--accent-primary)" : "var(--bg-card)",
                border: useSelectedOnly ? "1px solid var(--accent-primary)" : "1px solid var(--border-color)",
                borderRadius: "14px",
                cursor: isGenerating ? "not-allowed" : "pointer",
                position: "relative",
                transition: "all 0.2s ease"
              }}
              aria-label={useSelectedOnly ? "Disable use selected only" : "Enable use selected only"}
            >
              <div style={{
                position: "absolute",
                top: "3px",
                left: useSelectedOnly ? "auto" : "3px",
                right: useSelectedOnly ? "3px" : "auto",
                width: "20px",
                height: "20px",
                background: "#ffffff",
                borderRadius: "50%",
                transition: "all 0.2s ease"
              }}>
                {useSelectedOnly && <Check size={12} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />}
              </div>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div style={{
          padding: "16px 24px",
          borderTop: "1px solid var(--border-color)",
          display: "flex",
          gap: "12px"
        }}>
          <button
            onClick={onClose}
            disabled={isGenerating}
            style={{
              flex: 1,
              padding: "12px",
              background: "transparent",
              border: "1px solid var(--border-color)",
              borderRadius: "10px",
              fontSize: "0.9rem",
              color: "var(--text-secondary)",
              cursor: isGenerating ? "not-allowed" : "pointer",
              fontWeight: "500"
            }}
          >
            Cancel
          </button>
          <button
            onClick={() => onConfirm({ style, duration, music, includeStory, useSelectedOnly })}
            disabled={isGenerating}
            style={{
              flex: 2,
              padding: "12px",
              background: "var(--accent-gradient)",
              color: "#ffffff",
              border: "none",
              borderRadius: "10px",
              fontSize: "0.9rem",
              cursor: isGenerating ? "not-allowed" : "pointer",
              fontWeight: "600",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px"
            }}
          >
            {isGenerating ? (
              <>
                <span>Generating...</span>
              </>
            ) : (
              <>
                <Sparkles size={16} strokeWidth={2} />
                Generate Video
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default VideoConfigPanel;