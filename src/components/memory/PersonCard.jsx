import { useNavigate } from "react-router-dom";
import { Sparkles, Camera, Calendar, ArrowRight } from "lucide-react";

function PersonCard({ person }) {
  const navigate = useNavigate();

  const handleCardClick = () => {
    navigate(`/people/${person.id || person._id || person.key}`);
  };

  // Handle missing avatar
  const avatarSrc = person.avatar || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='72' height='72' viewBox='0 0 24 24' fill='none' stroke='%23a855f7' stroke-width='1.5'%3E%3Ccircle cx='12' cy='12' r='10'/%3E%3Cpath d='M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'/%3E%3Cpath d='M12 16v4'/%3E%3C/svg%3E";

  return (
    <div className="person-card" onClick={handleCardClick}>
      <div className="person-avatar-wrapper">
        <img src={avatarSrc} alt={person.name} />
        {person.sharedMemoriesCount > 0 && (
          <span className="shared-badge">
            <Sparkles size={12} strokeWidth={2} />
            {person.sharedMemoriesCount} Shared
          </span>
        )}
      </div>

      <div className="person-info">
        <h3>{person.name}</h3>
        <p className="relation-tag">{person.relation}</p>
        {person.bio && <p className="bio-text">{person.bio}</p>}

        <div className="person-stats">
          <div className="stat">
            <strong>{person.photosCount || 0}</strong>
            <span>Photos</span>
          </div>
          <div className="stat">
            <strong>{person.albumsCount || 0}</strong>
            <span>Albums</span>
          </div>
          {person.recentMemory && (
            <div className="stat">
              <strong>{person.recentMemory}</strong>
              <span>Latest</span>
            </div>
          )}
        </div>

        <div className="person-card-action">
          <span>View Profile</span>
          <ArrowRight size={14} strokeWidth={2} />
        </div>
      </div>
    </div>
  );
}

export default PersonCard;
