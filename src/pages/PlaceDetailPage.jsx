import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, MapPin, Camera, Clock3 } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import { placesAPI, memoriesAPI } from "../services/api";

function PlaceDetailPage() {
  const { id } = useParams();
  const [place, setPlace] = useState(null);
  const [associatedMemories, setAssociatedMemories] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPlaceData = async () => {
      try {
        setLoading(true);
        const placeData = await placesAPI.get(id);
        const normalizedPlace = { ...placeData, id: placeData.key };
        setPlace(normalizedPlace);

        // Fetch memories
        const allMemories = await memoriesAPI.list();
        const normalizedMemories = allMemories.map((m) => ({ ...m, id: m._id }));
        
        const filtered = normalizedMemories.filter((m) =>
          normalizedPlace.memoryIds?.includes(m.id) || normalizedPlace.memoryIds?.includes(m._id)
        );
        setAssociatedMemories(filtered);
      } catch (err) {
        console.error("Failed to fetch place details", err);
      } finally {
        setLoading(false);
      }
    };
    fetchPlaceData();
  }, [id]);

  if (loading) {
    return (
      <AppLayout title="Loading..." subtitle="LOCATION MEMORY HUB">
        <div style={{ textAlign: "center", padding: "50px", color: "var(--text-secondary)" }}>
          Loading destination details...
        </div>
      </AppLayout>
    );
  }

  if (!place) {
    return (
      <AppLayout title="Not Found" subtitle="LOCATION MEMORY HUB">
        <div style={{ textAlign: "center", padding: "50px" }}>
          <p style={{ color: "var(--text-secondary)", marginBottom: "20px" }}>Place details could not be found.</p>
          <Link to="/places" className="primary-button" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <ArrowLeft size={16} /> Back to Places
          </Link>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title={place.name} subtitle="LOCATION MEMORY HUB">
      <div className="memory-detail-hero" style={{ position: "relative", minHeight: "260px", color: "#ffffff", padding: "40px", borderRadius: "20px", overflow: "hidden", marginBottom: "30px" }}>
        <img src={place.coverImage} alt={place.name} className="hero-bg-img" style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover", zIndex: 1 }} />
        <div className="hero-overlay" style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", background: "rgba(0,0,0,0.5)", zIndex: 2 }}></div>

        <div className="hero-content-inner" style={{ position: "relative", zIndex: 3, textAlign: "left" }}>
          <Link to="/places" className="back-link" style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "rgba(255,255,255,0.8)", textDecoration: "none", marginBottom: "20px" }}>
            <ArrowLeft size={14} strokeWidth={2.5} />
            Back to Places
          </Link>

          <div className="hero-meta-row" style={{ display: "flex", gap: "15px", flexWrap: "wrap", marginBottom: "15px" }}>
            <span className="hero-badge" style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(255,255,255,0.2)", padding: "4px 10px", borderRadius: "20px", fontSize: "0.8rem" }}>
              <MapPin size={12} strokeWidth={2} />
              {place.region}, {place.country}
            </span>
            {place.mediaCount && (
              <span className="hero-badge" style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(255,255,255,0.2)", padding: "4px 10px", borderRadius: "20px", fontSize: "0.8rem" }}>
                <Camera size={12} strokeWidth={2} />
                {place.mediaCount} Assets
              </span>
            )}
            {place.lastVisited && (
              <span className="hero-badge" style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(255,255,255,0.2)", padding: "4px 10px", borderRadius: "20px", fontSize: "0.8rem" }}>
                <Clock3 size={12} strokeWidth={2} />
                Last visited: {place.lastVisited}
              </span>
            )}
          </div>

          <h1 className="memory-hero-title" style={{ fontFamily: "DM Serif Display, serif", fontSize: "2.5rem", margin: "0 0 10px" }}>{place.name}</h1>
          <p className="memory-hero-subtitle" style={{ color: "rgba(255,255,255,0.8)", margin: 0 }}>Geotagged memory hub with {associatedMemories.length} collections</p>
        </div>
      </div>

      <div className="spots-container-box" style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "20px", padding: "24px", textAlign: "left", marginBottom: "30px" }}>
        <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.3rem", margin: "0 0 15px" }}>Known Spots & Landmarks Visited</h3>
        <div className="spots-flex" style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          {place.spots?.map((spot, i) => (
            <span key={i} className="spot-badge-lg" style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", padding: "6px 12px", borderRadius: "10px", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
              <MapPin size={12} strokeWidth={2} /> {spot}
            </span>
          ))}
        </div>
      </div>

      <div className="place-memories-section" style={{ marginTop: "40px" }}>
        <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.5rem", color: "var(--text-primary)", textAlign: "left", marginBottom: "20px" }}>Memories associated with {place.name}</h3>
        {associatedMemories.length > 0 ? (
          <div className="memories-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "25px" }}>
            {associatedMemories.map((mem) => (
              <MemoryCard key={mem.id} memory={mem} />
            ))}
          </div>
        ) : (
          <p className="no-memories-msg" style={{ color: "var(--text-muted)", padding: "30px", background: "var(--bg-card)", borderRadius: "20px", border: "1px solid var(--border-color)" }}>No active memory collections linked to this location yet.</p>
        )}
      </div>
    </AppLayout>
  );
}

export default PlaceDetailPage;
