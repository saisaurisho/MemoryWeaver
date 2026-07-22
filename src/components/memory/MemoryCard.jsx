import { useNavigate } from "react-router-dom";

function MemoryCard({ memory }) {
  const navigate = useNavigate();

  return (
    <div
      className="memory-card-visual"
      onClick={() => navigate(`/memories/${memory.id}`)}
    >
      <div className="card-media">
        <img src={memory.coverImage} alt={memory.title} loading="lazy" />
        <div className="card-overlay-gradient"></div>

        <div className="card-top-badges">
          <span className="location-badge">
            📍 {memory.location}
          </span>
          <span className="media-count-badge">
            📸 {memory.mediaCount}
          </span>
        </div>
      </div>

      <div className="card-details">
        <span className="card-date">{memory.dateFormatted}</span>
        <h3 className="card-title">{memory.title}</h3>
        <p className="card-desc">{memory.description}</p>

        <div className="card-footer">
          <div className="source-pills">
            {memory.sources?.slice(0, 2).map((s, idx) => (
              <span key={idx} className="source-pill">
                {s.name}
              </span>
            ))}
          </div>

          <div className="card-people-avatars">
            <span className="people-badge">
              👥 {memory.peopleCount || memory.peopleIds?.length || 1}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default MemoryCard;
