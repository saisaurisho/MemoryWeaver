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
          id: u._id || u.key || u.friendId || u.userId,
          name: u.displayName || u.name || u.friendName,
          relation: u.username ? `@${u.username}` : "Friend",
          avatar: u.profilePicture || u.avatar || u.friendAvatar,
          bio: u.bio || "",
          sharedMemoriesCount: 0,
          photosCount: 0,
          albumsCount: 0,
        }));
        setFriends(mapped);
      })
      .catch((err) => {
        if (active) setError(err.message || "Failed to load friends");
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

      {error && <p className="search-error">{error}</p>}

      {!loading && !error && friends.length === 0 && (
        <p className="search-empty">You haven't added any friends yet. Use search to find people.</p>
      )}

      <div className="people-page-grid">
        {filteredFriends.map((person) => (
          <PersonCard key={person.id} person={person} />
        ))}
      </div>
    </AppLayout>
  );
}

export default PeoplePage;