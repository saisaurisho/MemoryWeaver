import { useState } from "react";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import { MOCK_MEMORIES } from "../data/memoriesData";
import { useMemSpace } from "../context/MemSpaceContext";

function MemoriesPage() {
  const { filterMemory } = useMemSpace();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedYear, setSelectedYear] = useState("All");
  const [selectedLocation, setSelectedLocation] = useState("All");
  const [layout, setLayout] = useState("grid"); // grid | list
  const [sortOrder, setSortOrder] = useState("newest"); // newest | oldest
  const [viewFilter, setViewFilter] = useState("all"); // all | favorites | archived
  const [searchAllSpaces, setSearchAllSpaces] = useState(false);

  // Multi-select state
  const [isMultiSelectActive, setIsMultiSelectActive] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

  // Merge local mock memories with custom imported memories from localStorage
  const getInitialMemories = () => {
    const stored = localStorage.getItem("custom_memories");
    const customList = stored ? JSON.parse(stored) : [];
    
    // Set default tags/props if missing
    return [...customList, ...MOCK_MEMORIES].map(m => ({
      ...m,
      favorite: m.favorite || false,
      archived: m.archived || false
    }));
  };

  const [memoriesList, setMemoriesList] = useState(getInitialMemories);

  const handleAddMemory = (newMem) => {
    setMemoriesList([newMem, ...memoriesList]);
  };

  const handleFavoriteToggle = (id) => {
    setMemoriesList((prev) => {
      const updated = prev.map((m) => m.id === id ? { ...m, favorite: !m.favorite } : m);
      // Sync custom memories in localStorage if it was custom
      const custom = updated.filter(m => m.id.startsWith("custom-") || m.id.startsWith("imported-"));
      localStorage.setItem("custom_memories", JSON.stringify(custom));
      return updated;
    });
  };

  const handleArchiveToggle = (id) => {
    setMemoriesList((prev) => {
      const updated = prev.map((m) => m.id === id ? { ...m, archived: !m.archived } : m);
      const custom = updated.filter(m => m.id.startsWith("custom-") || m.id.startsWith("imported-"));
      localStorage.setItem("custom_memories", JSON.stringify(custom));
      return updated;
    });
  };

  const handleSelectToggle = (id) => {
    setSelectedIds((prev) => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleBulkDelete = () => {
    setMemoriesList((prev) => {
      const updated = prev.filter((m) => !selectedIds.includes(m.id));
      const custom = updated.filter(m => m.id.startsWith("custom-") || m.id.startsWith("imported-"));
      localStorage.setItem("custom_memories", JSON.stringify(custom));
      return updated;
    });
    setSelectedIds([]);
    setIsMultiSelectActive(false);
  };

  const handleBulkArchive = () => {
    setMemoriesList((prev) => {
      const updated = prev.map((m) => selectedIds.includes(m.id) ? { ...m, archived: true } : m);
      const custom = updated.filter(m => m.id.startsWith("custom-") || m.id.startsWith("imported-"));
      localStorage.setItem("custom_memories", JSON.stringify(custom));
      return updated;
    });
    setSelectedIds([]);
    setIsMultiSelectActive(false);
  };

  const handleShare = () => {
    alert("Share links generated for chosen memory assets!");
  };

  const handleMoveMemories = (targetSpaceId) => {
    if (!targetSpaceId) return;
    setMemoriesList((prev) => {
      const updated = prev.map((m) => selectedIds.includes(m.id) ? { ...m, memSpaceId: targetSpaceId } : m);
      const custom = updated.filter(m => m.id.startsWith("custom-") || m.id.startsWith("imported-"));
      localStorage.setItem("custom_memories", JSON.stringify(custom));
      return updated;
    });
    setSelectedIds([]);
    setIsMultiSelectActive(false);
  };

  // Filtering pipeline
  const filteredMemories = memoriesList
    .filter((m) => {
      const matchesSpace = searchAllSpaces ? true : filterMemory(m);

      const matchesSearch =
        m.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        m.location.toLowerCase().includes(searchTerm.toLowerCase()) ||
        m.description.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesYear =
        selectedYear === "All" || m.dateFormatted.includes(selectedYear);

      const matchesLocation =
        selectedLocation === "All" || m.location.includes(selectedLocation);

      const matchesFilter =
        viewFilter === "all" ? !m.archived :
        viewFilter === "favorites" ? m.favorite && !m.archived :
        viewFilter === "archived" ? m.archived : true;

      return matchesSpace && matchesSearch && matchesYear && matchesLocation && matchesFilter;
    })
    .sort((a, b) => {
      // Basic sorting by date string / formatted year
      const dateA = a.startDate || a.dateFormatted;
      const dateB = b.startDate || b.dateFormatted;
      if (sortOrder === "newest") {
        return dateB.localeCompare(dateA);
      } else {
        return dateA.localeCompare(dateB);
      }
    });

  return (
    <AppLayout
      title="Memory Collections"
      subtitle="VISUAL MEMORY EXPLORER"
      onAddMemory={handleAddMemory}
    >
      {/* FILTER & SEARCH BAR */}
      <div className="memories-controls-bar" style={{ display: "flex", flexDirection: "column", gap: "1rem", marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", gap: "1rem", width: "100%" }}>
          <div className="search-input-group" style={{ flexGrow: 1 }}>
            <span className="search-icon">⌕</span>
            <input
              type="text"
              placeholder="Search memories by title, location, or tag..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button className="clear-btn" onClick={() => setSearchTerm("")}>✕</button>
            )}
          </div>

          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button 
              className={`secondary-button compact ${layout === "grid" ? "active" : ""}`}
              onClick={() => setLayout("grid")}
              style={{ background: layout === "grid" ? "var(--accent-transparent)" : "none", border: "1px solid var(--border-color)" }}
            >
              Grid
            </button>
            <button 
              className={`secondary-button compact ${layout === "list" ? "active" : ""}`}
              onClick={() => setLayout("list")}
              style={{ background: layout === "list" ? "var(--accent-transparent)" : "none", border: "1px solid var(--border-color)" }}
            >
              List
            </button>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem" }}>
          <div className="filter-dropdowns" style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "var(--text-secondary)", marginRight: "10px", cursor: "pointer" }}>
              <input 
                type="checkbox" 
                checked={searchAllSpaces} 
                onChange={(e) => setSearchAllSpaces(e.target.checked)} 
              />
              Search All Spaces
            </label>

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

            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="filter-select"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>

            <select
              value={viewFilter}
              onChange={(e) => setViewFilter(e.target.value)}
              className="filter-select"
            >
              <option value="all">Active Memories</option>
              <option value="favorites">♥ Favorites</option>
              <option value="archived">📥 Archived</option>
            </select>
          </div>

          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
            {isMultiSelectActive ? (
              <>
                <select 
                  onChange={(e) => {
                    handleMoveMemories(e.target.value);
                    e.target.value = "";
                  }}
                  style={{
                    padding: "6px",
                    background: "var(--bg-tertiary)",
                    color: "var(--text-primary)",
                    border: "1px solid var(--border-color)",
                    borderRadius: "4px",
                    fontSize: "12px",
                    cursor: "pointer"
                  }}
                >
                  <option value="">Move selected to...</option>
                  <option value="personal">Personal Space</option>
                  <option value="family">Family Space</option>
                  <option value="friends">Friend Crew</option>
                  <option value="work">Office Portal</option>
                </select>
                <button className="secondary-button compact" onClick={() => { setIsMultiSelectActive(false); setSelectedIds([]); }}>
                  Cancel
                </button>
                <button className="primary-button compact" onClick={handleBulkArchive} disabled={selectedIds.length === 0}>
                  Archive Selected ({selectedIds.length})
                </button>
                <button className="primary-button compact" onClick={handleBulkDelete} disabled={selectedIds.length === 0} style={{ background: "#ef4444" }}>
                  Delete Selected ({selectedIds.length})
                </button>
              </>
            ) : (
              <>
                <button className="secondary-button compact" onClick={() => setIsMultiSelectActive(true)}>
                  Select Multiple
                </button>
                <button className="primary-button compact" onClick={handleShare}>
                  Share Catalog
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* RESULTS COUNT */}
      <div className="results-meta-header" style={{ marginBottom: "1rem" }}>
        <span>
          Showing <strong>{filteredMemories.length}</strong> reconstructed memories
        </span>
      </div>

      {/* MEMORIES GRID / LIST */}
      {filteredMemories.length > 0 ? (
        <div 
          className="memories-container"
          style={{
            display: "grid",
            gridTemplateColumns: layout === "grid" ? "repeat(auto-fill, minmax(280px, 1fr))" : "1fr",
            gap: "1.5rem"
          }}
        >
          {filteredMemories.map((mem) => (
            <MemoryCard 
              key={mem.id} 
              memory={mem} 
              layout={layout}
              isMultiSelectActive={isMultiSelectActive}
              isSelected={selectedIds.includes(mem.id)}
              onSelectToggle={handleSelectToggle}
              onFavoriteToggle={handleFavoriteToggle}
              onArchiveToggle={handleArchiveToggle}
            />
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
              setViewFilter("all");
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
