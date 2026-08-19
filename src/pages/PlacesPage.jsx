import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout";
import PlaceCard from "../components/memory/PlaceCard";
import { useMemSpace } from "../context/MemSpaceContext";
import { placesAPI, memoriesAPI } from "../services/api";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Fix leaflet icon issue in React
import icon from "leaflet/dist/images/marker-icon.png";
import iconShadow from "leaflet/dist/images/marker-shadow.png";

let DefaultIcon = L.icon({
  iconUrl: icon,
  shadowUrl: iconShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});
L.Marker.prototype.options.icon = DefaultIcon;

// Component to handle map centering logic
function MapController({ places, memories, filterMemory }) {
  const map = useMap();
  const [centered, setCentered] = useState(false);

  useEffect(() => {
    if (centered) return;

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
    }
  }, [places, memories, filterMemory, map, centered]);

  return null;
}

function PlacesPage() {
  const navigate = useNavigate();
  const { activeMemSpaceId, filterMemory } = useMemSpace();
  const [places, setPlaces] = useState([]);
  const [memories, setMemories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const [placesData, memoriesData] = await Promise.all([
          placesAPI.list(),
          memoriesAPI.list()
        ]);
        setPlaces(placesData.map((p) => ({ ...p, id: p.key || p._id })));
        setMemories(memoriesData.map((m) => ({ ...m, id: m._id })));
      } catch (err) {
        console.error("Failed to fetch data for places page", err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [activeMemSpaceId]);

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
          zIndex: 1 // Keep leaflet below overlays like modals/nav
        }}
      >
        <MapContainer 
          center={[20, 0]} 
          zoom={2} 
          style={{ height: "100%", width: "100%", zIndex: 1 }}
          scrollWheelZoom={true}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
          />
          {!isLoading && (
            <MapController places={places} memories={memories} filterMemory={filterMemory} />
          )}
          
          {markers.map((marker, idx) => (
            <Marker key={idx} position={marker.position}>
              <Popup>
                <div style={{ padding: "4px", textAlign: "center" }}>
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
        <div style={{ textAlign: "center", padding: "40px", color: "var(--text-muted)" }}>
          Loading places...
        </div>
      ) : filteredPlaces.length === 0 ? (
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "20px", boxShadow: "0 8px 24px rgba(0,0,0,0.03)" }}>
          <div className="empty-state-container">
            <div className="empty-state-icon-ring">
              <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                <circle cx="12" cy="10" r="3"/>
              </svg>
            </div>
            <h3 className="empty-state-title">No places discovered yet</h3>
            <p className="empty-state-body">
              Import your photo library or Google Takeout archive to automatically extract geolocation data and pin your memories on the map.
            </p>
            <div className="empty-state-actions">
              <button className="secondary-button compact" onClick={() => navigate("/memories")}>
                Browse Memories
              </button>
              <button className="primary-button compact" onClick={() => navigate("/sources")}>
                Import Photos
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
