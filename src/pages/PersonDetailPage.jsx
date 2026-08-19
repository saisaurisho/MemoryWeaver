import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Lock } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import { usersAPI } from "../services/api";

function PersonDetailPage() {
  const { id } = useParams();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        setLoading(true);
        setError(false);
        const data = await usersAPI.getProfile(id);
        setProfile(data);
      } catch (err) {
        console.error("Failed to fetch user profile", err);
        setError(true);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, [id]);

  if (loading) {
    return (
      <AppLayout title="Loading..." subtitle="USER PROFILE">
        <div style={{ textAlign: "center", padding: "50px", color: "var(--text-secondary)" }}>
          Loading profile...
        </div>
      </AppLayout>
    );
  }

  if (error || !profile) {
    return (
      <AppLayout title="Not Found" subtitle="USER PROFILE">
        <div style={{ textAlign: "center", padding: "50px" }}>
          <p style={{ color: "var(--text-secondary)", marginBottom: "20px" }}>
            Profile could not be found.
          </p>
          <Link to="/people" className="primary-button" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <ArrowLeft size={16} /> Back to People
          </Link>
        </div>
      </AppLayout>
    );
  }

  const { user, isFriend, folders } = profile;

  return (
    <AppLayout title={user.displayName || user.name} subtitle="USER PROFILE">
      <div className="person-profile-header">
        <Link to="/people" className="back-link" style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "var(--text-secondary)", textDecoration: "none", marginBottom: "20px" }}>
          <ArrowLeft size={14} strokeWidth={2.5} />
          Back to People
        </Link>

        <div className="profile-hero-flex" style={{ display: "flex", gap: "30px", alignItems: "center" }}>
          <img
            src={user.profilePicture || "/default-avatar.png"}
            alt={user.name}
            className="person-hero-avatar"
            style={{ width: "120px", height: "120px", borderRadius: "50%", objectFit: "cover" }}
          />

          <div className="profile-hero-info" style={{ textAlign: "left" }}>
            <h1 style={{ fontFamily: "DM Serif Display, serif", fontSize: "2.2rem", margin: "10px 0 5px" }}>
              {user.displayName || user.name}
            </h1>
            {user.username && (
              <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem", margin: 0 }}>
                @{user.username}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="person-shared-section" style={{ marginTop: "40px" }}>
        <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.5rem", marginBottom: "20px" }}>
          Folders
        </h3>

        {isFriend ? (
          folders.length > 0 ? (
            <div className="memories-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "25px" }}>
              {folders.map((folder) => (
                <Link
                  key={folder.id}
                  to={`/memories/${folder.id}`}
                  className="folder-card"
                  style={{
                    border: "1px solid var(--border-color)",
                    borderRadius: "12px",
                    padding: "16px",
                    display: "block",
                    textDecoration: "none",
                    color: "inherit",
                    cursor: "pointer",
                  }}
                >
                  {folder.coverImage && (
                    <img src={folder.coverImage} alt={folder.title} style={{ width: "100%", height: "160px", objectFit: "cover", borderRadius: "8px", marginBottom: "10px" }} />
                  )}
                  <h4 style={{ margin: "0 0 4px" }}>{folder.title}</h4>
                  <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", margin: 0 }}>
                    {folder.mediaCount} items {folder.dateFormatted ? `· ${folder.dateFormatted}` : ""}
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <p style={{ color: "var(--text-secondary)" }}>No folders to show yet.</p>
          )
        ) : (
          <div style={{ textAlign: "center", padding: "40px", background: "var(--accent-transparent)", borderRadius: "12px" }}>
            <Lock size={28} style={{ marginBottom: "10px", opacity: 0.6 }} />
            <p style={{ color: "var(--text-secondary)" }}>You can view folders only after being a friend.</p>
          </div>
        )}
      </div>
    </AppLayout>
  );
}

export default PersonDetailPage;