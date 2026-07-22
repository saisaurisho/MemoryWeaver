import { useState } from "react";
import { Link } from "react-router-dom";

function Topbar({ title, subtitle, onOpenSearch, onOpenAddModal }) {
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
          <span className="search-text">Search memories... (⌘K)</span>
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
