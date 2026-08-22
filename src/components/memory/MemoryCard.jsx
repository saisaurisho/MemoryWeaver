import { useNavigate } from "react-router-dom";
import { MapPin, Camera, Users, Heart, Archive } from "lucide-react";

function MemoryCard({ memory, layout = "grid", isMultiSelectActive = false, isSelected = false, onSelectToggle, onFavoriteToggle, onArchiveToggle }) {
  const navigate = useNavigate();

  const handleCardClick = () => {
    // If multi-select is active or user clicked a button/checkbox, don't trigger navigate
    if (isMultiSelectActive) {
      if (onSelectToggle) onSelectToggle(memory.id);
      return;
    }
    navigate(`/memories/${memory.id}`);
  };

  const isList = layout === "list";

  return (
    <div
      className={`memory-card-visual ${isList ? "list-layout" : ""} ${isSelected ? "selected" : ""}`}
      onClick={handleCardClick}
      role="button"
      tabIndex={0}
      aria-label={`Memory: ${memory.title}${memory.location ? `, located at ${memory.location}` : ''}`}
      aria-pressed={isSelected}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleCardClick();
        }
      }}
      style={{
        display: isList ? "flex" : "block",
        flexDirection: isList ? "row" : "column",
        gap: isList ? "1.5rem" : "0",
        padding: isList ? "1rem" : "0",
        background: "var(--bg-card)",
        border: isSelected ? "1px solid var(--accent-primary)" : "1px solid var(--border-color)",
        borderRadius: "12px",
        overflow: "hidden",
        position: "relative",
        cursor: "pointer",
        transition: "all 0.2s ease"
      }}
    >
      {/* SELECTION CHECKBOX IN MULTI-SELECT MODE */}
      {isMultiSelectActive && (
        <div 
          style={{
            position: "absolute",
            top: "10px",
            left: "10px",
            zIndex: 10,
            background: "rgba(8, 8, 12, 0.8)",
            borderRadius: "4px",
            padding: "4px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            border: "1px solid var(--border-color)"
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (onSelectToggle) onSelectToggle(memory.id);
          }}
        >
          <input 
            type="checkbox" 
            checked={isSelected} 
            onChange={() => {}} 
            style={{ width: "16px", height: "16px", cursor: "pointer", accentColor: "var(--accent-primary)" }} 
          />
        </div>
      )}

      {/* CARD MEDIA */}
      <div 
        className="card-media"
        style={{
          width: isList ? "200px" : "100%",
          height: isList ? "130px" : "200px",
          flexShrink: 0,
          position: "relative",
          borderRadius: isList ? "8px" : "0",
          overflow: "hidden"
        }}
      >
        <img 
          src={memory.coverImage} 
          alt={memory.title} 
          loading="lazy" 
          style={{ width: "100%", height: "100%", objectFit: "cover" }} 
        />
        <div className="card-overlay-gradient"></div>

        {!isList && (
          <div className="card-top-badges">
            <span className="location-badge">
              <MapPin size={14} strokeWidth={2} /> {memory.location}
            </span>
            <span className="media-count-badge">
              <Camera size={14} strokeWidth={2} /> {memory.mediaCount}
            </span>
          </div>
        )}
      </div>

      {/* CARD DETAILS */}
      <div 
        className="card-details" 
        style={{ 
          padding: isList ? "0.25rem 0" : "1.25rem", 
          flexGrow: 1, 
          display: "flex", 
          flexDirection: "column", 
          justifyContent: "space-between" 
        }}
      >
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.25rem" }}>
            <span className="card-date">{memory.dateFormatted}</span>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <button 
                title={memory.favorite ? "Unfavorite" : "Favorite"}
                style={{ background: "none", border: "none", color: memory.favorite ? "#ef4444" : "var(--text-muted)", cursor: "pointer", padding: "2px" }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (onFavoriteToggle) onFavoriteToggle(memory.id);
                }}
              >
                <Heart size={18} strokeWidth={2} fill={memory.favorite ? "#ef4444" : "none"} />
              </button>
              <button 
                title={memory.archived ? "Unarchive" : "Archive"}
                style={{ background: "none", border: "none", color: memory.archived ? "var(--accent-primary)" : "var(--text-muted)", cursor: "pointer", padding: "2px" }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (onArchiveToggle) onArchiveToggle(memory.id);
                }}
              >
                <Archive size={18} strokeWidth={2} />
              </button>
            </div>
          </div>
          <h3 className="card-title" style={{ fontSize: "1.1rem", fontWeight: "600", marginBottom: "0.5rem" }}>{memory.title}</h3>
          <p className="card-desc" style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "1rem" }}>{memory.description}</p>
        </div>

        <div className="card-footer" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto" }}>
          <div className="source-pills">
            {memory.sources?.slice(0, 2).map((s, idx) => (
              <span key={idx} className="source-pill">
                {s.name}
              </span>
            ))}
          </div>

          <div className="card-people-avatars">
            <span className="people-badge" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <Users size={16} strokeWidth={2} /> {memory.peopleCount || memory.peopleIds?.length || 1}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default MemoryCard;
