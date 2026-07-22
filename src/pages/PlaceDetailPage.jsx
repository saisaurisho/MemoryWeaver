import { useParams, Link } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import { MOCK_PLACES } from "../data/placesData";
import { MOCK_MEMORIES } from "../data/memoriesData";

function PlaceDetailPage() {
  const { id } = useParams();
  const place = MOCK_PLACES.find((p) => p.id === id) || MOCK_PLACES[0];

  const associatedMemories = MOCK_MEMORIES.filter((m) =>
    place.memoryIds?.includes(m.id)
  );

  return (
    <AppLayout title={place.name} subtitle="LOCATION MEMORY HUB">
      <div className="memory-detail-hero">
        <img src={place.coverImage} alt={place.name} className="hero-bg-img" />
        <div className="hero-overlay"></div>

        <div className="hero-content-inner">
          <Link to="/places" className="back-link">
            ← Back to Places
          </Link>

          <div className="hero-meta-row">
            <span className="hero-badge">📍 {place.region}, {place.country}</span>
            <span className="hero-badge">📸 {place.mediaCount} Assets</span>
            <span className="hero-badge">📅 Last visited: {place.lastVisited}</span>
          </div>

          <h1 className="memory-hero-title">{place.name}</h1>
          <p className="memory-hero-subtitle">Geotagged memory hub with {place.memoriesCount} collections</p>
        </div>
      </div>

      <div className="spots-container-box">
        <h3>Known Spots & Landmarks Visited</h3>
        <div className="spots-flex">
          {place.spots?.map((spot, i) => (
            <span key={i} className="spot-badge-lg">
              📍 {spot}
            </span>
          ))}
        </div>
      </div>

      <div className="place-memories-section">
        <h3>Memories associated with {place.name}</h3>
        {associatedMemories.length > 0 ? (
          <div className="memories-grid">
            {associatedMemories.map((mem) => (
              <MemoryCard key={mem.id} memory={mem} />
            ))}
          </div>
        ) : (
          <p className="no-memories-msg">No active memory collections linked to this location yet.</p>
        )}
      </div>
    </AppLayout>
  );
}

export default PlaceDetailPage;
