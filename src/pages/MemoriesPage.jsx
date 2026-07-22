import { useState } from "react";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import { MOCK_MEMORIES } from "../data/memoriesData";

function MemoriesPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedYear, setSelectedYear] = useState("All");
  const [selectedLocation, setSelectedLocation] = useState("All");
  const [memoriesList, setMemoriesList] = useState(MOCK_MEMORIES);

  const handleAddMemory = (newMem) => {
    setMemoriesList([newMem, ...memoriesList]);
  };

  const filteredMemories = memoriesList.filter((m) => {
    const matchesSearch =
      m.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.location.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.description.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesYear =
      selectedYear === "All" || m.dateFormatted.includes(selectedYear);

    const matchesLocation =
      selectedLocation === "All" || m.location.includes(selectedLocation);

    return matchesSearch && matchesYear && matchesLocation;
  });

  return (
    <AppLayout
      title="Memory Collections"
      subtitle="VISUAL MEMORY EXPLORER"
      onAddMemory={handleAddMemory}
    >
      {/* FILTER & SEARCH BAR */}
      <div className="memories-controls-bar">
        <div className="search-input-group">
          <span className="search-icon">⌕</span>
          <input
            type="text"
            placeholder="Search memories by title, location, or tag..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button className="clear-btn" onClick={() => setSearchTerm("")}>
              ✕
            </button>
          )}
        </div>

        <div className="filter-dropdowns">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="filter-select"
          >
            <option value="All">All Years</option>
            <option value="2026">2026</option>
            <option value="2025">2025</option>
          </select>

          <select
            value={selectedLocation}
            onChange={(e) => setSelectedLocation(e.target.value)}
            className="filter-select"
          >
            <option value="All">All Locations</option>
            <option value="Goa">Goa</option>
            <option value="Hyderabad">Hyderabad</option>
            <option value="Warangal">Warangal</option>
            <option value="Vizag">Vizag</option>
          </select>
        </div>
      </div>

      {/* RESULTS COUNT */}
      <div className="results-meta-header">
        <span>
          Showing <strong>{filteredMemories.length}</strong> reconstructed memories
        </span>
      </div>

      {/* MEMORIES GRID */}
      {filteredMemories.length > 0 ? (
        <div className="memories-grid">
          {filteredMemories.map((mem) => (
            <MemoryCard key={mem.id} memory={mem} />
          ))}
        </div>
      ) : (
        <div className="empty-memory-state">
          <div className="empty-memory-icon">◈</div>
          <h4>No memories found matching your criteria</h4>
          <p>Try clearing filters or search for another term.</p>
          <button
            className="empty-state-button"
            onClick={() => {
              setSearchTerm("");
              setSelectedYear("All");
              setSelectedLocation("All");
            }}
          >
            Reset Filters
          </button>
        </div>
      )}
    </AppLayout>
  );
}

export default MemoriesPage;
