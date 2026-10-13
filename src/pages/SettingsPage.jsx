import { useState, useEffect } from "react";
import { Shield, Lock, LogOut, Eye, EyeOff, User, Calendar } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import { useToast } from "../context/ToastContext";
import { applyTheme } from "../utils/theme";
import { formatMemoryDate } from "../utils/media";
import { useMemSpace } from "../context/MemSpaceContext";
import { memspacesAPI, authAPI } from "../services/api";

function SettingsPage() {
  const { memSpaces } = useMemSpace();
  const { success, error: toastError, warning } = useToast();
  const [theme, setTheme] = useState(() => localStorage.getItem("mw-theme") || "memory");
  const [accent, setAccent] = useState(() => localStorage.getItem("mw-accent") || "default");

  // Merge spaces state
  const [mergeSource, setMergeSource] = useState("");
  const [mergeTarget, setMergeTarget] = useState("");

  // Password change state
  const [showPasswordEdit, setShowPasswordEdit] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // User info state
  const [userProfile, setUserProfile] = useState(null);

  useEffect(() => {
    async function loadProfile() {
      try {
        const data = await authAPI.getProfile();
        if (data && data.user) {
          setUserProfile(data.user);
        }
      } catch (err) {
        console.error("Failed to load user profile", err);
      }
    }
    loadProfile();
  }, []);

  const handlePasswordSave = async () => {
    if (!currentPassword) {
      toastError("Current password is required");
      return;
    }

    if (!newPassword) {
      toastError("New password is required");
      return;
    }

    if (newPassword.length < 8) {
      toastError("Password must be at least 8 characters");
      return;
    }

    if (newPassword !== confirmPassword) {
      toastError("Passwords do not match");
      return;
    }

    setIsSaving(true);
    try {
      await authAPI.changePassword(currentPassword, newPassword);
      setShowPasswordEdit(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      success("Password changed successfully");
    } catch (err) {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toastError(err.message || "Failed to change password");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelPasswordEdit = () => {
    setShowPasswordEdit(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShowCurrentPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
  };

  const handleLogout = () => {
    authAPI.logout();
    success("Logged out successfully!");
    setTimeout(() => window.location.href = "/login", 500);
  };

  const joinedDate = userProfile?.createdAt
    ? formatMemoryDate(userProfile.createdAt, { 
        month: "long", 
        day: "numeric", 
        year: "numeric",
        fallback: "N/A"
      })
    : "N/A";

  const handleSave = (e) => {
    e.preventDefault();
    localStorage.setItem("mw-theme", theme);
    localStorage.setItem("mw-accent", accent);
    applyTheme(theme, accent);
    success("Settings and Theme applied successfully!");
  };

  // Merge spaces trigger
  const handleMergeSpaces = async () => {
    if (!mergeSource || !mergeTarget) {
      warning("Please select both source and target MemSpaces.");
      return;
    }
    if (mergeSource === mergeTarget) {
      warning("Source and Target spaces must be different.");
      return;
    }

    try {
      // Call the merge functionality from MemSpaceContext
      const result = await memspacesAPI.merge(mergeSource, mergeTarget);
      success(result.message || "MemSpaces merged successfully!");
      setMergeSource("");
      setMergeTarget("");
    } catch (error) {
      toastError(error.message || "Failed to merge MemSpaces.");
    }
  };

  return (
    <AppLayout title="Settings" subtitle="APPLICATION CONFIGURATION">
      <div className="settings-container" style={{ display: "grid", gap: "25px" }}>
        
        {/* THEME & APPEARANCE */}
        <form onSubmit={handleSave} className="settings-card">
          <h3>Appearance & Theme Options</h3>
          <div className="form-row">
            <div className="form-group">
              <label>Application Theme</label>
              <select value={theme} onChange={(e) => setTheme(e.target.value)}>
                <option value="memory">Living Threads (Default)</option>
                <option value="cinema">Cinema Theme</option>
                <option value="journal">Journal Theme</option>
                <option value="constellations">Constellations Theme</option>
                <option value="seasons">Seasons Theme</option>
                <option value="flow">Flow Theme</option>
              </select>
            </div>

            <div className="form-group">
              <label>Theme Accent Color</label>
              <select value={accent} onChange={(e) => setAccent(e.target.value)}>
                <option value="default">Theme Default</option>
                <option value="amethyst">Amethyst (Purple)</option>
                <option value="emerald">Emerald (Green)</option>
                <option value="ruby">Ruby (Red)</option>
                <option value="sapphire">Sapphire (Blue)</option>
              </select>
            </div>
          </div>

          <div style={{ marginTop: "15px" }}>
            <button type="submit" className="primary-button compact">Apply Appearance Settings</button>
          </div>
        </form>

        {/* MERGE MEMSPACES */}
        <div className="settings-card">
          <h3>Merge Memory Spaces</h3>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginBottom: "15px" }}>
            Consolidate memories from one space into another. The source space memories will be transferred to the target space.
          </p>
          <div className="form-row" style={{ display: "flex", gap: "15px", flexWrap: "wrap" }}>
            <div className="form-group" style={{ flex: 1, minWidth: "150px" }}>
              <label>Source MemSpace (From)</label>
              <select value={mergeSource} onChange={(e) => setMergeSource(e.target.value)}>
                <option value="">Select source space...</option>
                {memSpaces.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ flex: 1, minWidth: "150px" }}>
              <label>Target MemSpace (To)</label>
              <select value={mergeTarget} onChange={(e) => setMergeTarget(e.target.value)}>
                <option value="">Select target space...</option>
                {memSpaces.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div style={{ marginTop: "15px" }}>
            <button type="button" className="primary-button compact danger" onClick={handleMergeSpaces}>Merge Spaces</button>
          </div>
        </div>

        {/* PRIVACY & SECURITY */}
        <div className="settings-card">
          <h3>Privacy & Security</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ 
              display: "flex", 
              justifyContent: "space-between", 
              alignItems: "center", 
              padding: "12px", 
              background: "var(--bg-tertiary)", 
              borderRadius: "8px",
              border: "1px solid var(--border-color)",
              flexWrap: "wrap",
              gap: "10px"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div style={{ 
                  width: "36px", 
                  height: "36px", 
                  borderRadius: "8px", 
                  background: "var(--accent-transparent)", 
                  display: "flex", 
                  alignItems: "center", 
                  justifyContent: "center" 
                }}>
                  <Lock size={18} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
                </div>
                <div>
                  <div style={{ fontWeight: "600", color: "var(--text-primary)", fontSize: "0.9rem" }}>Password</div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>Last changed recently</div>
                </div>
              </div>
              <button 
                className="secondary-button compact"
                onClick={() => setShowPasswordEdit(true)}
                style={{ padding: "6px 12px", fontSize: "0.85rem" }}
              >
                Change Password
              </button>
            </div>

            <div style={{ 
              display: "flex", 
              justifyContent: "space-between", 
              alignItems: "center", 
              padding: "12px", 
              background: "var(--bg-tertiary)", 
              borderRadius: "8px",
              border: "1px solid var(--border-color)",
              flexWrap: "wrap",
              gap: "10px"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div style={{ 
                  width: "36px", 
                  height: "36px", 
                  borderRadius: "8px", 
                  background: "var(--accent-transparent)", 
                  display: "flex", 
                  alignItems: "center", 
                  justifyContent: "center" 
                }}>
                  <Shield size={18} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
                </div>
                <div>
                  <div style={{ fontWeight: "600", color: "var(--text-primary)", fontSize: "0.9rem" }}>Active Sessions</div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>1 active session</div>
                </div>
              </div>
              <button 
                className="secondary-button compact"
                disabled
                style={{ 
                  padding: "6px 12px", 
                  fontSize: "0.85rem",
                  opacity: 0.5,
                  cursor: "not-allowed"
                }}
              >
                Manage
              </button>
            </div>

            <div style={{ 
              display: "flex", 
              justifyContent: "space-between", 
              alignItems: "center", 
              padding: "12px", 
              background: "var(--bg-tertiary)", 
              borderRadius: "8px",
              border: "1px solid var(--border-color)",
              flexWrap: "wrap",
              gap: "10px"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div style={{ 
                  width: "36px", 
                  height: "36px", 
                  borderRadius: "8px", 
                  background: "var(--accent-transparent)", 
                  display: "flex", 
                  alignItems: "center", 
                  justifyContent: "center" 
                }}>
                  <User size={18} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
                </div>
                <div>
                  <div style={{ fontWeight: "600", color: "var(--text-primary)", fontSize: "0.9rem" }}>Connected Sources</div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                    {userProfile?.authProviders?.join(" / ") || "Password"}
                  </div>
                </div>
              </div>
              <button 
                className="secondary-button compact"
                disabled
                style={{ 
                  padding: "6px 12px", 
                  fontSize: "0.85rem",
                  opacity: 0.5,
                  cursor: "not-allowed"
                }}
              >
                Manage
              </button>
            </div>
          </div>
        </div>

        {/* ACCOUNT INFO */}
        <div className="settings-card">
          <h3>Account Information</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ 
              display: "flex", 
              justifyContent: "space-between", 
              alignItems: "center", 
              padding: "12px", 
              background: "var(--bg-tertiary)", 
              borderRadius: "8px" 
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div style={{ 
                  width: "36px", 
                  height: "36px", 
                  borderRadius: "8px", 
                  background: "var(--accent-transparent)", 
                  display: "flex", 
                  alignItems: "center", 
                  justifyContent: "center" 
                }}>
                  <Calendar size={18} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
                </div>
                <div>
                  <div style={{ fontWeight: "600", color: "var(--text-primary)", fontSize: "0.9rem" }}>Member Since</div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{joinedDate}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ACCOUNT ACTIONS */}
        <div className="settings-card">
          <h3>Account Actions</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <button 
              className="secondary-button compact"
              onClick={handleLogout}
              style={{ 
                display: "flex", 
                alignItems: "center", 
                justifyContent: "center", 
                gap: "8px",
                width: "100%"
              }}
            >
              <LogOut size={16} strokeWidth={2} /> Sign Out
            </button>
          </div>
        </div>

      </div>

      {/* PASSWORD CHANGE MODAL */}
      {showPasswordEdit && (
        <div 
          className="search-modal-backdrop" 
          onClick={handleCancelPasswordEdit}
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-password-title"
        >
          <div 
            className="add-memory-modal" 
            onClick={(e) => e.stopPropagation()} 
            style={{ maxWidth: "440px" }}
            role="document"
          >
            <div className="modal-header">
              <h2 id="change-password-title">Change Password</h2>
              <button 
                className="toast-close" 
                onClick={handleCancelPasswordEdit}
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>
            <div style={{ margin: "16px 0 24px 0" }}>
              <div style={{ marginBottom: "16px" }}>
                <label style={{ display: "block", marginBottom: "8px", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                  Current Password
                </label>
                <div style={{ position: "relative" }}>
                  <input
                    type={showCurrentPassword ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    autoComplete="current-password"
                    style={{
                      width: "100%",
                      padding: "12px 40px 12px 12px",
                      borderRadius: "8px",
                      border: "1px solid var(--border-color)",
                      background: "var(--bg-secondary)",
                      color: "var(--text-primary)",
                      fontSize: "0.95rem",
                    }}
                  />
                  <button
                    type="button"
                    aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}
                    onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                    style={{
                      position: "absolute",
                      right: "12px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "none",
                      border: "none",
                      color: "var(--text-muted)",
                      cursor: "pointer",
                      padding: "4px"
                    }}
                  >
                    {showCurrentPassword ? <EyeOff size={18} strokeWidth={2} /> : <Eye size={18} strokeWidth={2} />}
                  </button>
                </div>
              </div>
              <div style={{ marginBottom: "16px" }}>
                <label style={{ display: "block", marginBottom: "8px", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                  New Password
                </label>
                <div style={{ position: "relative" }}>
                  <input
                    type={showNewPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    autoComplete="new-password"
                    style={{
                      width: "100%",
                      padding: "12px 40px 12px 12px",
                      borderRadius: "8px",
                      border: "1px solid var(--border-color)",
                      background: "var(--bg-secondary)",
                      color: "var(--text-primary)",
                      fontSize: "0.95rem",
                    }}
                  />
                  <button
                    type="button"
                    aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    style={{
                      position: "absolute",
                      right: "12px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "none",
                      border: "none",
                      color: "var(--text-muted)",
                      cursor: "pointer",
                      padding: "4px"
                    }}
                  >
                    {showNewPassword ? <EyeOff size={18} strokeWidth={2} /> : <Eye size={18} strokeWidth={2} />}
                  </button>
                </div>
              </div>
              <div>
                <label style={{ display: "block", marginBottom: "8px", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                  Confirm New Password
                </label>
                <div style={{ position: "relative" }}>
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    autoComplete="new-password"
                    style={{
                      width: "100%",
                      padding: "12px 40px 12px 12px",
                      borderRadius: "8px",
                      border: "1px solid var(--border-color)",
                      background: "var(--bg-secondary)",
                      color: "var(--text-primary)",
                      fontSize: "0.95rem",
                    }}
                  />
                  <button
                    type="button"
                    aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    style={{
                      position: "absolute",
                      right: "12px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "none",
                      border: "none",
                      color: "var(--text-muted)",
                      cursor: "pointer",
                      padding: "4px"
                    }}
                  >
                    {showConfirmPassword ? <EyeOff size={18} strokeWidth={2} /> : <Eye size={18} strokeWidth={2} />}
                  </button>
                </div>
              </div>
            </div>
            <div className="modal-actions">
              <button 
                className="secondary-button compact" 
                onClick={handleCancelPasswordEdit}
                disabled={isSaving}
              >
                Cancel
              </button>
              <button
                className="primary-button compact"
                onClick={handlePasswordSave}
                disabled={isSaving}
              >
                {isSaving ? "Saving..." : "Change Password"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

export default SettingsPage;
