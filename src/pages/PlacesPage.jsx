import { useState } from "react";
import AppLayout from "../components/layout/AppLayout";
import PlaceCard from "../components/memory/PlaceCard";
import { MOCK_PLACES } from "../data/placesData";

function PlacesPage() {
  const [activeRegion, setActiveRegion] = useState("All");

  const filteredPlaces = MOCK_PLACES.filter((p) => {
    if (activeRegion === "All") return true;
    return p.region.includes(activeRegion);
  });

  return (
    <AppLayout title="Places & Destinations" subtitle="GEOGRAPHICAL MEMORY EXPLORATION">
      {/* INTERACTIVE MAP PREVIEW MOCK */}
      <div className="interactive-map-mock">
        <div className="map-gradient-overlay"></div>
        <div className="map-pins-container">
          <div className="map-pin pin-goa">
            <span className="pin-tooltip">Goa (285 media)</span>
            <div className="pin-dot"></div>
          </div>
          <div className="map-pin pin-hyd">
            <span className="pin-tooltip">Hyderabad (341 media)</span>
            <div className="pin-dot"></div>
          </div>
          <div className="map-pin pin-warangal">
            <span className="pin-tooltip">Warangal (112 media)</span>
            <div className="pin-dot"></div>
          </div>
          <div className="map-pin pin-vizag">
            <span className="pin-tooltip">Vizag (310 media)</span>
            <div className="pin-dot"></div>
          </div>
        </div>

        <div className="map-content">
          <span>🗺 Spatial Memory Map</span>
          <h2>Explore memories pinned geographically</h2>
        </div>
      </div>

      {/* PLACES GRID */}
      <div className="places-page-grid">
        {filteredPlaces.map((place) => (
          <PlaceCard key={place.id} place={place} />
        ))}
      </div>
    </AppLayout>
  );
}

export default PlacesPage;
