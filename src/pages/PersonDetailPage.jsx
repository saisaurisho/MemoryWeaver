import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import { peopleAPI, memoriesAPI } from "../services/api";

function PersonDetailPage() {
  const { id } = useParams();
  const [person, setPerson] = useState(null);
  const [sharedMemories, setSharedMemories] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPersonData = async () => {
      try {
        setLoading(true);
        const personData = await peopleAPI.get(id);
        const normalizedPerson = { ...personData, id: personData.key };
        setPerson(normalizedPerson);

        // Fetch memories
        const allMemories = await memoriesAPI.list();
        const normalizedMemories = allMemories.map((m) => ({ ...m, id: m._id }));
        
        const filtered = normalizedMemories.filter((m) =>
          normalizedPerson.sharedMemories?.includes(m.id) || normalizedPerson.sharedMemories?.includes(m._id)
        );
        setSharedMemories(filtered);
      } catch (err) {
        console.error("Failed to fetch person details", err);
      } finally {
        setLoading(false);
      }
    };
    fetchPersonData();
  }, [id]);

  if (loading) {
    return (
      <AppLayout title="Loading..." subtitle="PERSON MEMORY LOG">
        <div style={{ textAlign: "center", padding: "50px", color: "var(--text-secondary)" }}>
          Loading profile details...
        </div>
      </AppLayout>
    );
  }

  if (!person) {
    return (
      <AppLayout title="Not Found" subtitle="PERSON MEMORY LOG">
        <div style={{ textAlign: "center", padding: "50px" }}>
          <p style={{ color: "var(--text-secondary)", marginBottom: "20px" }}>Person profile could not be found.</p>
          <Link to="/people" className="primary-button" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <ArrowLeft size={16} /> Back to People
          </Link>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title={person.name} subtitle="PERSON MEMORY LOG">
      {/* PERSON PROFILE BANNER */}
      <div className="person-profile-header">
        <Link to="/people" className="back-link" style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "var(--text-secondary)", textDecoration: "none", marginBottom: "20px" }}>
          <ArrowLeft size={14} strokeWidth={2.5} />
          Back to People
        </Link>

        <div className="profile-hero-flex" style={{ display: "flex", gap: "30px", alignItems: "center" }}>
          <img src={person.avatar} alt={person.name} className="person-hero-avatar" style={{ width: "120px", height: "120px", borderRadius: "50%", objectFit: "cover" }} />

          <div className="profile-hero-info" style={{ textAlign: "left" }}>
            <span className="relation-pill" style={{ background: "var(--accent-transparent)", color: "var(--accent-primary)", padding: "4px 10px", borderRadius: "20px", fontSize: "0.8rem", fontWeight: "700" }}>{person.relation}</span>
            <h1 style={{ fontFamily: "DM Serif Display, serif", fontSize: "2.2rem", margin: "10px 0 5px" }}>{person.name}</h1>
            <p className="bio-text" style={{ color: "var(--text-secondary)", fontSize: "0.95rem", margin: "0 0 20px" }}>{person.bio}</p>

            <div className="profile-stats-bar" style={{ display: "flex", gap: "30px" }}>
              <div>
                <strong>{sharedMemories.length}</strong>
                <span style={{ display: "block", fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "4px" }}>Shared Events</span>
              </div>
              {person.photosCount && (
                <div>
                  <strong>{person.photosCount}</strong>
                  <span style={{ display: "block", fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "4px" }}>Photos Tagged</span>
                </div>
              )}
              {person.recentMemory && (
                <div>
                  <strong>{person.recentMemory}</strong>
                  <span style={{ display: "block", fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "4px" }}>Latest Shared Moment</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* SHARED MEMORIES SECTION */}
      <div className="person-shared-section" style={{ marginTop: "40px" }}>
        <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.5rem", color: "var(--text-primary)", textAlign: "left", marginBottom: "20px" }}>Shared Memories with {person.name}</h3>

        <div className="memories-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "25px" }}>
          {sharedMemories.map((mem) => (
            <MemoryCard key={mem.id} memory={mem} />
          ))}
        </div>
      </div>
    </AppLayout>
  );
}

export default PersonDetailPage;
