import { useState } from "react";
import AppLayout from "../components/layout/AppLayout";
import PersonCard from "../components/memory/PersonCard";
import { MOCK_PEOPLE } from "../data/peopleData";

function PeoplePage() {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredPeople = MOCK_PEOPLE.filter(
    (p) =>
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.relation.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <AppLayout title="People & Contributors" subtitle="SHARED MEMORY ENTITIES">
      {/* SEARCH BAR */}
      <div className="memories-controls-bar">
        <div className="search-input-group">
          <span className="search-icon">👥</span>
          <input
            type="text"
            placeholder="Search people by name or relationship tag..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="privacy-banner">
        <span>🔒 Privacy First:</span> Person associations are voluntary and permission-controlled. No automatic identity claims are made without confirmation.
      </div>

      {/* PEOPLE GRID */}
      <div className="people-page-grid">
        {filteredPeople.map((person) => (
          <PersonCard key={person.id} person={person} />
        ))}
      </div>
    </AppLayout>
  );
}

export default PeoplePage;
