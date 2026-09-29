import { Clock3, MapPin, Play, FileText, Music } from "lucide-react";
import { getMediaKind, getVideoPosterUrl } from "../../utils/media";
import { getDocumentFormatInfo } from "../../utils/documents";

function TimelineEvent({ event, onMediaClick }) {
  return (
    <div className="timeline-event-card">
      <div className="event-marker">
        <span className="dot"></span>
        <span className="line"></span>
      </div>

      <div className="event-content">
        <div className="event-header">
          <div>
            <span className="event-day-tag">{event.day} • {event.date}</span>
            <h4>{event.title}</h4>
          </div>
          <span className="event-time" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><Clock3 size={14} strokeWidth={2} />{event.time}</span>
        </div>

        <p className="event-location" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><MapPin size={14} strokeWidth={2} />{event.location}</p>
        <p className="event-description">{event.description}</p>

        {event.media && event.media.length > 0 && (
          <div className="event-media-grid">
            {event.media.map((item) => {
              const kind = getMediaKind(item);
              const posterUrl = getVideoPosterUrl(item);
              const formatInfo = kind === "document" ? getDocumentFormatInfo(item) : null;
              
              return (
                <div
                  key={item.id}
                  className="event-media-item"
                  onClick={() => onMediaClick && onMediaClick(item)}
                >
                  {kind === "video" ? (
                    <div style={{ position: "relative", width: "100%", height: "100%" }}>
                      <video
                        src={item.url}
                        poster={posterUrl}
                        muted
                        playsInline
                        preload="metadata"
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                      <div style={{
                        position: "absolute",
                        inset: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        background: "rgba(0,0,0,0.3)",
                        pointerEvents: "none"
                      }}>
                        <div style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          background: "rgba(0,0,0,0.6)",
                          borderRadius: "50%",
                          width: "40px",
                          height: "40px"
                        }}>
                          <Play size={18} style={{ color: "#fff", marginLeft: "2px" }} />
                        </div>
                      </div>
                    </div>
                  ) : kind === "document" ? (
                    <div
                      style={{
                        width: "100%",
                        height: "100%",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "16px 12px",
                        gap: "8px",
                        background: "linear-gradient(145deg, rgba(124, 58, 237, 0.12) 0%, rgba(26, 26, 36, 0.95) 100%)",
                        border: "1px solid rgba(124, 58, 237, 0.25)",
                        borderRadius: "10px",
                        textAlign: "center",
                        userSelect: "none",
                      }}
                    >
                      <div
                        style={{
                          width: "42px",
                          height: "42px",
                          borderRadius: "10px",
                          background: "var(--accent-transparent, rgba(124, 58, 237, 0.18))",
                          display: "grid",
                          placeItems: "center",
                          color: "var(--accent-primary, #7c3aed)",
                          marginBottom: "2px",
                        }}
                      >
                        <FileText size={22} />
                      </div>
                      <span
                        style={{
                          fontSize: "12px",
                          fontWeight: "600",
                          color: "var(--text-primary, #fff)",
                          maxWidth: "100%",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          lineHeight: 1.3,
                        }}
                        title={item.caption || item.name}
                      >
                        {item.caption || item.name || "Document"}
                      </span>
                      <span
                        style={{
                          fontSize: "10.5px",
                          fontWeight: "600",
                          letterSpacing: "0.5px",
                          color: "var(--accent-primary, #a78bfa)",
                          background: "rgba(124, 58, 237, 0.15)",
                          padding: "2px 8px",
                          borderRadius: "6px",
                          border: "1px solid rgba(124, 58, 237, 0.3)",
                        }}
                      >
                        {formatInfo?.fullBadge || "Document"}
                      </span>
                    </div>
                  ) : kind === "audio" ? (
                    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "8px", padding: "12px", background: "var(--bg-tertiary)" }}>
                      <Music size={32} style={{ color: "var(--accent-primary)" }} />
                      <span style={{ fontSize: "11px", color: "var(--text-secondary)" }}>{item.caption || "Audio"}</span>
                    </div>
                  ) : (
                    <img
                      src={item.url}
                      alt={item.caption || "Image media"}
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                  )}
                  {kind !== "document" && (
                    <div className="media-overlay">
                      <span className="caption-text">{item.caption}</span>
                      <span className="source-tag">{item.source}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default TimelineEvent;
