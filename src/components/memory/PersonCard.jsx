import { useNavigate } from "react-router-dom";
import { Sparkles, ArrowRight } from "lucide-react";
import { getDefaultAvatar } from "../../utils/avatar";

function PersonCard({ person }) {
  const navigate = useNavigate();

  const handleCardClick = () => {
    navigate(`/people/${person.id || person._id || person.key}`, {
      state: { personData: person },
    });
  };

  const defaultAvatar = getDefaultAvatar(person.name);
  const avatarSrc = person.avatar || person.profilePicture || defaultAvatar;

  return (
    <div className="person-card" onClick={handleCardClick}>
      <div className="person-avatar-wrapper">
        <img
          src={avatarSrc}
          alt={person.name}
          onError={(e) => {
            if (e.target.src !== defaultAvatar) {
              e.target.src = defaultAvatar;
            }
          }}
        />
        {person.sharedMemoriesCount > 0 && (
          <span className="shared-badge">
            <Sparkles size={12} strokeWidth={2} />
            {person.sharedMemoriesCount} Shared
          </span>
        )}
      </div>

      <div className="person-info">
        <h3>{person.name}</h3>
        <p className="relation-tag">{person.relation || (person.username ? `@${person.username}` : "Friend")}</p>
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
