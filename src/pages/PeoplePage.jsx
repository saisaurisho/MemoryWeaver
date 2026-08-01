import { useState, useEffect } from "react";
import { Search, ShieldCheck } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import PersonCard from "../components/memory/PersonCard";
import { useMemSpace } from "../context/MemSpaceContext";
import { peopleAPI } from "../services/api";

function PeoplePage() {
  const [searchQuery, setSearchQuery] = useState("");
  const { activeMemSpaceId } = useMemSpace();
  const [people, setPeople] = useState([]);

  useEffect(() => {
    const fetchPeople = async () => {
      try {
        const data = await peopleAPI.list();
        setPeople(data.map((p) => ({ ...p, id: p.key })));
      } catch (err) {
        console.error("Failed to fetch people", err);
      }
    };
    fetchPeople();
  }, [activeMemSpaceId]);

  const filteredPeople = people.filter((p) => {
    // Basic filter logic mapping roles/relationships to spaces
    if (activeMemSpaceId === "family") {
      const isFamily = p.relation && (p.relation.toLowerCase().includes("family") || p.relation.toLowerCase().includes("mother") || p.relation.toLowerCase().includes("father") || p.relation.toLowerCase().includes("sister") || p.relation.toLowerCase().includes("brother"));
      if (!isFamily) return false;
    }
    if (activeMemSpaceId === "friends") {
      const isFriend = p.relation && (p.relation.toLowerCase().includes("friend") || p.relation.toLowerCase().includes("classmate") || p.relation.toLowerCase().includes("roommate"));
      if (!isFriend) return false;
    }
    if (activeMemSpaceId === "work") {
      const isWork = p.relation && (p.relation.toLowerCase().includes("colleague") || p.relation.toLowerCase().includes("manager") || p.relation.toLowerCase().includes("partner") || p.relation.toLowerCase().includes("co-developer") || p.relation.toLowerCase().includes("design"));
      if (!isWork) return false;
    }
    
    return (
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.relation.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  return (
    <AppLayout title="People & Contributors" subtitle="SHARED MEMORY ENTITIES">
      {/* SEARCH BAR */}
      <div className="dashboard-search-container" style={{ display: "flex", width: "100%", maxWidth: "600px", margin: "0 auto 20px auto", background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "14px", padding: "10px 18px", alignItems: "center", gap: "12px", boxShadow: "0 4px 20px rgba(0,0,0,0.02)" }}>
        <span style={{ color: "var(--accent-primary)", display: "flex", alignItems: "center" }}><Search size={20} strokeWidth={2} /></span>
        <input
          type="text"
          placeholder="Search people by name or relationship tag..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{ flex: 1, background: "transparent", border: "none", outline: "none", color: "var(--text-primary)", fontSize: "0.95rem" }}
        />
      </div>

      <div className="privacy-banner">
        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><ShieldCheck size={16} strokeWidth={2} />Privacy First:</span> Person associations are voluntary and permission-controlled. No automatic identity claims are made without confirmation.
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
