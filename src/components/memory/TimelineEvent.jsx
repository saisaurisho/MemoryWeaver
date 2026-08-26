import { Clock3, MapPin, Play } from "lucide-react";
import { getMediaKind, getVideoPosterUrl } from "../../utils/media";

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
                  ) : (
                    <img src={item.url} alt={item.caption} loading="lazy" />
                  )}
                  <div className="media-overlay">
                    <span className="caption-text">{item.caption}</span>
                    <span className="source-tag">{item.source}</span>
                  </div>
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
