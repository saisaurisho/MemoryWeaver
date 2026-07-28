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
          <Link to="/places" className="back-link" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12"></line>
              <polyline points="12 19 5 12 12 5"></polyline>
            </svg>
            Back to Places
          </Link>

          <div className="hero-meta-row">
            <span className="hero-badge" style={{ display: "inline-flex", alignItems: "center" }}>
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: "4px" }}>
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                <circle cx="12" cy="10" r="3"></circle>
              </svg>
              {place.region}, {place.country}
            </span>
            <span className="hero-badge" style={{ display: "inline-flex", alignItems: "center" }}>
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: "4px" }}>
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
                <circle cx="12" cy="13" r="4"></circle>
              </svg>
              {place.mediaCount} Assets
            </span>
            <span className="hero-badge" style={{ display: "inline-flex", alignItems: "center" }}>
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: "4px" }}>
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
              </svg>
              Last visited: {place.lastVisited}
            </span>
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
