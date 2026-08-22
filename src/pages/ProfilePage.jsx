import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout";
import { authAPI } from "../services/api";
import { useMemSpace } from "../context/MemSpaceContext";
import { Loader2, User, Mail, Calendar, BookOpen, LogOut, Trash2, Camera, Check, X, Upload, MapPin, Image as ImageIcon, Edit3, Plus, Eye, EyeOff } from "lucide-react";
import Toast from "../components/common/Toast";

function ProfilePage() {
  const navigate = useNavigate();
  const { resolvedActiveMemSpaceId, setActiveMemSpaceId } = useMemSpace();
  const [userProfile, setUserProfile] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [statistics, setStatistics] = useState({
    totalMemories: 0,
    totalMediaFiles: 0,
    totalPlaces: 0,
    totalPeople: 0,
    firstMemoryDate: null,
    latestMemoryDate: null,
  });
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState("");
  
  // New data states
  const [recentMemories, setRecentMemories] = useState([]);
  const [recentMemoriesLoading, setRecentMemoriesLoading] = useState(true);
  const [memSpaceOverview, setMemSpaceOverview] = useState([]);
  const [memSpaceOverviewLoading, setMemSpaceOverviewLoading] = useState(true);

  // Edit modals state
  const [showNameEdit, setShowNameEdit] = useState(false);
  const [showEmailEdit, setShowEmailEdit] = useState(false);
  const [showAvatarEdit, setShowAvatarEdit] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);

  // Form state
  const [nameValue, setNameValue] = useState("");
  const [emailValue, setEmailValue] = useState("");
  const [emailCurrentPassword, setEmailCurrentPassword] = useState("");
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [showEmailPassword, setShowEmailPassword] = useState(false);

  useEffect(() => {
    async function loadProfile() {
      try {
        const data = await authAPI.getProfile();
        if (data && data.user) {
          setUserProfile(data.user);
          setNameValue(data.user.name || "");
          setEmailValue(data.user.email || "");
          setEmailCurrentPassword("");
          setAvatarPreview(data.user.profilePicture || "");
          setAvatarFile(null);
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

  // Handle escape key for closing modals
  const handleCancelEdit = useCallback((setShowEdit, resetValues = () => {}) => {
    return () => {
      setShowEdit(false);
      resetValues();
      // Reset form values to current user profile values
      setNameValue(userProfile?.name || "");
      setEmailValue(userProfile?.email || "");
      setEmailCurrentPassword("");
      setAvatarPreview(userProfile?.profilePicture || "");
      setAvatarFile(null);
      setShowEmailPassword(false);
    };
  }, [userProfile?.name, userProfile?.email, userProfile?.profilePicture]);

  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        if (showDeleteConfirm) setShowDeleteConfirm(false);
        if (showNameEdit) handleCancelEdit(setShowNameEdit)();
        if (showEmailEdit) handleCancelEdit(setShowEmailEdit)();
        if (showAvatarEdit) handleCancelEdit(setShowAvatarEdit)();
        if (showEditProfile) handleCancelEdit(setShowEditProfile)();
      }
    };

    if (showDeleteConfirm || showNameEdit || showEmailEdit || 
        showAvatarEdit || showEditProfile) {
      document.addEventListener('keydown', handleEscape);
      return () => document.removeEventListener('keydown', handleEscape);
    }
  }, [showDeleteConfirm, showNameEdit, showEmailEdit, 
      showAvatarEdit, showEditProfile, handleCancelEdit]);

  useEffect(() => {
    async function loadStatistics() {
      if (!userProfile) return;
      
      setStatsLoading(true);
      setStatsError("");
      try {
        const stats = await authAPI.getStatistics(resolvedActiveMemSpaceId);
        setStatistics({
          totalMemories: Number(stats?.totalMemories) || 0,
          totalMediaFiles: Number(stats?.totalMediaFiles) || 0,
          totalPlaces: Number(stats?.totalPlaces) || 0,
          totalPeople: Number(stats?.totalPeople) || 0,
          firstMemoryDate: stats?.firstMemoryDate || null,
          latestMemoryDate: stats?.latestMemoryDate || null,
        });
      } catch (err) {
        setStatsError("Failed to load statistics");
        console.error("Statistics load error:", err);
        // Set default values on error to prevent UI breakage
        setStatistics({
          totalMemories: 0,
          totalMediaFiles: 0,
          totalPlaces: 0,
          totalPeople: 0,
          firstMemoryDate: null,
          latestMemoryDate: null,
        });
      } finally {
        setStatsLoading(false);
      }
    }
    loadStatistics();
  }, [userProfile, resolvedActiveMemSpaceId]);

  useEffect(() => {
    async function loadRecentMemories() {
      if (!userProfile) return;
      
      setRecentMemoriesLoading(true);
      try {
        const memories = await authAPI.getRecentMemories(resolvedActiveMemSpaceId, 5);
        setRecentMemories(memories || []);
      } catch (err) {
        console.error("Recent memories load error:", err);
        setRecentMemories([]); // Empty array on error to prevent UI breakage
      } finally {
        setRecentMemoriesLoading(false);
      }
    }
    loadRecentMemories();
  }, [userProfile, resolvedActiveMemSpaceId]);

  useEffect(() => {
    async function loadMemSpaceOverview() {
      if (!userProfile) return;
      
      setMemSpaceOverviewLoading(true);
      try {
        const overview = await authAPI.getMemSpaceOverview();
        setMemSpaceOverview(overview || []);
      } catch (err) {
        console.error("MemSpace overview load error:", err);
        setMemSpaceOverview([]); // Empty array on error to prevent UI breakage
      } finally {
        setMemSpaceOverviewLoading(false);
      }
    }
    loadMemSpaceOverview();
  }, [userProfile]);

  function handleLogout() {
    authAPI.logout();
    setToast({ message: "Logged out successfully!", type: "success" });
    // Navigate immediately after logout to prevent access to protected routes
    navigate("/login");
  }

  async function handleDeleteAccount() {
    try {
      await authAPI.deleteAccount();
      setToast({ message: "Your account has been deleted.", type: "success" });
      setShowDeleteConfirm(false);
      authAPI.logout();
      setTimeout(() => navigate("/"), 1500);
    } catch (err) {
      setToast({ message: err.message || "Failed to delete account.", type: "error" });
    }
  }

  const userInitials = userProfile?.name
    ? userProfile.name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2)
    : "MW";

  const joinedDate = userProfile?.createdAt
    ? new Date(userProfile.createdAt).toLocaleDateString("en-US", { 
        month: "long", 
        day: "numeric", 
        year: "numeric" 
      })
    : "N/A";

  // Helper to format memory dates
  const formatMemoryDate = (date) => {
    if (!date) return "Unknown date";
    return new Date(date).toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric"
    });
  };

  // Helper to handle MemSpace switching
  const handleMemSpaceClick = (memSpaceId) => {
    setActiveMemSpaceId(memSpaceId);
    setToast({ message: "Switched to selected MemSpace", type: "success" });
  };

  // Helper to handle memory navigation
  const handleMemoryClick = (memoryId) => {
    navigate(`/memories/${memoryId}`);
  };

  // Edit handlers
  const handleNameSave = async () => {
    if (!nameValue.trim()) {
      setToast({ message: "Name cannot be empty", type: "error" });
      return;
    }

    setIsSaving(true);
    try {
      const result = await authAPI.updateProfile({ name: nameValue.trim() });
      if (result.user) {
        setUserProfile(result.user);
        setShowNameEdit(false);
        setToast({ message: "Name updated successfully", type: "success" });
      }
    } catch (err) {
      setToast({ message: err.message || "Failed to update name", type: "error" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleEmailSave = async () => {
    const nextEmail = emailValue.trim().toLowerCase();

    if (!nextEmail) {
      setToast({ message: "Email cannot be empty", type: "error" });
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(nextEmail)) {
      setToast({ message: "Please enter a valid email address", type: "error" });
      return;
    }

    if (nextEmail === String(userProfile?.email || "").toLowerCase()) {
      setToast({ message: "No email changes were made", type: "info" });
      setShowEmailEdit(false);
      setEmailCurrentPassword("");
      return;
    }

    const hasPasswordAuth = Array.isArray(userProfile?.authProviders)
      ? userProfile.authProviders.includes("password")
      : true;

    if (hasPasswordAuth && !emailCurrentPassword) {
      setToast({ message: "Current password is required to change your email", type: "error" });
      return;
    }

    setIsSaving(true);
    try {
      const result = await authAPI.updateProfile({
        email: nextEmail,
        ...(hasPasswordAuth ? { currentPassword: emailCurrentPassword } : {}),
      });

      if (result.user) {
        setUserProfile(result.user);
        setEmailValue(result.user.email || nextEmail);
        setEmailCurrentPassword("");
        setShowEmailEdit(false);
        setToast({ message: "Email updated successfully", type: "success" });
      }
    } catch (err) {
      setEmailCurrentPassword("");
      setToast({ message: err.message || "Failed to update email", type: "error" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleAvatarSave = async () => {
    setIsSaving(true);
    try {
      // If there's a new file to upload, upload it first
      if (avatarFile) {
        const result = await authAPI.uploadAvatar(avatarFile);
        if (result.user) {
          setUserProfile(result.user);
          setShowAvatarEdit(false);
          setAvatarFile(null);
          setToast({ message: "Avatar updated successfully", type: "success" });
        }
      } else if (avatarPreview === "") {
        // Remove avatar
        const result = await authAPI.updateAvatar("");
        if (result.user) {
          setUserProfile(result.user);
          setShowAvatarEdit(false);
          setToast({ message: "Avatar removed successfully", type: "success" });
        }
      } else {
        // Keep existing avatar
        setShowAvatarEdit(false);
        setToast({ message: "No changes made", type: "info" });
      }
    } catch (err) {
      setToast({ message: err.message || "Failed to update avatar", type: "error" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleAvatarUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Validate file type
    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!allowedTypes.includes(file.type)) {
      setToast({ message: "Please select a JPG, PNG, WEBP, or GIF image", type: "error" });
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setToast({ message: "File size must be less than 5MB", type: "error" });
      return;
    }

    setAvatarFile(file);
    
    const reader = new FileReader();
    reader.onloadend = () => {
      setAvatarPreview(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = () => {
    setAvatarPreview("");
    setAvatarFile(null);
  };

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
        <div className="profile-header-card" style={{ padding: "20px" }}>
          <div className="profile-avatar-area">
            <div className="profile-avatar-xl" style={{ width: "64px", height: "64px", fontSize: "1.4rem" }}>
              {userProfile.profilePicture ? (
                <img 
                  src={userProfile.profilePicture} 
                  alt="Profile" 
                  style={{ 
                    width: "100%", 
                    height: "100%", 
                    borderRadius: "50%", 
                    objectFit: "cover" 
                  }} 
                />
              ) : (
                userInitials
              )}
            </div>
            <button 
              className="profile-avatar-change-btn" 
              aria-label="Change avatar"
              onClick={() => {
                setAvatarPreview(userProfile.profilePicture || "");
                setShowAvatarEdit(true);
              }}
            >
              <Camera size={12} strokeWidth={2} />
            </button>
          </div>
          <div className="profile-header-info">
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" }}>
              <h2 className="profile-display-name" style={{ fontSize: "1.4rem" }}>{userProfile.name}</h2>
              <button 
                className="secondary-button compact"
                onClick={() => setShowEditProfile(true)}
                style={{ 
                  padding: "4px 8px", 
                  fontSize: "0.75rem",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px"
                }}
              >
                <Edit3 size={11} strokeWidth={2} /> Edit Profile
              </button>
            </div>
            {userProfile.username && (
              <p className="profile-display-username" style={{ marginBottom: "2px" }}>@{userProfile.username}</p>
            )}
            <p className="profile-display-email" style={{ marginBottom: "8px" }}>{userProfile.email}</p>
            <div className="profile-header-badges">
              <span className="profile-header-badge">
                <Calendar size={11} strokeWidth={2} /> Joined {joinedDate}
              </span>
              <span className="profile-header-badge">
                <BookOpen size={11} strokeWidth={2} /> Memory Keeper
              </span>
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
                  <button 
                    className="profile-info-edit-btn" 
                    onClick={() => {
                      setNameValue(userProfile.name || "");
                      setShowNameEdit(true);
                    }}
                    style={{
                      background: "var(--bg-tertiary)",
                      color: "var(--text-primary)",
                      border: "1px solid var(--border-color)"
                    }}
                  >
                    Edit
                  </button>
                </div>
                {userProfile.username && (
                  <div className="profile-info-row">
                    <div className="profile-info-icon"><User size={16} strokeWidth={2} /></div>
                    <div className="profile-info-content">
                      <span className="profile-info-label">Username</span>
                      <span className="profile-info-value">@{userProfile.username}</span>
                    </div>
                  </div>
                )}
                <div className="profile-info-row">
                  <div className="profile-info-icon"><Mail size={16} strokeWidth={2} /></div>
                  <div className="profile-info-content">
                    <span className="profile-info-label">Email Address</span>
                    <span className="profile-info-value">{userProfile.email}</span>
                  </div>
                  <button 
                    className="profile-info-edit-btn"
                    onClick={() => {
                      setEmailValue(userProfile.email || "");
                      setEmailCurrentPassword("");
                      setShowEmailEdit(true);
                    }}
                    style={{
                      background: "var(--bg-tertiary)",
                      color: "var(--text-primary)",
                      border: "1px solid var(--border-color)"
                    }}
                  >
                    Edit
                  </button>
                </div>
                <div className="profile-info-row">
                  <div className="profile-info-icon"><Calendar size={16} strokeWidth={2} /></div>
                  <div className="profile-info-content">
                    <span className="profile-info-label">Joined Date</span>
                    <span className="profile-info-value">{joinedDate}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* MemSpace Overview */}
            <div className="profile-section-card">
              <div className="profile-section-header">
                <span className="profile-section-label">Your MemSpaces</span>
              </div>
              {memSpaceOverviewLoading ? (
                <div style={{ padding: "20px", textAlign: "center", color: "var(--text-muted)" }}>
                  Loading MemSpaces...
                </div>
              ) : memSpaceOverview.length === 0 ? (
                <div style={{ padding: "20px", textAlign: "center" }}>
                  <div style={{ fontSize: "2rem", marginBottom: "8px" }}>📁</div>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                    No additional MemSpaces available.
                  </p>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {memSpaceOverview.map((memSpace) => (
                    <div
                      key={memSpace._id}
                      onClick={() => handleMemSpaceClick(memSpace._id)}
                      style={{
                        padding: "12px",
                        borderRadius: "8px",
                        background: memSpace._id === resolvedActiveMemSpaceId 
                          ? "var(--accent-color-light)" 
                          : "var(--bg-secondary)",
                        border: memSpace._id === resolvedActiveMemSpaceId 
                          ? "1px solid var(--accent-color)" 
                          : "1px solid var(--border-color)",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                        transition: "all 0.2s ease"
                      }}
                      onMouseEnter={(e) => {
                        if (memSpace._id !== resolvedActiveMemSpaceId) {
                          e.currentTarget.style.borderColor = "var(--accent-color)";
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (memSpace._id !== resolvedActiveMemSpaceId) {
                          e.currentTarget.style.borderColor = "var(--border-color)";
                        }
                      }}
                    >
                      <div style={{
                        width: "40px",
                        height: "40px",
                        borderRadius: "8px",
                        background: "var(--bg-tertiary)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "1.2rem",
                        flexShrink: 0
                      }}>
                        {memSpace.icon || "📁"}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ 
                          fontWeight: "500", 
                          fontSize: "0.9rem",
                          color: "var(--text-primary)",
                          marginBottom: "2px",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap"
                        }}>
                          {memSpace.name}
                        </div>
                        <div style={{ 
                          fontSize: "0.8rem",
                          color: "var(--text-muted)"
                        }}>
                          {memSpace.memoryCount} {memSpace.memoryCount === 1 ? 'memory' : 'memories'}
                        </div>
                      </div>
                      {memSpace._id === resolvedActiveMemSpaceId && (
                        <Check size={16} strokeWidth={2} style={{ color: "var(--accent-color)" }} />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

          {/* RIGHT COLUMN */}
          <div className="profile-sections-col">

            {/* Memory Journey */}
            <div className="profile-section-card">
              <div className="profile-section-header">
                <span className="profile-section-label">Your Memory Journey</span>
              </div>
              {statsLoading ? (
                <div style={{ padding: "20px", textAlign: "center", color: "var(--text-muted)" }}>
                  Loading your journey...
                </div>
              ) : statistics.totalMemories === 0 ? (
                <div style={{ padding: "20px", textAlign: "center" }}>
                  <div style={{ fontSize: "2rem", marginBottom: "8px" }}>🌱</div>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                    Your memory journey starts here.
                  </p>
                </div>
              ) : (
                <div>
                  <div className="profile-stats-grid">
                    <div 
                      className="profile-stat-item"
                      style={{ cursor: "pointer", transition: "all 0.2s ease" }}
                      onClick={() => navigate("/memories")}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = "var(--accent-border)";
                        e.currentTarget.style.background = "var(--accent-transparent)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = "var(--border-color-subtle)";
                        e.currentTarget.style.background = "var(--bg-tertiary)";
                      }}
                    >
                      <span className="profile-stat-value">{statistics.totalMemories}</span>
                      <span className="profile-stat-label">Memories</span>
                    </div>
                    <div 
                      className="profile-stat-item"
                      style={{ cursor: "pointer", transition: "all 0.2s ease" }}
                      onClick={() => navigate("/memories")}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = "var(--accent-border)";
                        e.currentTarget.style.background = "var(--accent-transparent)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = "var(--border-color-subtle)";
                        e.currentTarget.style.background = "var(--bg-tertiary)";
                      }}
                    >
                      <span className="profile-stat-value">{statistics.totalMediaFiles}</span>
                      <span className="profile-stat-label">Media</span>
                    </div>
                    <div 
                      className="profile-stat-item"
                      style={{ cursor: "pointer", transition: "all 0.2s ease" }}
                      onClick={() => navigate("/places")}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = "var(--accent-border)";
                        e.currentTarget.style.background = "var(--accent-transparent)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = "var(--border-color-subtle)";
                        e.currentTarget.style.background = "var(--bg-tertiary)";
                      }}
                    >
                      <span className="profile-stat-value">{statistics.totalPlaces}</span>
                      <span className="profile-stat-label">Places</span>
                    </div>
                    <div 
                      className="profile-stat-item"
                      style={{ cursor: "pointer", transition: "all 0.2s ease" }}
                      onClick={() => navigate("/people")}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = "var(--accent-border)";
                        e.currentTarget.style.background = "var(--accent-transparent)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = "var(--border-color-subtle)";
                        e.currentTarget.style.background = "var(--bg-tertiary)";
                      }}
                    >
                      <span className="profile-stat-value">{statistics.totalPeople}</span>
                      <span className="profile-stat-label">People</span>
                    </div>
                  </div>
                  <div style={{ 
                    marginTop: "16px", 
                    paddingTop: "16px", 
                    borderTop: "1px solid var(--border-color)" 
                  }}>
                    <div style={{ marginBottom: "12px" }}>
                      <span style={{ 
                        fontSize: "0.75rem", 
                        color: "var(--text-muted)", 
                        textTransform: "uppercase", 
                        letterSpacing: "0.5px",
                        fontWeight: "600"
                      }}>
                        First memory
                      </span>
                      <div style={{ 
                        fontSize: "0.9rem", 
                        color: "var(--text-primary)",
                        marginTop: "4px",
                        fontWeight: "500"
                      }}>
                        {formatMemoryDate(statistics.firstMemoryDate)}
                      </div>
                    </div>
                    <div>
                      <span style={{ 
                        fontSize: "0.75rem", 
                        color: "var(--text-muted)", 
                        textTransform: "uppercase", 
                        letterSpacing: "0.5px",
                        fontWeight: "600"
                      }}>
                        Latest memory
                      </span>
                      <div style={{ 
                        fontSize: "0.9rem", 
                        color: "var(--text-primary)",
                        marginTop: "4px",
                        fontWeight: "500"
                      }}>
                        {formatMemoryDate(statistics.latestMemoryDate)}
                      </div>
                    </div>
                  </div>
                </div>
              )}
              {statsError && (
                <div style={{ 
                  marginTop: "12px", 
                  fontSize: "0.8rem", 
                  color: "#ef4444",
                  textAlign: "center" 
                }}>
                  {statsError}
                </div>
              )}
            </div>

            {/* Recent Memories */}
            <div className="profile-section-card">
              <div className="profile-section-header">
                <span className="profile-section-label">Recent Memories</span>
              </div>
              {recentMemoriesLoading ? (
                <div style={{ padding: "20px", textAlign: "center", color: "var(--text-muted)" }}>
                  Loading recent memories...
                </div>
              ) : recentMemories.length === 0 ? (
                <div style={{ padding: "20px", textAlign: "center" }}>
                  <div style={{ fontSize: "2rem", marginBottom: "8px" }}>📸</div>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", marginBottom: "12px" }}>
                    No memories yet
                  </p>
                  <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", marginBottom: "16px" }}>
                    Start preserving your first moment.
                  </p>
                  <button 
                    className="primary-button compact"
                    onClick={() => navigate("/memories")}
                    style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                  >
                    <Plus size={14} strokeWidth={2} /> Add Memory
                  </button>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  {recentMemories.length > 0 ? (
                    recentMemories.map((memory) => (
                      <div
                        key={memory._id}
                        className="profile-memory-item"
                        onClick={() => handleMemoryClick(memory._id)}
                        style={{ 
                          cursor: "pointer",
                          padding: "6px 10px",
                          borderRadius: "8px",
                          background: "var(--bg-secondary)",
                          border: "1px solid var(--border-color)",
                          display: "flex",
                          gap: "10px",
                          alignItems: "center",
                          height: "56px",
                          transition: "all 0.2s ease",
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.borderColor = "var(--accent-color)";
                          e.currentTarget.style.transform = "translateY(-1px)";
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.borderColor = "var(--border-color)";
                          e.currentTarget.style.transform = "translateY(0)";
                        }}
                      >
                        <div style={{
                          width: "36px",
                          height: "36px",
                          borderRadius: "6px",
                          background: memory.coverImage 
                            ? `url(${memory.coverImage}) center/cover` 
                            : "linear-gradient(135deg, var(--accent-color-light), var(--accent-color))",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "white",
                          fontSize: "1rem",
                          flexShrink: 0
                        }}>
                          {!memory.coverImage && <ImageIcon size={16} strokeWidth={2} />}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ 
                            fontWeight: "500", 
                            fontSize: "0.85rem",
                            color: "var(--text-primary)",
                            marginBottom: "1px",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap"
                          }}>
                            {memory.title}
                          </div>
                          <div style={{ 
                            display: "flex", 
                            alignItems: "center", 
                            gap: "8px",
                            fontSize: "0.75rem",
                            color: "var(--text-muted)"
                          }}>
                            {memory.location && (
                              <span style={{ display: "flex", alignItems: "center", gap: "3px" }}>
                                <MapPin size={10} strokeWidth={2} />
                                {memory.location}
                              </span>
                            )}
                            {memory.mediaCount > 0 && (
                              <span style={{ display: "flex", alignItems: "center", gap: "3px" }}>
                                <ImageIcon size={10} strokeWidth={2} />
                                {memory.mediaCount}
                              </span>
                            )}
                            <span>{formatMemoryDate(memory.createdAt)}</span>
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div style={{ padding: "20px", textAlign: "center" }}>
                      <div style={{ fontSize: "2rem", marginBottom: "8px" }}>📸</div>
                      <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", marginBottom: "12px" }}>
                        No memories yet
                      </p>
                      <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", marginBottom: "16px" }}>
                        Start preserving your first moment.
                      </p>
                      <button 
                        className="primary-button compact"
                        onClick={() => navigate("/memories")}
                        style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                      >
                        <Plus size={14} strokeWidth={2} /> Add Memory
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Account Actions - Full Width Horizontal */}
        <div className="profile-section-card">
          <div className="profile-section-header">
            <span className="profile-section-label">Account Actions</span>
          </div>
          <div className="profile-action-rows" style={{ flexDirection: "row", gap: "20px", alignItems: "stretch", flexWrap: "wrap" }}>
            <div className="profile-action-row" style={{ flex: "1 1 300px" }}>
              <div className="profile-action-info">
                <span className="profile-action-name">Sign Out</span>
                <span className="profile-action-desc">End your current session securely</span>
              </div>
              <button 
                className="secondary-button compact" 
                onClick={handleLogout}
                style={{ background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", whiteSpace: "nowrap" }}
              >
                <LogOut size={14} strokeWidth={2} /> Log Out
              </button>
            </div>
            <div className="profile-action-row danger" style={{ flex: "1 1 300px" }}>
              <div className="profile-action-info">
                <span className="profile-action-name danger">Delete Account</span>
                <span className="profile-action-desc">Permanently remove all data and credentials</span>
              </div>
              <button
                className="primary-button compact"
                style={{ background: "linear-gradient(135deg, #ef4444, #b91c1c)", borderColor: "rgba(239,68,68,0.2)", whiteSpace: "nowrap" }}
                onClick={() => setShowDeleteConfirm(true)}
              >
                <Trash2 size={14} strokeWidth={2} /> Delete
              </button>
            </div>
          </div>
        </div>

      </div>

      {/* DELETE CONFIRMATION DIALOG */}
      {showDeleteConfirm && (
        <div 
          className="search-modal-backdrop" 
          onClick={() => setShowDeleteConfirm(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
        >
          <div 
            className="add-memory-modal" 
            onClick={(e) => e.stopPropagation()} 
            style={{ maxWidth: "440px" }}
            role="document"
          >
            <div className="modal-header">
              <h2 id="delete-account-title" style={{ color: "#ef4444" }}>Delete Account?</h2>
              <button 
                className="toast-close" 
                onClick={() => setShowDeleteConfirm(false)}
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>
            <div style={{ margin: "16px 0 24px 0" }}>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: "1.5" }}>
                This action is <strong>irreversible</strong>. Your credentials, memories index, and all associated data will be permanently removed from MemoryWeaver.
              </p>
              <div style={{ marginTop: "16px" }}>
                <label 
                  htmlFor="delete-confirmation"
                  style={{ display: "block", marginBottom: "8px", fontSize: "0.85rem", color: "var(--text-secondary)" }}
                >
                  Type <strong>DELETE</strong> to confirm
                </label>
                <input
                  type="text"
                  id="delete-confirmation"
                  placeholder="DELETE"
                  style={{
                    width: "100%",
                    padding: "12px",
                    borderRadius: "8px",
                    border: "1px solid var(--border-color)",
                    background: "var(--bg-secondary)",
                    color: "var(--text-primary)",
                    fontSize: "0.95rem",
                    textTransform: "uppercase",
                  }}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setShowDeleteConfirm(false);
                    }
                  }}
                />
              </div>
            </div>
            <div className="modal-actions">
              <button 
                className="secondary-button compact" 
                onClick={() => setShowDeleteConfirm(false)}
              >
                Cancel
              </button>
              <button
                className="primary-button compact"
                onClick={() => {
                  const confirmation = document.getElementById('delete-confirmation').value;
                  if (confirmation === 'DELETE') {
                    handleDeleteAccount();
                  } else {
                    setToast({ message: "Please type DELETE to confirm", type: "error" });
                  }
                }}
                style={{ background: "linear-gradient(135deg, #ef4444, #b91c1c)", borderColor: "rgba(239,68,68,0.2)" }}
              >
                Delete Account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NAME EDIT MODAL */}
      {showNameEdit && (
        <div 
          className="search-modal-backdrop" 
          onClick={handleCancelEdit(setShowNameEdit)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-name-title"
        >
          <div 
            className="add-memory-modal" 
            onClick={(e) => e.stopPropagation()} 
            style={{ maxWidth: "440px" }}
            role="document"
          >
            <div className="modal-header">
              <h2 id="edit-name-title">Edit Full Name</h2>
              <button 
                className="toast-close" 
                onClick={handleCancelEdit(setShowNameEdit)}
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>
            <div style={{ margin: "16px 0 24px 0" }}>
              <label 
                htmlFor="edit-name-input"
                style={{ display: "block", marginBottom: "8px", fontSize: "0.9rem", color: "var(--text-secondary)" }}
              >
                Full Name
              </label>
              <input
                id="edit-name-input"
                type="text"
                value={nameValue}
                onChange={(e) => setNameValue(e.target.value)}
                placeholder="Enter your full name"
                style={{
                  width: "100%",
                  padding: "12px",
                  borderRadius: "8px",
                  border: "1px solid var(--border-color)",
                  background: "var(--bg-secondary)",
                  color: "var(--text-primary)",
                  fontSize: "0.95rem",
                }}
                autoFocus
              />
            </div>
            <div className="modal-actions">
              <button 
                className="secondary-button compact" 
                onClick={handleCancelEdit(setShowNameEdit)}
                disabled={isSaving}
              >
                Cancel
              </button>
              <button
                className="primary-button compact"
                onClick={handleNameSave}
                disabled={isSaving}
              >
                {isSaving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EMAIL EDIT MODAL */}
      {showEmailEdit && (
        <div 
          className="search-modal-backdrop" 
          onClick={handleCancelEdit(setShowEmailEdit)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-email-title"
        >
          <div 
            className="add-memory-modal" 
            onClick={(e) => e.stopPropagation()} 
            style={{ maxWidth: "440px" }}
            role="document"
          >
            <div className="modal-header">
              <h2 id="edit-email-title">Edit Email Address</h2>
              <button 
                className="toast-close" 
                onClick={handleCancelEdit(setShowEmailEdit)}
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>
            <div style={{ margin: "16px 0 24px 0" }}>
              <label style={{ display: "block", marginBottom: "8px", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                Email Address
              </label>
              <input
                type="email"
                value={emailValue}
                onChange={(e) => setEmailValue(e.target.value)}
                placeholder="Enter your email address"
                style={{
                  width: "100%",
                  padding: "12px",
                  borderRadius: "8px",
                  border: "1px solid var(--border-color)",
                  background: "var(--bg-secondary)",
                  color: "var(--text-primary)",
                  fontSize: "0.95rem",
                }}
                autoFocus
              />
              {(userProfile.authProviders || []).includes("password") && (
                <div style={{ marginTop: "16px" }}>
                  <label style={{ display: "block", marginBottom: "8px", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                    Current Password
                  </label>
                  <div style={{ position: "relative" }}>
                    <input
                      type={showEmailPassword ? "text" : "password"}
                      value={emailCurrentPassword}
                      onChange={(e) => setEmailCurrentPassword(e.target.value)}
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
                      onClick={() => setShowEmailPassword(!showEmailPassword)}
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
                      {showEmailPassword ? <EyeOff size={18} strokeWidth={2} /> : <Eye size={18} strokeWidth={2} />}
                    </button>
                  </div>
                </div>
              )}
              <p style={{ marginTop: "12px", fontSize: "0.8rem", color: "var(--text-muted)", lineHeight: "1.4" }}>
                Changing your email will update your login credentials. A password is required to verify your identity.
              </p>
            </div>
            <div className="modal-actions">
              <button 
                className="secondary-button compact" 
                onClick={handleCancelEdit(setShowEmailEdit)}
                disabled={isSaving}
              >
                Cancel
              </button>
              <button
                className="primary-button compact"
                onClick={handleEmailSave}
                disabled={isSaving}
              >
                {isSaving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT PROFILE MODAL */}
      {showEditProfile && (
        <div 
          className="search-modal-backdrop" 
          onClick={handleCancelEdit(setShowEditProfile)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-title"
        >
          <div 
            className="add-memory-modal" 
            onClick={(e) => e.stopPropagation()} 
            style={{ maxWidth: "440px" }}
            role="document"
          >
            <div className="modal-header">
              <h2 id="edit-profile-title">Edit Profile</h2>
              <button 
                className="toast-close" 
                onClick={handleCancelEdit(setShowEditProfile)}
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>
            <div style={{ margin: "16px 0 24px 0" }}>
              <div style={{ marginBottom: "16px" }}>
                <label style={{ display: "block", marginBottom: "8px", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                  Full Name
                </label>
                <input
                  type="text"
                  value={nameValue}
                  onChange={(e) => setNameValue(e.target.value)}
                  placeholder="Enter your full name"
                  style={{
                    width: "100%",
                    padding: "12px",
                    borderRadius: "8px",
                    border: "1px solid var(--border-color)",
                    background: "var(--bg-secondary)",
                    color: "var(--text-primary)",
                    fontSize: "0.95rem",
                  }}
                />
              </div>
              <div style={{ marginBottom: "16px" }}>
                <label style={{ display: "block", marginBottom: "8px", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                  Email Address
                </label>
                <input
                  type="email"
                  value={emailValue}
                  onChange={(e) => setEmailValue(e.target.value)}
                  placeholder="Enter your email address"
                  style={{
                    width: "100%",
                    padding: "12px",
                    borderRadius: "8px",
                    border: "1px solid var(--border-color)",
                    background: "var(--bg-secondary)",
                    color: "var(--text-primary)",
                    fontSize: "0.95rem",
                  }}
                />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px", borderRadius: "8px", background: "var(--bg-secondary)" }}>
                <div style={{
                  width: "48px",
                  height: "48px",
                  borderRadius: "50%",
                  background: userProfile?.profilePicture 
                    ? `url(${userProfile.profilePicture}) center/cover` 
                    : "linear-gradient(135deg, var(--accent-color-light), var(--accent-color))",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "white",
                  fontSize: "1.2rem",
                  flexShrink: 0
                }}>
                  {!userProfile?.profilePicture && userInitials}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: "0.9rem", color: "var(--text-primary)", marginBottom: "2px" }}>
                    Profile Picture
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                    {userProfile?.profilePicture ? "Current avatar set" : "No avatar set"}
                  </div>
                </div>
                <button
                  className="secondary-button compact"
                  onClick={() => {
                    setAvatarPreview(userProfile?.profilePicture || "");
                    setShowAvatarEdit(true);
                  }}
                  style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                >
                  <Camera size={14} strokeWidth={2} /> Change
                </button>
              </div>
            </div>
            <div className="modal-actions">
              <button 
                className="secondary-button compact" 
                onClick={handleCancelEdit(setShowEditProfile)}
                disabled={isSaving}
              >
                Cancel
              </button>
              <button
                className="primary-button compact"
                onClick={async () => {
                  setIsSaving(true);
                  try {
                    if (nameValue.trim() !== userProfile?.name) {
                      await handleNameSave();
                    }
                    if (emailValue.trim() !== userProfile?.email) {
                      await handleEmailSave();
                    }
                    setShowEditProfile(false);
                    setToast({ message: "Profile updated successfully", type: "success" });
                  } catch (err) {
                    setToast({ message: err.message || "Failed to update profile", type: "error" });
                  } finally {
                    setIsSaving(false);
                  }
                }}
                disabled={isSaving}
              >
                {isSaving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AVATAR EDIT MODAL */}
      {showAvatarEdit && (
        <div 
          className="search-modal-backdrop" 
          onClick={handleCancelEdit(setShowAvatarEdit)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-avatar-title"
        >
          <div 
            className="add-memory-modal" 
            onClick={(e) => e.stopPropagation()} 
            style={{ maxWidth: "440px" }}
            role="document"
          >
            <div className="modal-header">
              <h2 id="change-avatar-title">Change Avatar</h2>
              <button 
                className="toast-close" 
                onClick={handleCancelEdit(setShowAvatarEdit)}
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>
            <div style={{ margin: "16px 0 24px 0" }}>
              <div style={{ display: "flex", justifyContent: "center", marginBottom: "16px" }}>
                <div style={{
                  width: "120px",
                  height: "120px",
                  borderRadius: "50%",
                  background: "var(--bg-secondary)",
                  border: "2px solid var(--border-color)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                }}>
                  {avatarPreview ? (
                    <img 
                      src={avatarPreview} 
                      alt="Preview" 
                      style={{ 
                        width: "100%", 
                        height: "100%", 
                        objectFit: "cover" 
                      }} 
                    />
                  ) : (
                    <span style={{ fontSize: "2rem", color: "var(--text-muted)" }}>
                      {userInitials}
                    </span>
                  )}
                </div>
              </div>
              <div style={{ display: "flex", gap: "8px", justifyContent: "center" }}>
                <input
                  type="file"
                  id="avatar-upload"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  style={{ display: "none" }}
                  aria-label="Upload avatar image"
                />
                <label
                  htmlFor="avatar-upload"
                  className="secondary-button compact"
                  style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "6px" }}
                >
                  <Upload size={14} strokeWidth={2} />
                  Upload Image
                </label>
                {(userProfile?.profilePicture || avatarPreview) && (
                  <button
                    className="secondary-button compact"
                    onClick={handleRemoveAvatar}
                    aria-label="Remove current avatar"
                    style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                  >
                    <X size={14} strokeWidth={2} />
                    Remove
                  </button>
                )}
              </div>
              <p style={{ marginTop: "12px", fontSize: "0.8rem", color: "var(--text-muted)", textAlign: "center" }}>
                Supported formats: JPG, PNG, GIF. Max size: 5MB
              </p>
            </div>
            <div className="modal-actions">
              <button 
                className="secondary-button compact" 
                onClick={handleCancelEdit(setShowAvatarEdit)}
                disabled={isSaving}
              >
                Cancel
              </button>
              <button
                className="primary-button compact"
                onClick={handleAvatarSave}
                disabled={isSaving}
              >
                {isSaving ? "Saving..." : "Save"}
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
