import { useState, useEffect } from "react";
import { X } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import PlaceCard from "../components/memory/PlaceCard";
import { useMemSpace } from "../context/MemSpaceContext";
import { placesAPI } from "../services/api";

function PlacesPage() {
  const [selectedPlace, setSelectedPlace] = useState(null);
  const { activeMemSpaceId } = useMemSpace();
  const [places, setPlaces] = useState([]);

  useEffect(() => {
    const fetchPlaces = async () => {
      try {
        const data = await placesAPI.list();
        setPlaces(data.map((p) => ({ ...p, id: p.key })));
      } catch (err) {
        console.error("Failed to fetch places", err);
      }
    };
    fetchPlaces();
  }, [activeMemSpaceId]);

  // Correct place mapping
  const filteredPlaces = places.filter((p) => {
    if (activeMemSpaceId === "family") {
      if (p.id !== "warangal" && p.id !== "hyderabad") return false;
    }
    if (activeMemSpaceId === "friends") {
      if (p.id !== "goa" && p.id !== "vizag") return false;
    }
    if (activeMemSpaceId === "work") {
      if (p.id !== "hyderabad" && p.id !== "bangalore") return false;
    }
    return true;
  });

  const handlePinClick = (place) => {
    setSelectedPlace(selectedPlace?.id === place.id ? null : place);
  };

  return (
    <AppLayout title="Places & Destinations" subtitle="GEOGRAPHICAL MEMORY EXPLORATION">
      {/* INTERACTIVE VIRTUAL MAP WIDGET */}
      <div 
        className="interactive-map-widget" 
        style={{
          position: "relative",
          height: "360px",
          background: "radial-gradient(circle at center, var(--bg-tertiary) 0%, var(--bg-primary) 100%)",
          border: "1px solid var(--border-color)",
          borderRadius: "12px",
          overflow: "hidden",
          marginBottom: "30px",
          boxShadow: "inset 0 0 20px rgba(0,0,0,0.8)"
        }}
      >
        {/* Decorative Grid Lines */}
        <div style={{
          position: "absolute",
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundSize: "40px 40px",
          backgroundImage: "linear-gradient(to right, var(--border-color-subtle) 1px, transparent 1px), linear-gradient(to bottom, var(--border-color-subtle) 1px, transparent 1px)",
          opacity: 0.5
        }}></div>

        {/* Custom styled vector canvas for map representation */}
        <svg 
          viewBox="0 0 800 360" 
          style={{
            position: "absolute",
            top: 0, left: 0, width: "100%", height: "100%"
          }}
        >
          {/* Simulated land contour lines */}
          <path 
            d="M 150 50 Q 250 80 320 60 T 450 120 T 520 220 T 400 320 Q 300 350 200 300 T 100 200 Z" 
            fill="none" 
            stroke="var(--accent-glow)" 
            strokeWidth="2" 
            strokeDasharray="5,5"
            opacity="0.3"
          />
          <path 
            d="M 170 70 Q 240 90 300 80 T 420 130 T 490 200 T 380 290 Q 290 310 210 270 T 120 180 Z" 
            fill="none" 
            stroke="var(--accent-glow)" 
            strokeWidth="1" 
            opacity="0.2"
          />
          
          {/* Compass Rose */}
          <g transform="translate(70, 70)" opacity="0.4">
            <circle cx="0" cy="0" r="30" fill="none" stroke="var(--text-secondary)" strokeWidth="1" />
            <line x1="0" y1="-38" x2="0" y2="38" stroke="var(--text-secondary)" strokeWidth="1" />
            <line x1="-38" y1="0" x2="38" y2="0" stroke="var(--text-secondary)" strokeWidth="1" />
            <polygon points="0,-35 -5,0 0,5" fill="var(--accent-primary)" />
            <polygon points="0,35 5,0 0,-5" fill="var(--text-muted)" />
            <text x="-4" y="-42" fill="var(--text-secondary)" fontSize="10" fontWeight="bold">N</text>
          </g>
        </svg>

        {/* Map Header */}
        <div style={{
          position: "absolute",
          top: "20px",
          left: "20px",
          zIndex: 5,
          pointerEvents: "none"
        }}>
          <span className="sparkle-badge" style={{ display: "inline-block", background: "var(--accent-glow)", border: "1px solid var(--accent-border)", borderRadius: "20px", padding: "4px 12px", fontSize: "12px", color: "var(--text-primary)", fontWeight: "bold" }}>
            🗺 Interactive Memory Map
          </span>
          <h3 style={{ marginTop: "10px", color: "var(--text-primary)" }}>Select pins to filter memory regions</h3>
        </div>

        {/* Interactive Map Pins */}
        {filteredPlaces.map((place) => {
          // Map coordinates to percentage positions
          let top = "50%";
          let left = "50%";

          if (place.id === "goa") { top = "60%"; left = "30%"; }
          else if (place.id === "hyderabad") { top = "42%"; left = "52%"; }
          else if (place.id === "warangal") { top = "30%"; left = "64%"; }
          else if (place.id === "vizag") { top = "48%"; left = "80%"; }
          else if (place.id === "bangalore") { top = "78%"; left = "48%"; }

          const isSelected = selectedPlace?.id === place.id;

          return (
            <div
              key={place.id}
              onClick={() => handlePinClick(place)}
              style={{
                position: "absolute",
                top,
                left,
                transform: "translate(-50%, -50%)",
                cursor: "pointer",
                zIndex: isSelected ? 10 : 8
              }}
            >
              <div 
                style={{
                  position: "relative",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center"
                }}
              >
                {/* Pin Tooltip */}
                <div 
                  style={{
                    background: "var(--bg-secondary)",
                    color: "var(--text-primary)",
                    padding: "4px 8px",
                    borderRadius: "4px",
                    fontSize: "11px",
                    border: isSelected ? "1px solid var(--accent-primary)" : "1px solid var(--border-color)",
                    whiteSpace: "nowrap",
                    marginBottom: "6px",
                    boxShadow: "0 4px 10px rgba(0,0,0,0.5)",
                    transition: "all 0.2s ease"
                  }}
                >
                  {place.name}
                </div>

                {/* Animated Pulsing Pin Dot */}
                <div 
                  style={{
                    width: "16px",
                    height: "16px",
                    borderRadius: "50%",
                    background: isSelected ? "var(--accent-primary)" : "var(--text-secondary)",
                    border: "2px solid #ffffff",
                    boxShadow: "0 0 10px var(--accent-glow)",
                    position: "relative"
                  }}
                >
                  <div 
                    style={{
                      position: "absolute",
                      top: "-4px", left: "-4px", right: "-4px", bottom: "-4px",
                      borderRadius: "50%",
                      border: "2px solid var(--accent-primary)",
                      animation: isSelected ? "pulse-ring 1.5s cubic-bezier(0.215, 0.610, 0.355, 1) infinite" : "none",
                      opacity: isSelected ? 1 : 0
                    }}
                  ></div>
                </div>
              </div>
            </div>
          );
        })}

        {/* Selected Place Overlay Detail Card */}
        {selectedPlace && (
          <div 
            style={{
              position: "absolute",
              bottom: "15px",
              right: "15px",
              width: "300px",
              background: "var(--bg-secondary)",
              border: "1px solid var(--accent-primary)",
              borderRadius: "8px",
              padding: "12px",
              zIndex: 15,
              display: "flex",
              gap: "10px",
              boxShadow: "0 10px 25px rgba(0,0,0,0.6)",
              animation: "fadeIn 0.2s ease"
            }}
          >
            <img 
              src={selectedPlace.coverImage} 
              alt={selectedPlace.name} 
              style={{
                width: "80px",
                height: "80px",
                objectFit: "cover",
                borderRadius: "4px"
              }}
            />
            <div style={{ flex: 1 }}>
              <h4 style={{ color: "var(--text-primary)", margin: 0 }}>{selectedPlace.name}</h4>
              <p style={{ fontSize: "11px", color: "var(--text-secondary)", margin: "4px 0" }}>
                {selectedPlace.region} • {selectedPlace.memoriesCount} Memory Collections
              </p>
              <p style={{ fontSize: "10px", color: "var(--text-muted)", margin: 0, height: "30px", overflow: "hidden", textOverflow: "ellipsis" }}>
                Spots: {selectedPlace.spots?.join(", ")}
              </p>
              <button 
                onClick={() => setSelectedPlace(null)}
                style={{
                  marginTop: "6px",
                  fontSize: "10px",
                  background: "transparent",
                  color: "var(--accent-primary)",
                  border: "none",
                  cursor: "pointer",
                  padding: 0,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px"
                }}
              >
                Clear Filter <X size={12} strokeWidth={2} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* PLACES GRID */}
      {filteredPlaces.length === 0 ? (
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
              <button className="secondary-button compact" onClick={() => window.location.href = "/memories"}>
                Browse Memories
              </button>
              <button className="primary-button compact" onClick={() => window.location.href = "/sources"}>
                Import Photos
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="places-page-grid">
          {(selectedPlace ? [selectedPlace] : filteredPlaces).map((place) => (
            <PlaceCard key={place.id} place={place} />
          ))}
        </div>
      )}

      {/* Embedded animation support */}
      <style>{`
        @keyframes pulse-ring {
          0% { transform: scale(0.7); opacity: 1; }
          100% { transform: scale(1.6); opacity: 0; }
        }
      `}</style>
    </AppLayout>
  );
}

export default PlacesPage;

