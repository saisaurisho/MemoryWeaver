import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import { useMemSpace } from "../context/MemSpaceContext";
import { placesAPI, memoriesAPI } from "../services/api";
import { ArrowLeft, MapPin, AlertCircle, RefreshCw } from "lucide-react";
import { MapContainer, TileLayer, Marker } from "react-leaflet";
import L from "leaflet";

// Fix leaflet icon issue in React by setting icon URLs directly
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

function PlaceDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { filterMemory, activeMemSpaceId } = useMemSpace();
  const [place, setPlace] = useState(null);
  const [memories, setMemories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = async () => {
    if (!activeMemSpaceId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const placeData = await placesAPI.get(id, activeMemSpaceId);
      const allMemories = await memoriesAPI.list(activeMemSpaceId);

      // Ensure id consistency
      const normalizedPlace = { ...placeData, id: placeData.key || placeData._id };
      setPlace(normalizedPlace);

      // Filter memories belonging to this place and in current space
      const placeMemories = allMemories.filter((m) => {
        const isRelated = normalizedPlace.memoryIds?.includes(m._id) || m.location?.name === normalizedPlace.name;
        return isRelated && filterMemory(m);
      });

      setMemories(placeMemories);
    } catch (err) {
      console.error("Failed to fetch place details", err);
      setError(err?.status === 404 ? "not-found" : (err?.message || "Failed to load place details"));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [id, filterMemory, activeMemSpaceId]);

  if (isLoading) {
    return (
      <AppLayout title="Loading Place..." hideSidebar>
        <div style={{ textAlign: "center", padding: "60px", color: "var(--text-muted)" }}>
          Loading details...
        </div>
      </AppLayout>
    );
  }

  if (!activeMemSpaceId) {
    return (
      <AppLayout title="No Memory Space Selected" hideSidebar>
        <div style={{ textAlign: "center", padding: "60px" }}>
          <h2>No Memory Space Selected</h2>
          <p style={{ color: "var(--text-muted)", marginBottom: "20px" }}>
            Please select a Memory Space to view place details.
          </p>
          <button onClick={() => navigate("/dashboard")} className="primary-button" style={{ marginTop: "20px" }}>
            Go to Dashboard
          </button>
        </div>
      </AppLayout>
    );
  }

  if (error && error !== "not-found") {
    return (
      <AppLayout title="Unable to Load Place">
        <div style={{ textAlign: "center", padding: "60px" }}>
          <AlertCircle size={32} style={{ color: "var(--color-danger, #ef4444)", margin: "0 auto 12px" }} />
          <h2>Unable to Load Place</h2>
          <p style={{ color: "var(--text-secondary)", marginBottom: "20px" }}>
            {error}
          </p>
          <div style={{ display: "inline-flex", gap: "12px", justifyContent: "center" }}>
            <button onClick={fetchData} className="secondary-button" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <RefreshCw size={15} /> Try Again
            </button>
            <button onClick={() => navigate("/places")} className="primary-button" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              Return to Places
            </button>
          </div>
        </div>
      </AppLayout>
    );
  }

  if (!place) {
    return (
      <AppLayout title="Place Not Found">
        <div style={{ textAlign: "center", padding: "60px" }}>
          <h2>Place not found</h2>
          <button onClick={() => navigate("/places")} className="primary-button" style={{ marginTop: "20px" }}>
            Return to Places
          </button>
        </div>
      </AppLayout>
    );
  }

  // Calculate metrics
  const sortedMemories = [...memories].sort((a, b) => new Date(a.date) - new Date(b.date));
  const firstMemory = sortedMemories.length > 0 ? sortedMemories[0].date : null;
  const latestMemory = sortedMemories.length > 0 ? sortedMemories[sortedMemories.length - 1].date : null;

  const formatDate = (dateStr) => {
    if (!dateStr) return "Unknown";
    const opts = { year: 'numeric', month: 'long', day: 'numeric' };
    return new Date(dateStr).toLocaleDateString(undefined, opts);
  };

  const hasCoords = place.coordinates && place.coordinates.lat && place.coordinates.lng;

  return (
    <AppLayout title={place.name} subtitle={place.region} hideSidebar>
      {/* Header / Map Banner */}
      <div style={{ display: "flex", gap: "20px", marginBottom: "30px", alignItems: "flex-start" }}>
        <button
          onClick={() => navigate(-1)}
          className="secondary-button icon-only"
          title="Go Back"
          style={{ flexShrink: 0 }}
        >
          <ArrowLeft size={20} />
        </button>

        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "20px" }}>
          <div style={{ display: "flex", gap: "20px", alignItems: "flex-end" }}>
            <img
              src={place.coverImage}
              alt={place.name}
              style={{ width: "120px", height: "120px", objectFit: "cover", borderRadius: "12px", border: "3px solid var(--border-color)" }}
            />
            <div>
              <h1 style={{ margin: "0 0 8px 0", color: "var(--text-primary)" }}>{place.name}</h1>
              <div style={{ display: "flex", gap: "16px", color: "var(--text-secondary)", fontSize: "14px" }}>
                <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <MapPin size={16} /> {place.region}
                </span>
                <span>•</span>
                <span>{memories.length} {memories.length === 1 ? "Memory" : "Memories"}</span>
              </div>
            </div>
          </div>

          {hasCoords && (
            <div style={{ height: "200px", borderRadius: "12px", overflow: "hidden", border: "1px solid var(--border-color)", zIndex: 1 }}>
              <MapContainer
                center={[place.coordinates.lat, place.coordinates.lng]}
                zoom={14}
                style={{ height: "100%", width: "100%" }}
                scrollWheelZoom={false}
                zoomControl={false}
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
                />
                <Marker position={[place.coordinates.lat, place.coordinates.lng]} />
              </MapContainer>
            </div>
          )}
        </div>

        {/* Metrics Card */}
        <div style={{ width: "250px", background: "var(--bg-card)", padding: "20px", borderRadius: "12px", border: "1px solid var(--border-color)", flexShrink: 0 }}>
          <h3 style={{ margin: "0 0 16px 0", fontSize: "14px", color: "var(--text-primary)" }}>Place Metrics</h3>

          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div>
              <div style={{ fontSize: "12px", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "4px" }}>First Memory</div>
              <div style={{ fontSize: "14px", fontWeight: "600", color: "var(--text-primary)" }}>{formatDate(firstMemory)}</div>
            </div>

            <div>
              <div style={{ fontSize: "12px", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "4px" }}>Latest Memory</div>
              <div style={{ fontSize: "14px", fontWeight: "600", color: "var(--text-primary)" }}>{formatDate(latestMemory)}</div>
            </div>

            {place.spots && place.spots.length > 0 && (
              <div>
                <div style={{ fontSize: "12px", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "8px" }}>Notable Spots</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                  {place.spots.map((spot, idx) => (
                    <span key={idx} style={{ background: "var(--bg-tertiary)", padding: "4px 8px", borderRadius: "4px", fontSize: "12px", color: "var(--text-secondary)" }}>
                      {spot}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div style={{ borderTop: "1px solid var(--border-color)", paddingTop: "30px" }}>
        <h2 style={{ marginBottom: "20px", color: "var(--text-primary)" }}>Memories from {place.name}</h2>
        {memories.length === 0 ? (
          <div style={{ textAlign: "center", padding: "40px", color: "var(--text-muted)", background: "var(--bg-card)", borderRadius: "12px", border: "1px dashed var(--border-color)" }}>
            No memories found for this place in your current MemSpace.
          </div>
        ) : (
          <div className="memories-grid">
            {memories.map((memory) => (
              <MemoryCard key={memory.id} memory={memory} />
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}

export default PlaceDetailPage;
