import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout";
import { authAPI } from "../services/api";
import Toast from "../components/common/Toast";

function ProfilePage() {
  const navigate = useNavigate();
  const [userProfile, setUserProfile] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  useEffect(() => {
    async function loadProfile() {
      try {
        const data = await authAPI.getProfile();
        if (data && data.user) {
          setUserProfile(data.user);
        }
      } catch (err) {
        setError(err.message || "Failed to load user profile.");
        // Redirect to login if unauthorized
        setTimeout(() => navigate("/login"), 2000);
      } finally {
        setIsLoading(false);
      }
    }
    loadProfile();
  }, [navigate]);

  function handleLogout() {
    authAPI.logout();
    setToast({ message: "Logged out successfully!", type: "success" });
    setTimeout(() => navigate("/login"), 1000);
  }

  async function handleDeleteAccount() {
    try {
      await authAPI.deleteAccount();
      setToast({ message: "Your account has been deleted.", type: "success" });
      setShowDeleteConfirm(false);
      setTimeout(() => navigate("/"), 1500);
    } catch (err) {
      setToast({ message: err.message || "Failed to delete account.", type: "error" });
    }
  }

  const userInitials = userProfile?.name
    ? userProfile.name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2)
    : "G";

  return (
    <AppLayout title="Profile Workspace" subtitle="USER ACCOUNT ACCOUNTABILITY">
      <div className="profile-page-container" style={{ maxWidth: "680px", margin: "0 auto" }}>
        
        {isLoading ? (
          <div className="rag-thinking-state">
            <div className="thinking-spinner">◈</div>
            <h3>Loading Profile...</h3>
          </div>
        ) : error ? (
          <div className="ai-summary-card" style={{ border: "1px solid rgba(239,68,68,0.4)", background: "rgba(239,68,68,0.05)" }}>
            <p style={{ color: "#ef4444" }}>{error}</p>
            <p style={{ fontSize: "0.8rem", color: "#a1a1aa", marginTop: "8px" }}>Redirecting to login portal...</p>
          </div>
        ) : (
          <div className="settings-card">
            <div style={{ display: "flex", alignItems: "center", gap: "20px", marginBottom: "24px" }}>
              <div style={{
                width: "80px",
                height: "80px",
                borderRadius: "50%",
                background: "var(--accent-transparent)",
                border: "2px solid var(--accent-primary)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.8rem",
                fontWeight: "bold",
                color: "var(--accent-primary)"
              }}>
                {userInitials}
              </div>
              <div>
                <h2 style={{ color: "#fff", margin: 0, fontSize: "1.6rem" }}>{userProfile.name}</h2>
                <p style={{ color: "var(--text-secondary)", margin: "4px 0 0 0" }}>{userProfile.email}</p>
              </div>
            </div>

            <div style={{ borderTop: "1px solid var(--border-color-subtle)", paddingTop: "20px", marginTop: "10px" }}>
              <h4 style={{ color: "var(--accent-primary)", textTransform: "uppercase", fontSize: "0.75rem", letterSpacing: "1px", marginBottom: "15px" }}>
                Account Controls
              </h4>

              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "rgba(255,255,255,0.02)", padding: "16px", borderRadius: "12px", border: "1px solid var(--border-color-subtle)" }}>
                  <div>
                    <strong style={{ color: "#fff", fontSize: "0.9rem" }}>Log Out of Session</strong>
                    <p style={{ color: "var(--text-secondary)", fontSize: "0.78rem", margin: "4px 0 0 0" }}>Safely sign out of your digital memory vault.</p>
                  </div>
                  <button onClick={handleLogout} className="secondary-button compact" style={{ minHeight: "38px", background: "rgba(255,255,255,0.05)" }}>
                    Logout
                  </button>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "rgba(239, 68, 68, 0.03)", padding: "16px", borderRadius: "12px", border: "1px solid rgba(239, 68, 68, 0.15)" }}>
                  <div>
                    <strong style={{ color: "#ef4444", fontSize: "0.9rem" }}>Delete Memory Account</strong>
                    <p style={{ color: "var(--text-secondary)", fontSize: "0.78rem", margin: "4px 0 0 0" }}>Permanently wipe your profile and indices from the databases.</p>
                  </div>
                  <button onClick={() => setShowDeleteConfirm(true)} className="primary-button compact" style={{ minHeight: "38px", background: "linear-gradient(135deg, #ef4444, #b91c1c)", borderColor: "rgba(239,68,68,0.2)" }}>
                    Delete Account
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* DELETE CONFIRMATION DIALOG */}
      {showDeleteConfirm && (
        <div className="search-modal-backdrop" onClick={() => setShowDeleteConfirm(false)}>
          <div className="add-memory-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: "440px" }}>
            <div className="modal-header">
              <h2 style={{ color: "#ef4444" }}>Delete Account?</h2>
              <button className="toast-close" onClick={() => setShowDeleteConfirm(false)}>✕</button>
            </div>
            <div style={{ margin: "16px 0 24px 0" }}>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: "1.5" }}>
                Are you absolutely sure you want to delete your MemoryWeaver account? This operation is irreversible and will delete your credentials and associated index archives.
              </p>
            </div>
            <div className="modal-actions">
              <button className="secondary-button compact" onClick={() => setShowDeleteConfirm(false)}>
                Cancel
              </button>
              <button
                className="primary-button compact"
                onClick={handleDeleteAccount}
                style={{ background: "linear-gradient(135deg, #ef4444, #b91c1c)", borderColor: "rgba(239,68,68,0.2)" }}
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <Toast message={toast?.message} type={toast?.type} onClose={() => setToast(null)} />
    </AppLayout>
  );
}

export default ProfilePage;
