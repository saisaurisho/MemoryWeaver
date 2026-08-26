import { useState, useEffect } from "react";
import { Search, ShieldCheck } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import PersonCard from "../components/memory/PersonCard";
import { friendsAPI } from "../services/api";

function PeoplePage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [friends, setFriends] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    friendsAPI
      .list()
      .then((data) => {
        if (!active) return;
        const mapped = (Array.isArray(data) ? data : []).map((u) => ({
          id: u._id,
          name: u.displayName || u.name,
          relation: u.username ? `@${u.username}` : "Friend",
          avatar: u.profilePicture || "",
          bio: "",
          sharedMemoriesCount: 0, // real once shared-album access is built
          photosCount: 0,
          albumsCount: 0,
          recentMemory: "—",
        }));
        setFriends(mapped);
      })
      .catch((err) => {
        if (active) {
          setError(err.message || "Failed to load friends");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const filteredFriends = friends.filter((p) =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.relation.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <AppLayout title="People & Contributors" subtitle="YOUR FRIENDS ON MEMORYWEAVER">
      <div className="dashboard-search-container" style={{ display: "flex", width: "100%", maxWidth: "600px", margin: "0 auto 20px auto", background: "var(--bg-card)", border: "1px solid var(--border-color)", borderRadius: "14px", padding: "10px 18px", alignItems: "center", gap: "12px", boxShadow: "0 4px 20px rgba(0,0,0,0.02)" }}>
        <span style={{ color: "var(--accent-primary)", display: "flex", alignItems: "center" }}><Search size={20} strokeWidth={2} /></span>
        <input
          type="text"
          placeholder="Search your friends by name or username..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{ flex: 1, background: "transparent", border: "none", outline: "none", color: "var(--text-primary)", fontSize: "0.95rem" }}
        />
      </div>

      <div className="privacy-banner">
        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}><ShieldCheck size={16} strokeWidth={2} />Privacy First:</span> Only accepted friends appear here. Folder access is granted separately and never automatic.
      </div>

      {error && (
        <div style={{ 
          color: "var(--color-danger)", 
          fontSize: "var(--text-sm)", 
          textAlign: "center", 
          padding: "20px", 
          background: "var(--color-danger-bg)", 
          border: "1px solid var(--color-danger-border)", 
          borderRadius: "12px", 
          maxWidth: "var(--container-lg)", 
          margin: "0 auto 20px" 
        }}>
          {error}
        </div>
      )}

      {loading && (
        <div style={{ 
          textAlign: "center", 
          padding: "60px 40px", 
          color: "var(--text-secondary)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "16px"
        }}>
          <div style={{ 
            width: "40px", 
            height: "40px", 
            borderRadius: "50%", 
            border: "3px solid var(--accent-border)", 
            borderTopColor: "var(--accent-primary)",
            animation: "spin 1s linear infinite"
          }}></div>
          <p style={{ margin: 0 }}>Loading friends...</p>
        </div>
      )}

      {!loading && !error && friends.length === 0 && (
        <div style={{ 
          background: "var(--bg-card)", 
          border: "1px solid var(--border-color)", 
          borderRadius: "16px", 
          boxShadow: "0 8px 24px rgba(0,0,0,0.03)",
          padding: "48px 32px",
          textAlign: "center"
        }}>
          <div style={{ 
            width: "48px", 
            height: "48px", 
            borderRadius: "50%", 
            background: "var(--accent-transparent)", 
            display: "flex", 
            alignItems: "center", 
            justifyContent: "center",
            margin: "0 auto 16px"
          }}>
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="var(--accent-primary)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
            </svg>
          </div>
          <h3 style={{ 
            fontSize: "1.1rem", 
            fontWeight: "600", 
            color: "var(--text-primary)", 
            margin: "0 0 8px" 
          }}>
            No friends yet
          </h3>
          <p style={{ 
            fontSize: "0.9rem", 
            color: "var(--text-secondary)", 
            margin: "0 0 20px",
            maxWidth: "400px",
            marginLeft: "auto",
            marginRight: "auto"
          }}>
            You haven't added any friends yet. When you connect with people, they'll appear here and you can share memories with them.
          </p>
        </div>
      )}

      {!loading && !error && friends.length > 0 && (
        <div className="people-page-grid">
          {filteredFriends.map((person) => (
            <PersonCard key={person.id} person={person} />
          ))}
        </div>
      )}
    </AppLayout>
  );
}

export default PeoplePage;