import { useNavigate } from "react-router-dom";
import { MapPin } from "lucide-react";

function PlaceCard({ place }) {
  const navigate = useNavigate();

  return (
    <div className="place-card" onClick={() => navigate(`/places/${place.id}`)}>
      <div className="place-cover">
        <img src={place.coverImage} alt={place.name} />
        <div className="place-overlay"></div>
        <span className="place-region">{place.region}</span>
      </div>

      <div className="place-details">
        <h3 style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}><MapPin size={18} strokeWidth={2} />{place.name}</h3>
        <p className="place-visited">Last visited: {place.lastVisited}</p>

        <div className="place-spots">
          {place.spots?.slice(0, 3).map((spot, i) => (
            <span key={i} className="spot-tag">
              {spot}
            </span>
          ))}
        </div>

        <div className="place-footer">
          <span>{place.memoriesCount} Memories</span>
          <span>{place.mediaCount} Media Files</span>
        </div>
      </div>
    </div>
  );
}

export default PlaceCard;
