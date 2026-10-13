import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, RefreshCw } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import PlaceCard from "../components/memory/PlaceCard";
import { useMemSpace } from "../context/MemSpaceContext";
import { placesAPI, memoriesAPI } from "../services/api";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";

// Fix leaflet icon issue in React by setting icon URLs directly
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Component to handle map centering logic
function MapController({ places, memories, filterMemory }) {
  const map = useMap();
  const [centered, setCentered] = useState(false);

  useEffect(() => {
    // Only center on initial load, not on every data change
    if (centered) return;

    // Small delay to ensure map is fully rendered
    const timer = setTimeout(() => {
      // Try geolocation first
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            map.flyTo([position.coords.latitude, position.coords.longitude], 12);
            setCentered(true);
          },
          () => {
            fitToBounds();
          }
        );
      } else {
        fitToBounds();
      }
    }, 100);

    return () => clearTimeout(timer);

    function fitToBounds() {
      const activeMemories = memories.filter(filterMemory);
      const points = [];

      // Collect points from places
      places.forEach(p => {
        if (p.memoryIds?.some(memId => activeMemories.some(m => m.id === memId || m._id === memId))) {
          if (p.coordinates && p.coordinates.lat && p.coordinates.lng) {
            points.push([p.coordinates.lat, p.coordinates.lng]);
          }
        }
      });

      // Collect points from memories directly if they have coords
      activeMemories.forEach(m => {
        if (m.location && m.location.coordinates) {
          points.push([m.location.coordinates[1], m.location.coordinates[0]]); // [lat, lng]
        }
      });

      if (points.length > 0) {
        const bounds = L.latLngBounds(points);
        map.fitBounds(bounds, { padding: [50, 50], maxZoom: 14 });
      } else {
        // Neutral default (World view)
        map.setView([20, 0], 2);
      }
      setCentered(true);
      
      // Invalidate map size after fitting bounds to ensure proper rendering
      setTimeout(() => {
        map.invalidateSize();
      }, 200);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]); // Only depend on map instance, not data changes

  return null;
}

