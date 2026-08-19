import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Users, Image as ImageIcon, MapPin, Share2, UserPlus, Check } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import Lightbox from "../components/common/Lightbox";
import { peopleAPI, memoriesAPI } from "../services/api";
import { useMemSpace } from "../context/MemSpaceContext";

function PeopleProfilePage() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const { filterMemory, activeMemSpaceId } = useMemSpace();
  
  const [person, setPerson] = useState(null);
  const [sharedMemories, setSharedMemories] = useState([]);
  const [activeTab, setActiveTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [selectedMedia, setSelectedMedia] = useState(null);
  const [isFollowing, setIsFollowing] = useState(false);

  useEffect(() => {
    const fetchPersonData = async () => {
      try {
        setLoading(true);
        const personData = await peopleAPI.get(personId);
        const normalizedPerson = { 
          ...personData, 
          id: personData.key || personData._id,
          name: personData.name || personData.displayName,
          username: personData.username ? `@${personData.username}` : '',
          avatar: personData.profilePicture || personData.avatar,
          bio: personData.bio || '',
          sharedMemoriesCount: personData.sharedMemories?.length || 0,
          photosCount: personData.photosCount || 0,
          albumsCount: personData.albumsCount || 0,
          placesCount: personData.placesCount || 0,
        };
        setPerson(normalizedPerson);

        // Fetch memories
        const allMemories = await memoriesAPI.list();
        const normalizedMemories = allMemories.map((m) => ({ ...m, id: m._id }));
        
        const filtered = normalizedMemories.filter((m) =>
          filterMemory(m) && (normalizedPerson.sharedMemories?.includes(m.id) || normalizedPerson.sharedMemories?.includes(m._id))
        );
        setSharedMemories(filtered);
      } catch (err) {
        console.error("Failed to fetch person details", err);
      } finally {
        setLoading(false);
      }
    };
    fetchPersonData();
  }, [personId, activeMemSpaceId, filterMemory]);

  const handleFollowToggle = () => {
    setIsFollowing(!isFollowing);
    // TODO: Implement actual follow/unfollow API call
  };

  const handleShare = () => {
    // TODO: Implement share functionality
    if (navigator.share) {
      navigator.share({
        title: person?.name,
        text: `Check out ${person?.name}'s memories on MemoryWeaver`,
        url: window.location.href
      });
    } else {
      // Fallback: copy to clipboard
      navigator.clipboard.writeText(window.location.href);
    }
  };

  if (loading) {
    return (
      <AppLayout title="Loading..." subtitle="PERSON PROFILE">
        <div style={{ textAlign: "center", padding: "50px", color: "var(--text-secondary)" }}>
          Loading profile details...
        </div>
      </AppLayout>
    );
  }

  if (!person) {
    return (
      <AppLayout title="Not Found" subtitle="PERSON PROFILE">
        <div style={{ textAlign: "center", padding: "50px" }}>
          <p style={{ color: "var(--text-secondary)", marginBottom: "20px" }}>Person profile could not be found.</p>
          <Link to="/people" className="primary-button" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <ArrowLeft size={16} /> Back to People
          </Link>
        </div>
      </AppLayout>
    );
  }

  // Handle missing avatar
  const avatarSrc = person.avatar || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 24 24' fill='none' stroke='%23a855f7' stroke-width='1.5'%3E%3Ccircle cx='12' cy='12' r='10'/%3E%3Cpath d='M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'/%3E%3Cpath d='M12 16v4'/%3E%3C/svg%3E";

  // Generate mock albums data (since backend doesn't provide this yet)
  const mockAlbums = sharedMemories.slice(0, 6).map((memory, index) => ({
    id: `album-${index}`,
    name: memory.title,
    memoriesCount: Math.floor(Math.random() * 20) + 5,
    date: memory.dateFormatted,
    location: memory.location,
    cover: memory.coverImage
  }));

  // Get frequently associated people (mock data)
  const associatedPeople = [];
  // TODO: Extract from actual memory data when available

  // Get places from memories
  const places = [...new Set(sharedMemories.map(m => m.location).filter(Boolean))].slice(0, 5);

  return (
    <AppLayout title={person.name} subtitle="PERSON PROFILE">
      {/* PROFILE HEADER */}
      <div className="person-profile-header">
        <Link to="/people" className="back-link">
          <ArrowLeft size={16} strokeWidth={2.5} />
          Back to People
        </Link>

        <div className="profile-hero-flex">
          <img src={avatarSrc} alt={person.name} className="person-hero-avatar" />

          <div className="profile-hero-info">
            {person.username && (
              <span className="relation-pill">{person.username}</span>
            )}
            <h1>{person.name}</h1>
            {person.bio && <p className="bio-text">{person.bio}</p>}

            <div className="profile-stats-bar">
              <div>
                <strong>{sharedMemories.length}</strong>
                <span>Memories</span>
              </div>
              <div>
                <strong>{person.albumsCount || mockAlbums.length}</strong>
                <span>Albums</span>
              </div>
              <div>
                <strong>{places.length}</strong>
                <span>Places</span>
              </div>
            </div>

            <div className="profile-actions">
              <button 
                className={`primary-button ${isFollowing ? 'following' : ''}`}
                onClick={handleFollowToggle}
              >
                {isFollowing ? (
                  <><Check size={16} strokeWidth={2} /> Following</>
                ) : (
                  <><UserPlus size={16} strokeWidth={2} /> Friends</>
                )}
              </button>
              <button className="secondary-button" onClick={handleShare}>
                <Share2 size={16} strokeWidth={2} /> Share Profile
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* PROFILE TABS */}
      <div className="profile-tabs">
        <button 
          className={`profile-tab ${activeTab === "overview" ? "active" : ""}`}
          onClick={() => setActiveTab("overview")}
        >
          Overview
        </button>
        <button 
          className={`profile-tab ${activeTab === "albums" ? "active" : ""}`}
          onClick={() => setActiveTab("albums")}
        >
          Albums
        </button>
        <button 
          className={`profile-tab ${activeTab === "memories" ? "active" : ""}`}
          onClick={() => setActiveTab("memories")}
        >
          Memories
        </button>
        <button 
          className={`profile-tab ${activeTab === "places" ? "active" : ""}`}
          onClick={() => setActiveTab("places")}
        >
          Places
        </button>
      </div>

      {/* TAB CONTENT */}
      {activeTab === "overview" && (
        <div className="overview-section">
          {/* Recent Shared Memories */}
          {sharedMemories.length > 0 && (
            <div className="overview-card">
              <h4>Recent Shared Memories</h4>
              <div className="memories-grid">
                {sharedMemories.slice(0, 6).map((mem) => (
                  <MemoryCard key={mem.id} memory={mem} />
                ))}
              </div>
              {sharedMemories.length > 6 && (
                <button 
                  className="secondary-button compact"
                  style={{ marginTop: "var(--space-4)" }}
                  onClick={() => setActiveTab("memories")}
                >
                  View All Memories
                </button>
              )}
            </div>
          )}

          {/* Frequently Associated People */}
          {associatedPeople.length > 0 && (
            <div className="overview-card">
              <h4>Frequently Associated People</h4>
              <div className="overview-people-list">
                {associatedPeople.map((person) => (
                  <Link 
                    key={person.id} 
                    to={`/people/${person.id}`}
                    className="overview-person-chip"
                  >
                    <img src={person.avatar} alt={person.name} />
                    {person.name}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Connected Places */}
          {places.length > 0 && (
            <div className="overview-card">
              <h4>Connected Places</h4>
              <div className="overview-people-list">
                {places.map((place, index) => (
                  <div key={index} className="overview-person-chip">
                    <MapPin size={16} strokeWidth={2} />
                    {place}
                  </div>
                ))}
              </div>
            </div>
          )}

          {sharedMemories.length === 0 && associatedPeople.length === 0 && places.length === 0 && (
            <div className="overview-card" style={{ textAlign: "center", padding: "var(--space-8)" }}>
              <Users size={48} strokeWidth={1.5} style={{ color: "var(--text-muted)", marginBottom: "var(--space-4)" }} />
              <h4 style={{ marginBottom: "var(--space-2)" }}>No shared memories yet</h4>
              <p style={{ color: "var(--text-secondary)" }}>
                This person hasn't been tagged in any memories yet. When they are, their shared moments will appear here.
              </p>
            </div>
          )}
        </div>
      )}

      {activeTab === "albums" && (
        <div className="albums-section">
          {mockAlbums.length > 0 ? (
            <div className="albums-grid">
              {mockAlbums.map((album) => (
                <div key={album.id} className="album-card" onClick={() => navigate(`/memories/${sharedMemories[0]?.id}`)}>
                  <div className="album-cover">
                    <img src={album.cover} alt={album.name} />
                  </div>
                  <div className="album-details">
                    <h4>{album.name}</h4>
                    <div className="album-meta">
                      <div className="album-meta-row">
                        <ImageIcon size={14} strokeWidth={2} />
                        {album.memoriesCount} memories
                      </div>
                      <div className="album-meta-row">
                        <MapPin size={14} strokeWidth={2} />
                        {album.location}
                      </div>
                      <div className="album-meta-row">
                        {album.date}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overview-card" style={{ textAlign: "center", padding: "var(--space-8)" }}>
              <ImageIcon size={48} strokeWidth={1.5} style={{ color: "var(--text-muted)", marginBottom: "var(--space-4)" }} />
              <h4 style={{ marginBottom: "var(--space-2)" }}>No albums yet</h4>
              <p style={{ color: "var(--text-secondary)" }}>
                Albums will be created when memories are grouped together.
              </p>
            </div>
          )}
        </div>
      )}

      {activeTab === "memories" && (
        <div className="person-shared-section">
          <h3>Shared Memories with {person.name}</h3>
          {sharedMemories.length > 0 ? (
            <div className="profile-memories-grid">
              {sharedMemories.map((mem) => (
                <div key={mem.id} className="profile-memory-item" onClick={() => setSelectedMedia(mem)}>
                  <img src={mem.coverImage || mem.image} alt={mem.title} />
                  <div className="profile-memory-overlay">
                    <span>
                      <ImageIcon size={14} strokeWidth={2} />
                      {mem.photosCount || 1}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overview-card" style={{ textAlign: "center", padding: "var(--space-8)" }}>
              <ImageIcon size={48} strokeWidth={1.5} style={{ color: "var(--text-muted)", marginBottom: "var(--space-4)" }} />
              <h4 style={{ marginBottom: "var(--space-2)" }}>No shared memories</h4>
              <p style={{ color: "var(--text-secondary)" }}>
                No memories have been shared with this person yet.
              </p>
            </div>
          )}
        </div>
      )}

      {activeTab === "places" && (
        <div className="person-shared-section">
          <h3>Places with {person.name}</h3>
          {places.length > 0 ? (
            <div className="overview-card">
              <div className="overview-people-list">
                {places.map((place, index) => (
                  <div key={index} className="overview-person-chip" style={{ padding: "var(--space-3) var(--space-4)" }}>
                    <MapPin size={16} strokeWidth={2} />
                    <span style={{ fontSize: "var(--text-base)" }}>{place}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="overview-card" style={{ textAlign: "center", padding: "var(--space-8)" }}>
              <MapPin size={48} strokeWidth={1.5} style={{ color: "var(--text-muted)", marginBottom: "var(--space-4)" }} />
              <h4 style={{ marginBottom: "var(--space-2)" }}>No places recorded</h4>
              <p style={{ color: "var(--text-secondary)" }}>
                Location data will appear here when memories with this person include location information.
              </p>
            </div>
          )}
        </div>
      )}

      {selectedMedia && (
        <Lightbox item={selectedMedia} onClose={() => setSelectedMedia(null)} />
      )}
    </AppLayout>
  );
}

export default PeopleProfilePage;