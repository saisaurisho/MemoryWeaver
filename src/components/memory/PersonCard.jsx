import { useNavigate } from "react-router-dom";

function PersonCard({ person }) {
  const navigate = useNavigate();

  return (
    <div className="person-card" onClick={() => navigate(`/people/${person.id}`)}>
      <div className="person-avatar-wrapper">
        <img src={person.avatar} alt={person.name} />
        <span className="shared-badge">✦ {person.sharedMemoriesCount} Shared</span>
      </div>

      <div className="person-info">
        <h3>{person.name}</h3>
        <p className="relation-tag">{person.relation}</p>
        <p className="bio-text">{person.bio}</p>

        <div className="person-stats">
          <div className="stat">
            <strong>{person.photosCount}</strong>
            <span>Photos Tagged</span>
          </div>
          <div className="stat">
            <strong>{person.recentMemory}</strong>
            <span>Latest Moment</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default PersonCard;