function PlacesPage() {
  const navigate = useNavigate();
  const { activeMemSpaceId, filterMemory } = useMemSpace();
  const [places, setPlaces] = useState([]);
  const [memories, setMemories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [placesError, setPlacesError] = useState(null);

  const fetchData = useCallback(async () => {
    if (!activeMemSpaceId) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setPlacesError(null);
    try {
      const [placesData, memoriesData] = await Promise.all([
        placesAPI.list(activeMemSpaceId),
        memoriesAPI.list(activeMemSpaceId)
      ]);
      setPlaces(placesData.map((p) => ({ ...p, id: p.key || p._id })));
      setMemories(memoriesData.map((m) => ({ ...m, id: m._id })));
    } catch (err) {
      setPlaces([]);
      setMemories([]);
      setPlacesError(err?.message || "Failed to load places. Please check your connection.");
    } finally {
      setIsLoading(false);
    }
  }, [activeMemSpaceId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const activeMemories = memories.filter(filterMemory);
  
  // Filter places that have active memories in the current space
  const filteredPlaces = places.filter((p) => {
    return p.memoryIds?.some((memId) => activeMemories.some((m) => m.id === memId || m._id === memId));
  });

  // Consolidate markers: use place coordinates or extract unique coordinates from active memories
  const markers = [];
  filteredPlaces.forEach(p => {
    if (p.coordinates && p.coordinates.lat && p.coordinates.lng) {
      markers.push({
        id: p.id,
        name: p.name,
        position: [p.coordinates.lat, p.coordinates.lng],
        memoriesCount: p.memoriesCount || 0,
        isPlace: true,
        coverImage: p.coverImage
      });
    }
  });

  activeMemories.forEach(m => {
    if (m.location && m.location.coordinates && m.location.coordinates.length === 2) {
      // Check if already covered by a place marker roughly
      const lat = m.location.coordinates[1];
      const lng = m.location.coordinates[0];
      const exists = markers.some(marker => 
        Math.abs(marker.position[0] - lat) < 0.01 && 
        Math.abs(marker.position[1] - lng) < 0.01
      );
      if (!exists) {
        markers.push({
          id: m.id,
          name: m.location.name || "Memory Location",
          position: [lat, lng],
          memoriesCount: 1,
          isPlace: false,
          coverImage: m.coverImage
        });
      }
    }
  });

  return (
    <AppLayout title="Places & Destinations" subtitle="GEOGRAPHICAL MEMORY EXPLORATION">
      {/* MAP VIEW */}
      <div 
        style={{
          height: "400px",
          borderRadius: "12px",
          overflow: "hidden",
          marginBottom: "30px",
          border: "1px solid var(--border-color)",
          boxShadow: "0 10px 30px rgba(0,0,0,0.1)",
          zIndex: 1, // Keep leaflet below overlays like modals/nav
          position: "relative"
        }}
      >
        <MapContainer 
          center={[20, 0]} 
          zoom={2} 
          style={{ height: "100%", width: "100%", zIndex: 1 }}
          scrollWheelZoom={true}
          whenReady={() => {
            // Ensure map is properly sized when ready
            const mapContainer = document.querySelector('.leaflet-container');
            if (mapContainer) {
              mapContainer.style.zIndex = '1';
            }
          }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
            maxZoom={19}
          />
          {!isLoading && (
            <MapController places={places} memories={memories} filterMemory={filterMemory} />
          )}
          
          {markers.map((marker, idx) => (
            <Marker key={idx} position={marker.position}>
              <Popup>
                <div style={{ padding: "4px", textAlign: "center", minWidth: "150px" }}>
                  {marker.coverImage && (
                    <img 
                      src={marker.coverImage} 
                      alt={marker.name}
                      style={{ width: "100%", height: "80px", objectFit: "cover", borderRadius: "6px", marginBottom: "8px" }}
                    />
                  )}
                  <h4 style={{ margin: "0 0 4px 0", fontSize: "14px", color: "var(--text-primary)" }}>{marker.name}</h4>
                  <p style={{ margin: "0 0 8px 0", fontSize: "12px", color: "var(--text-secondary)" }}>
                    {marker.memoriesCount} {marker.memoriesCount === 1 ? "Memory" : "Memories"}
                  </p>
                  {marker.isPlace && (
                    <button 
                      onClick={() => navigate(`/places/${marker.id}`)}
                      style={{ 
                        background: "var(--accent-primary)", 
                        color: "white", 
                        border: "none", 
                        padding: "4px 12px", 
                        borderRadius: "4px", 
                        cursor: "pointer",
                        fontSize: "12px",
                        width: "100%"
                      }}
                    >
                      View Details
                    </button>
                  )}
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>

      {/* PLACES GRID */}
      {isLoading ? (
        <div style={{ 
          textAlign: "center", 
          padding: "60px 40px", 
          color: "var(--text-secondary)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "16px"
        }}>
          <div style={{ 
            width: "40px", 
            height: "40px", 
            borderRadius: "50%", 
            border: "3px solid var(--accent-border)", 
            borderTopColor: "var(--accent-primary)",
            animation: "spin 1s linear infinite"
          }}></div>
          <p style={{ margin: 0 }}>Loading places...</p>
        </div>
      ) : placesError ? (
        <div style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          borderRadius: "16px",
          padding: "48px 32px",
          textAlign: "center",
          maxWidth: "560px",
          margin: "0 auto",
        }}>
          <div style={{
            width: "56px",
            height: "56px",
            borderRadius: "50%",
            background: "rgba(239, 68, 68, 0.12)",
            color: "var(--color-danger, #ef4444)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 16px",
          }}>
            <AlertCircle size={28} />
          </div>
          <h3 style={{ fontSize: "1.1rem", fontWeight: "600", color: "var(--text-primary)", margin: "0 0 8px" }}>
            Unable to Load Places
          </h3>
          <p style={{ fontSize: "0.9rem", color: "var(--text-secondary)", margin: "0 0 20px" }}>
            {placesError}
          </p>
          <button
            onClick={fetchData}
            className="primary-button"
            style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}
          >
            <RefreshCw size={15} /> Try Again
          </button>
        </div>
      ) : filteredPlaces.length === 0 ? (
        <div style={{ 
          background: "var(--bg-card)", 
          border: "1px solid var(--border-color)", 
          borderRadius: "16px", 
          boxShadow: "0 8px 24px rgba(0,0,0,0.03)",
          padding: "48px 32px"
        }}>
          <div style={{ textAlign: "center" }}>
            <div style={{ 
              width: "48px", 
              height: "48px", 
              borderRadius: "50%", 
              background: "var(--accent-transparent)", 
              display: "flex", 
              alignItems: "center", 
              justifyContent: "center",
              margin: "0 auto 16px"
            }}>
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="var(--accent-primary)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                <circle cx="12" cy="10" r="3"/>
              </svg>
            </div>
            <h3 style={{ 
              fontSize: "1.1rem", 
              fontWeight: "600", 
              color: "var(--text-primary)", 
              margin: "0 0 8px" 
            }}>
              No places discovered yet
            </h3>
            <p style={{ 
              fontSize: "0.9rem", 
              color: "var(--text-secondary)", 
              margin: "0 0 20px",
              maxWidth: "400px",
              marginLeft: "auto",
              marginRight: "auto"
            }}>
              Import your photo library or Google Takeout archive to automatically extract geolocation data and pin your memories on the map.
            </p>
            <div style={{ display: "flex", gap: "12px", justifyContent: "center" }}>
              <button 
                className="secondary-button compact" 
                onClick={() => navigate("/memories")}
                style={{ padding: "8px 16px" }}
              >
                Browse Memories
              </button>
              <button 
                type="button"
                className="primary-button compact" 
                onClick={() => {
                  const addBtn = document.querySelector('.add-memory-button');
                  if (addBtn) addBtn.click();
                  else navigate('/memories');
                }}
                style={{ padding: "8px 16px" }}
              >
                Add Memory
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="places-page-grid">
          {filteredPlaces.map((place) => (
            <PlaceCard key={place.id} place={place} />
          ))}
        </div>
      )}
    </AppLayout>
  );
}

export default PlacesPage;
