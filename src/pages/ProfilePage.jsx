import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout";
import { authAPI } from "../services/api";
import { Loader2, User, Mail, Shield, Calendar, BookOpen, LogOut, Trash2, Camera, ChevronRight, Check } from "lucide-react";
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
    : "MW";

  const joinedDate = userProfile?.createdAt
    ? new Date(userProfile.createdAt).toLocaleDateString("en-US", { month: "long", year: "numeric" })
    : "N/A";

  if (isLoading) {
    return (
      <AppLayout title="Profile" subtitle="YOUR ACCOUNT">
        <div className="empty-state-container" style={{ paddingTop: "80px" }}>
          <div className="empty-state-icon-ring">
            <Loader2 size={28} strokeWidth={1.8} style={{ animation: "spin 1s linear infinite" }} />
          </div>
          <h3 className="empty-state-title">Loading your profile…</h3>
        </div>
      </AppLayout>
    );
  }

  if (error) {
    return (
      <AppLayout title="Profile" subtitle="YOUR ACCOUNT">
        <div className="empty-state-container">
          <div className="empty-state-icon-ring" style={{ borderColor: "rgba(239,68,68,0.4)", color: "#ef4444" }}>
            <User size={28} strokeWidth={1.8} />
          </div>
          <h3 className="empty-state-title">Session Error</h3>
          <p className="empty-state-body">{error}</p>
          <p style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>Redirecting to login…</p>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Profile" subtitle="YOUR ACCOUNT">
      <div className="profile-page-layout">

        {/* ─── PROFILE HEADER CARD ─── */}
        <div className="profile-header-card">
          <div className="profile-avatar-area">
            <div className="profile-avatar-xl">
              {userInitials}
            </div>
            <button className="profile-avatar-change-btn" aria-label="Change avatar">
              <Camera size={14} strokeWidth={2} />
            </button>
          </div>
          <div className="profile-header-info">
            <h2 className="profile-display-name">{userProfile.name}</h2>
            <p className="profile-display-email">{userProfile.email}</p>
            <div className="profile-header-badges">
              <span className="profile-header-badge">
                <Calendar size={12} strokeWidth={2} /> Joined {joinedDate}
              </span>
              <span className="profile-header-badge">
                <BookOpen size={12} strokeWidth={2} /> Memory Keeper
              </span>
              {userProfile.twoFactorEnabled && (
                <span className="profile-header-badge green">
                  <Check size={12} strokeWidth={2.5} /> 2FA Active
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ─── TWO COLUMN GRID ─── */}
        <div className="profile-sections-grid">

          {/* LEFT COLUMN */}
          <div className="profile-sections-col">

            {/* Personal Information */}
            <div className="profile-section-card">
              <div className="profile-section-header">
                <span className="profile-section-label">Personal Information</span>
              </div>
              <div className="profile-info-rows">
                <div className="profile-info-row">
                  <div className="profile-info-icon"><User size={16} strokeWidth={2} /></div>
                  <div className="profile-info-content">
                    <span className="profile-info-label">Full Name</span>
                    <span className="profile-info-value">{userProfile.name}</span>
                  </div>
                  <button className="profile-info-edit-btn"><ChevronRight size={14} strokeWidth={2} /></button>
                </div>
                <div className="profile-info-row">
                  <div className="profile-info-icon"><Mail size={16} strokeWidth={2} /></div>
                  <div className="profile-info-content">
                    <span className="profile-info-label">Email Address</span>
                    <span className="profile-info-value">{userProfile.email}</span>
                  </div>
                  <button className="profile-info-edit-btn"><ChevronRight size={14} strokeWidth={2} /></button>
                </div>
              </div>
            </div>

            {/* Security */}
            <div className="profile-section-card">
              <div className="profile-section-header">
                <span className="profile-section-label">Security</span>
              </div>
              <div className="profile-info-rows">
                <div className="profile-info-row">
                  <div className="profile-info-icon"><Shield size={16} strokeWidth={2} /></div>
                  <div className="profile-info-content">
                    <span className="profile-info-label">Two-Factor Authentication</span>
                    <span className="profile-info-value">
                      {userProfile.twoFactorEnabled ? "Enabled" : "Not Enabled"}
                    </span>
                  </div>
                  <button className="profile-info-edit-btn"><ChevronRight size={14} strokeWidth={2} /></button>
                </div>
                <div className="profile-info-row">
                  <div className="profile-info-icon"><Shield size={16} strokeWidth={2} /></div>
                  <div className="profile-info-content">
                    <span className="profile-info-label">Password</span>
                    <span className="profile-info-value">••••••••••</span>
                  </div>
                  <button className="profile-info-edit-btn"><ChevronRight size={14} strokeWidth={2} /></button>
                </div>
              </div>
            </div>

          </div>

          {/* RIGHT COLUMN */}
          <div className="profile-sections-col">

            {/* Account Statistics */}
            <div className="profile-section-card">
              <div className="profile-section-header">
                <span className="profile-section-label">Memory Statistics</span>
              </div>
              <div className="profile-stats-grid">
                <div className="profile-stat-item">
                  <span className="profile-stat-value">—</span>
                  <span className="profile-stat-label">Memories</span>
                </div>
                <div className="profile-stat-item">
                  <span className="profile-stat-value">—</span>
                  <span className="profile-stat-label">Media Files</span>
                </div>
                <div className="profile-stat-item">
                  <span className="profile-stat-value">—</span>
                  <span className="profile-stat-label">Places</span>
                </div>
                <div className="profile-stat-item">
                  <span className="profile-stat-value">—</span>
                  <span className="profile-stat-label">People</span>
                </div>
              </div>
            </div>

            {/* Account Actions */}
            <div className="profile-section-card">
              <div className="profile-section-header">
                <span className="profile-section-label">Account Actions</span>
              </div>
              <div className="profile-action-rows">
                <div className="profile-action-row">
                  <div className="profile-action-info">
                    <span className="profile-action-name">Sign Out</span>
                    <span className="profile-action-desc">End your current session securely</span>
                  </div>
                  <button className="secondary-button compact" onClick={handleLogout}>
                    <LogOut size={14} strokeWidth={2} /> Log Out
                  </button>
                </div>
                <div className="profile-action-row danger">
                  <div className="profile-action-info">
                    <span className="profile-action-name danger">Delete Account</span>
                    <span className="profile-action-desc">Permanently remove all data and credentials</span>
                  </div>
                  <button
                    className="primary-button compact"
                    style={{ background: "linear-gradient(135deg, #ef4444, #b91c1c)", borderColor: "rgba(239,68,68,0.2)" }}
                    onClick={() => setShowDeleteConfirm(true)}
                  >
                    <Trash2 size={14} strokeWidth={2} /> Delete
                  </button>
                </div>
              </div>
            </div>

          </div>
        </div>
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
                This action is <strong>irreversible</strong>. Your credentials, memories index, and all associated data will be permanently removed from MemoryWeaver.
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

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>

      <Toast message={toast?.message} type={toast?.type} onClose={() => setToast(null)} />
    </AppLayout>
  );
}

export default ProfilePage;
