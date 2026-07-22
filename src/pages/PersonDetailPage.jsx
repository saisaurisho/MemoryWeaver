import { useParams, Link, useNavigate } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import { MOCK_PEOPLE } from "../data/peopleData";
import { MOCK_MEMORIES } from "../data/memoriesData";

function PersonDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const person = MOCK_PEOPLE.find((p) => p.id === id) || MOCK_PEOPLE[0];
  const sharedMemories = MOCK_MEMORIES.filter((m) =>
    person.sharedMemories?.includes(m.id)
  );

  return (
    <AppLayout title={person.name} subtitle="PERSON MEMORY LOG">
      {/* PERSON PROFILE BANNER */}
      <div className="person-profile-header">
        <Link to="/people" className="back-link">
          ← Back to People
        </Link>

        <div className="profile-hero-flex">
          <img src={person.avatar} alt={person.name} className="person-hero-avatar" />

          <div className="profile-hero-info">
            <span className="relation-pill">{person.relation}</span>
            <h1>{person.name}</h1>
            <p className="bio-text">{person.bio}</p>

            <div className="profile-stats-bar">
              <div>
                <strong>{sharedMemories.length}</strong>
                <span>Shared Events</span>
              </div>
              <div>
                <strong>{person.photosCount}</strong>
                <span>Photos Tagged</span>
              </div>
              <div>
                <strong>{person.recentMemory}</strong>
                <span>Latest Shared Moment</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SHARED MEMORIES SECTION */}
      <div className="person-shared-section">
        <h3>Shared Memories with {person.name}</h3>

        <div className="memories-grid">
          {sharedMemories.map((mem) => (
            <MemoryCard key={mem.id} memory={mem} />
          ))}
        </div>
      </div>
    </AppLayout>
  );
}

export default PersonDetailPage;
