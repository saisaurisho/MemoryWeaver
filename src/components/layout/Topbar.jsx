
import { useLocation } from "react-router-dom";

function Topbar({ title, subtitle, onOpenSearch, onOpenAddModal }) {
  const location = useLocation();

  const getSearchPlaceholder = () => {
    const path = location.pathname;
    if (path.startsWith("/people")) return "Search people... (⌘K)";
    if (path.startsWith("/places")) return "Search places... (⌘K)";
    if (path.startsWith("/sources")) return "Search sources... (⌘K)";
    if (path.startsWith("/timeline")) return "Search timeline... (⌘K)";
    if (path.startsWith("/settings")) return "Search settings... (⌘K)";
    if (path.startsWith("/profile")) return "Search profile... (⌘K)";
    return "Search memories... (⌘K)";
  };

  return (
    <header className="dashboard-topbar">
      <div>
        <p className="dashboard-date">{subtitle || "MULTIMODAL MEMORY SPACE"}</p>
        <h1>{title || "Welcome back"}</h1>
      </div>

      <div className="dashboard-top-actions">
        <button
          className="dashboard-search-button"
          aria-label="Search"
          onClick={onOpenSearch}
        >
          <span className="search-icon">⌕</span>
          <span className="search-text">{getSearchPlaceholder()}</span>
        </button>

        <button className="add-memory-button" onClick={onOpenAddModal}>
          <span>+</span>
          <span className="add-text">Add Memory</span>
        </button>
      </div>
    </header>
  );
}

export default Topbar;
