import { Clock3, MapPin } from "lucide-react";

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
            {event.media.map((item) => (
              <div
                key={item.id}
                className="event-media-item"
                onClick={() => onMediaClick && onMediaClick(item)}
              >
                <img src={item.url} alt={item.caption} loading="lazy" />
                <div className="media-overlay">
                  <span className="caption-text">{item.caption}</span>
                  <span className="source-tag">{item.source}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default TimelineEvent;
