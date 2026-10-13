import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, Link, useLocation } from "react-router-dom";
import { ArrowLeft, Users, Image as ImageIcon, MapPin, Share2, MoreVertical, Copy, Check, UserPlus, AlertCircle, RefreshCw } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import Lightbox from "../components/common/Lightbox";
import AddMemoryModal from "../components/common/AddMemoryModal";
import FriendActionButton from "../components/common/FriendActionButton";
import { usersAPI, peopleAPI, memoriesAPI, friendsAPI } from "../services/api";
import { useMemSpace } from "../context/MemSpaceContext";
import { useToast } from "../context/ToastContext";
import { getDefaultAvatar } from "../utils/avatar";

const isMemoryForPerson = (memory, targetPerson) => {
  if (!memory || !targetPerson) return false;
  const mId = (memory.id || memory._id)?.toString();
  const personKey = (targetPerson.key || targetPerson.id || targetPerson._id)?.toString();
  const personName = (targetPerson.name || targetPerson.displayName || "").toLowerCase().trim();
  const sharedIds = new Set((targetPerson.sharedMemories || []).map((id) => id?.toString()));

  if (sharedIds.has(mId)) return true;
  if (Array.isArray(memory.peopleIds) && memory.peopleIds.some((pId) => {
    const pStr = pId?.toString();
    return pStr === personKey || pStr === targetPerson._id?.toString() || pStr?.toLowerCase() === personName;
  })) {
    return true;
  }
  return false;
};

function PersonDetailPage() {
  const { id, userId } = useParams();
  const location = useLocation();
  const { filterMemory, activeMemSpaceId } = useMemSpace();
  const { success, error: toastError } = useToast();

  const personId = id || userId; // Support both routing patterns

  const [profile, setProfile] = useState(null);
  const [person, setPerson] = useState(null);
  const [sharedMemories, setSharedMemories] = useState([]);
  const [activeTab, setActiveTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedMedia, setSelectedMedia] = useState(null);
  const [isUserProfile, setIsUserProfile] = useState(false);
  const [friendshipStatus, setFriendshipStatus] = useState("none");
  const [showActionsMenu, setShowActionsMenu] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const actionsMenuRef = useRef(null);

  const refreshUserProfile = useCallback(async () => {
    try {
      const userProfile = await usersAPI.getProfile(personId);
      setProfile(userProfile);
      setIsUserProfile(true);
      const fetchedFolders = userProfile.folders || [];
      const fetchedMemories = userProfile.memories || fetchedFolders;
      setSharedMemories(fetchedMemories);

      setPerson({
        id: userProfile.user._id || personId,
        name: userProfile.user.displayName || userProfile.user.name,
        username: userProfile.user.username,
        avatar: userProfile.user.profilePicture,
        bio: userProfile.user.bio,
        isFriend: userProfile.isFriend,
        folders: fetchedFolders,
        photosCount: userProfile.stats?.photosCount || 0,
        albumsCount: userProfile.stats?.foldersCount || fetchedFolders.length,
      });
    } catch {
      // Ignored
    }
  }, [personId]);

  useEffect(() => {
    const fetchPersonData = async () => {
      try {
        setLoading(true);
        setError(null);

        // Try to fetch as user profile first (from usersAPI)
        try {
          const userProfile = await usersAPI.getProfile(personId);
          setProfile(userProfile);
          setIsUserProfile(true);

          const fetchedFolders = userProfile.folders || [];
          const fetchedMemories = userProfile.memories || fetchedFolders;
          setSharedMemories(fetchedMemories);

          // Also set person data for consistent UI
          setPerson({
            id: userProfile.user._id || personId,
            name: userProfile.user.displayName || userProfile.user.name,
            username: userProfile.user.username,
            avatar: userProfile.user.profilePicture,
            bio: userProfile.user.bio,
            isFriend: userProfile.isFriend,
            folders: fetchedFolders,
            photosCount: userProfile.stats?.photosCount || 0,
            albumsCount: userProfile.stats?.foldersCount || fetchedFolders.length,
          });

          // Fetch friendship status
          try {
            const status = await friendsAPI.status(personId);
            setFriendshipStatus(status.status || "none");
          } catch (friendErr) {
            console.log("Could not fetch friendship status", friendErr);
          }
        } catch {
          // Fallback: try as person in memspace (from peopleAPI)
          let resolvedPerson = null;

          // First, use person data from navigation state if available for instant render
          const personDataFromState = location.state?.personData;
          if (personDataFromState) {
            resolvedPerson = {
              ...personDataFromState,
              id: personDataFromState.key || personDataFromState._id || personId,
              name: personDataFromState.name || personDataFromState.displayName,
              relation: personDataFromState.relation || "",
              username: personDataFromState.username ? `@${personDataFromState.username}` : "",
              avatar: personDataFromState.profilePicture || personDataFromState.avatar,
              bio: personDataFromState.bio || "",
              sharedMemories: personDataFromState.sharedMemories || [],
              sharedMemoriesCount: personDataFromState.sharedMemories?.length || personDataFromState.sharedMemoriesCount || 0,
              photosCount: personDataFromState.photosCount || personDataFromState.faceCount || 0,
              faceCount: personDataFromState.faceCount || 0,
              albumsCount: personDataFromState.albumsCount || 0,
              placesCount: personDataFromState.placesCount || 0,
            };
            setPerson(resolvedPerson);
          }

          // Authoritative fetch from peopleAPI
          try {
            const personData = await peopleAPI.get(personId, activeMemSpaceId);
            resolvedPerson = {
              ...personData,
              id: personData.key || personData._id || personId,
              name: personData.name || personData.displayName,
              relation: personData.relation || "",
              username: personData.username ? `@${personData.username}` : "",
              avatar: personData.profilePicture || personData.avatar,
              bio: personData.bio || "",
              sharedMemories: personData.sharedMemories || [],
              sharedMemoriesCount: personData.sharedMemories?.length || 0,
              photosCount: personData.photosCount || personData.faceCount || 0,
              faceCount: personData.faceCount || 0,
              albumsCount: personData.albumsCount || 0,
              placesCount: personData.placesCount || 0,
            };
            setPerson(resolvedPerson);
          } catch (apiErr) {
            if (!resolvedPerson) {
              console.error("API fetch failed, no state data available", apiErr);
              setPerson(null);
              setError(apiErr?.status === 404 ? "not-found" : (apiErr?.message || "Failed to load person"));
            }
          }

          // Fetch memories for memspace person using the resolved person record
          if (activeMemSpaceId && resolvedPerson) {
            try {
              const allMemories = await memoriesAPI.list(activeMemSpaceId);
              const normalizedMemories = (allMemories || []).map((m) => ({ ...m, id: m._id }));

              const filtered = normalizedMemories.filter((m) =>
                filterMemory(m) && isMemoryForPerson(m, resolvedPerson)
              );
              setSharedMemories(filtered);
            } catch (memErr) {
              console.error("Failed to fetch memories", memErr);
            }
          }
        }
      } catch (err) {
        console.error("Failed to fetch person details", err);
        setError(err?.status === 404 ? "not-found" : (err?.message || "Failed to load person details"));
      } finally {
        setLoading(false);
      }
    };
    fetchPersonData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personId, activeMemSpaceId, filterMemory, location.state]);

  // Close actions menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(event.target)) {
        setShowActionsMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleShare = () => {
    const personName = person?.name || profile?.user?.displayName || profile?.user?.name;
    if (navigator.share) {
      navigator.share({
        title: personName,
        text: `Check out ${personName}'s memories on MemoryWeaver`,
        url: window.location.href
      });
    } else {
      navigator.clipboard.writeText(window.location.href);
      success("Profile link copied to clipboard!");
    }
  };

  const handleCopyProfileLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setShowActionsMenu(false);
    success("Profile link copied to clipboard!");
  };

  const handleMemoryAdded = () => {
    // Refresh memories when a new memory is added
    if (activeMemSpaceId) {
      memoriesAPI.list(activeMemSpaceId).then(allMemories => {
        const normalizedMemories = (allMemories || []).map((m) => ({ ...m, id: m._id }));
        const filtered = normalizedMemories.filter((m) =>
          filterMemory(m) && isMemoryForPerson(m, person)
        );
        setSharedMemories(filtered);
      });
    }
    setActiveTab("memories");
  };

  const handleFavoriteToggle = async (favId) => {
    const found = sharedMemories.find((m) => m.id === favId);
    if (!found) return;
    try {
      await memoriesAPI.update(favId, { isFavorite: !found.favorite });
      // Refresh memories
      if (activeMemSpaceId) {
        const allMemories = await memoriesAPI.list(activeMemSpaceId);
        const normalizedMemories = (allMemories || []).map((m) => ({ ...m, id: m._id }));
        const filtered = normalizedMemories.filter((m) =>
          filterMemory(m) && isMemoryForPerson(m, person)
        );
        setSharedMemories(filtered);
      }
      success(found.favorite ? "Removed from favorites" : "Added to favorites");
    } catch {
      toastError("Failed to update favorite. Please try again.");
    }
  };

  if (loading) {
    return (
      <AppLayout title="Loading..." subtitle="USER PROFILE">
        <div style={{ textAlign: "center", padding: "50px", color: "var(--text-secondary)" }}>
          Loading profile...
        </div>
      </AppLayout>
    );
  }

  if (error && error !== "not-found") {
    return (
      <AppLayout title="Unable to Load Profile" subtitle="USER PROFILE">
        <div style={{ textAlign: "center", padding: "50px" }}>
          <AlertCircle size={32} style={{ color: "var(--color-danger, #ef4444)", margin: "0 auto 12px" }} />
          <h2 style={{ fontSize: "1.2rem", fontWeight: "600", marginBottom: "8px" }}>Unable to Load Profile</h2>
          <p style={{ color: "var(--text-secondary)", marginBottom: "20px" }}>
            {error}
          </p>
          <div style={{ display: "inline-flex", gap: "12px", justifyContent: "center" }}>
            <button onClick={() => window.location.reload()} className="secondary-button" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <RefreshCw size={15} /> Try Again
            </button>
            <Link to="/people" className="primary-button" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <ArrowLeft size={16} /> Back to People
            </Link>
          </div>
        </div>
      </AppLayout>
    );
  }

  if (error === "not-found" || (!profile && !person)) {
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

  // Use either profile.user or person for display
  const displayUser = profile?.user || person;
  const isFriend = profile?.isFriend || person?.isFriend || friendshipStatus === "accepted";
  const folders = profile?.folders || person?.folders || [];

  // Handle missing avatar
  const defaultAvatar = getDefaultAvatar(displayUser?.displayName || displayUser?.name || "User");
  const avatarSrc = displayUser?.avatar || displayUser?.profilePicture || defaultAvatar;

  // Get places from memories
  const places = [...new Set(sharedMemories.map(m => m.location).filter(Boolean))].slice(0, 5);

  // Calculate accurate photos count
  const totalPhotos =
    profile?.stats?.photosCount !== undefined
      ? profile.stats.photosCount
      : (displayUser?.photosCount != null && displayUser.photosCount > 0
          ? displayUser.photosCount
          : (displayUser?.faceCount != null && displayUser.faceCount > 0
              ? displayUser.faceCount
              : sharedMemories.reduce(
                  (sum, m) =>
                    sum +
                    (Array.isArray(m.media) && m.media.length > 0
                      ? m.media.length
                      : m.mediaCount || 0),
                  0
                )));

  return (
    <>
      <style>{`
        .person-profile-page {
          background: linear-gradient(135deg, rgba(168, 85, 247, 0.03) 0%, rgba(168, 85, 247, 0.01) 100%);
        }

        @media (max-width: 768px) {
          .profile-hero-flex {
            flex-direction: column;
            align-items: center;
            text-align: center;
          }

          .profile-hero-info {
            text-align: center;
            width: 100%;
          }

          .profile-stats-bar {
            justify-content: center;
          }

          .profile-actions {
            justify-content: center;
          }

          .memories-grid,
          .folders-grid {
            grid-template-columns: 1fr;
          }

          .profile-tabs {
            overflow-x: auto;
            -webkit-overflow-scrolling: touch;
          }
        }

        @media (max-width: 480px) {
          .person-profile-header {
            padding: 16px;
          }

          .profile-hero-avatar {
            width: 80px;
            height: 80px;
          }

          .profile-tabs button {
            padding: 10px 16px;
            font-size: 0.85rem;
          }
        }
      `}</style>
      <AppLayout title="Profile" subtitle="USER PROFILE">
        <div className="person-profile-page">
          {/* PROFILE HEADER */}
          <div className="person-profile-header" style={{
            marginBottom: "28px",
            background: "rgba(255, 255, 255, 0.04)",
            backdropFilter: "blur(10px)",
            borderRadius: "18px",
            padding: "24px 28px",
            border: "1px solid rgba(255, 255, 255, 0.08)"
          }}>
            <Link to="/people" className="back-link" style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              color: "var(--text-secondary)",
              textDecoration: "none",
              marginBottom: "18px",
              fontSize: "0.88rem",
              fontWeight: "500",
              transition: "color 0.15s ease",
            }}
            onMouseOver={(e) => { e.currentTarget.style.color = "var(--text-primary)"; }}
            onMouseOut={(e) => { e.currentTarget.style.color = "var(--text-secondary)"; }}
            >
              <ArrowLeft size={14} strokeWidth={2.5} />
              Back to People
            </Link>

            <div className="profile-hero-flex" style={{
              display: "flex",
              gap: "24px",
              alignItems: "flex-start",
              flexWrap: "wrap"
            }}>
              <img
                src={avatarSrc}
                alt={displayUser?.displayName || displayUser?.name}
                className="person-hero-avatar"
                style={{
                  width: "96px",
                  height: "96px",
                  borderRadius: "50%",
                  objectFit: "cover",
                  border: "3px solid rgba(168, 85, 247, 0.3)",
                  boxShadow: "0 4px 20px rgba(168, 85, 247, 0.2)",
                  flexShrink: 0,
                }}
                onError={(e) => {
                  if (e.target.src !== defaultAvatar) {
                    e.target.src = defaultAvatar;
                  }
                }}
              />

              <div className="profile-hero-info" style={{
                flex: 1,
                minWidth: "220px"
              }}>
                {/* Person Name - Strongest element */}
                <h1 style={{
                  fontFamily: "DM Serif Display, serif",
                  fontSize: "1.9rem",
                  margin: "0 0 4px",
                  color: "var(--text-primary)",
                  lineHeight: "1.25",
                  wordBreak: "break-word",
                }}>
                  {displayUser?.displayName || displayUser?.name}
                </h1>

                {/* Relationship / Identity - Secondary element */}
                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "12px" }}>
                  {displayUser?.relation && (
                    <span style={{
                      fontSize: "0.95rem",
                      color: "var(--accent-primary, #a855f7)",
                      fontWeight: "600",
                    }}>
                      {displayUser.relation}
                    </span>
                  )}
                  {displayUser?.username && (
                    <span className="relation-pill" style={{
                      display: "inline-flex",
                      alignItems: "center",
                      padding: "2px 10px",
                      background: "rgba(168, 85, 247, 0.15)",
                      borderRadius: "20px",
                      fontSize: "0.82rem",
                      color: "var(--accent-color, #a855f7)",
                      fontWeight: "500"
                    }}>
                      @{displayUser.username}
                    </span>
                  )}
                  {isFriend && (
                    <span className="relation-pill" style={{
                      display: "inline-flex",
                      alignItems: "center",
                      padding: "2px 10px",
                      background: "rgba(34, 197, 94, 0.15)",
                      borderRadius: "20px",
                      fontSize: "0.82rem",
                      color: "#22c55e",
                      fontWeight: "500"
                    }}>
                      <Check size={12} strokeWidth={2.5} style={{ marginRight: "4px" }} />
                      Friend
                    </span>
                  )}
                </div>

                {displayUser?.bio && (
                  <p style={{
                    color: "var(--text-secondary)",
                    margin: "0 0 14px",
                    fontSize: "0.92rem",
                    lineHeight: "1.5",
                    maxWidth: "580px",
                  }}>
                    {displayUser.bio}
                  </p>
                )}

                {/* Statistics - Distinct but not oversized */}
                <div className="profile-stats-bar" style={{
                  display: "flex",
                  gap: "22px",
                  marginBottom: "18px",
                  alignItems: "baseline",
                  flexWrap: "wrap"
                }}>
                  <div style={{ display: "flex", alignItems: "baseline", gap: "6px" }}>
                    <strong style={{ fontSize: "1.15rem", fontWeight: "700", color: "var(--text-primary)" }}>{sharedMemories.length}</strong>
                    <span style={{ color: "var(--text-secondary)", fontSize: "0.88rem" }}>{sharedMemories.length === 1 ? "Memory" : "Memories"}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: "6px" }}>
                    <strong style={{ fontSize: "1.15rem", fontWeight: "700", color: "var(--text-primary)" }}>{totalPhotos}</strong>
                    <span style={{ color: "var(--text-secondary)", fontSize: "0.88rem" }}>{totalPhotos === 1 ? "Photo" : "Photos"}</span>
                  </div>
                  {places.length > 0 && (
                    <div style={{ display: "flex", alignItems: "baseline", gap: "6px" }}>
                      <strong style={{ fontSize: "1.15rem", fontWeight: "700", color: "var(--text-primary)" }}>{places.length}</strong>
                      <span style={{ color: "var(--text-secondary)", fontSize: "0.88rem" }}>{places.length === 1 ? "Place" : "Places"}</span>
                    </div>
                  )}
                </div>

                {/* Actions row: Share Profile + Overflow menu */}
                <div className="profile-actions" style={{
                  display: "flex",
                  gap: "10px",
                  alignItems: "center",
                  flexWrap: "wrap"
                }}>
                  {isUserProfile && (
                    <FriendActionButton
                      userId={personId}
                      userName={displayUser?.displayName || displayUser?.name}
                      size="default"
                      showSelfBadge={false}
                      onStatusChange={(newStatus) => {
                        setFriendshipStatus(newStatus?.status || "none");
                        if (newStatus?.status === "accepted") {
                          refreshUserProfile();
                        }
                      }}
                    />
                  )}
                  <button
                    className="secondary-button compact"
                    onClick={handleShare}
                    style={{ padding: "8px 16px", display: "inline-flex", alignItems: "center", gap: "6px" }}
                  >
                    <Share2 size={14} strokeWidth={2} />
                    <span>Share Profile</span>
                  </button>
                  <div style={{ position: "relative" }} ref={actionsMenuRef}>
                    <button
                      className="secondary-button compact"
                      onClick={() => setShowActionsMenu(!showActionsMenu)}
                      style={{
                        padding: "8px 12px",
                        minWidth: "auto",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                      aria-label="More options"
                    >
                      <MoreVertical size={14} strokeWidth={2} />
                    </button>
                    {showActionsMenu && (
                      <div style={{
                        position: "absolute",
                        top: "100%",
                        right: 0,
                        marginTop: "8px",
                        background: "var(--bg-card)",
                        border: "1px solid var(--border-color)",
                        borderRadius: "8px",
                        boxShadow: "0 4px 20px rgba(0,0,0,0.3)",
                        zIndex: 100,
                        minWidth: "180px"
                      }}>
                        <button
                          onClick={handleCopyProfileLink}
                          style={{
                            width: "100%",
                            padding: "10px 16px",
                            background: "none",
                            border: "none",
                            color: "var(--text-primary)",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: "10px",
                            fontSize: "0.9rem",
                            textAlign: "left"
                          }}
                        >
                          <Copy size={14} strokeWidth={2} />
                          Copy profile link
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* PROFILE TABS */}
          <div className="profile-tabs" style={{
            display: "flex",
            gap: "8px",
            borderBottom: "1px solid var(--border-color)",
            marginBottom: "28px",
            overflowX: "auto"
          }}>
            {["overview", "memories", "folders"].map((tab) => {
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  className={`profile-tab ${isActive ? "active" : ""}`}
                  onClick={() => setActiveTab(tab)}
                  style={{
                    padding: "10px 20px",
                    background: "transparent",
                    border: "none",
                    borderBottom: isActive ? "2px solid var(--accent-primary, #a855f7)" : "2px solid transparent",
                    color: isActive ? "var(--accent-primary, #a855f7)" : "var(--text-secondary)",
                    cursor: "pointer",
                    fontSize: "0.95rem",
                    fontWeight: isActive ? "600" : "500",
                    textTransform: "capitalize",
                    whiteSpace: "nowrap",
                    transition: "color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease",
                    borderRadius: "6px 6px 0 0",
                  }}
                  onMouseOver={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.color = "var(--text-primary)";
                      e.currentTarget.style.background = "rgba(255, 255, 255, 0.04)";
                    }
                  }}
                  onMouseOut={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.color = "var(--text-secondary)";
                      e.currentTarget.style.background = "transparent";
                    }
                  }}
                >
                  {tab}
                </button>
              );
            })}
          </div>

      {/* TAB CONTENT */}
      {activeTab === "overview" && (
        <div className="overview-section">
          {/* Folders Section */}
          {folders.length > 0 && (
            <div className="overview-section-block" style={{ marginBottom: "40px" }}>
              <div style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "20px"
              }}>
                <h3 style={{
                  fontFamily: "DM Serif Display, serif",
                  fontSize: "1.4rem",
                  margin: 0,
                  color: "var(--text-primary)"
                }}>
                  Folders
                </h3>
                {folders.length > 3 && (
                  <button
                    className="secondary-button compact"
                    onClick={() => setActiveTab("folders")}
                    style={{ padding: "6px 12px", fontSize: "0.85rem" }}
                  >
                    View all
                  </button>
                )}
              </div>

              <div className="folders-grid" style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                gap: "20px"
              }}>
                {folders.slice(0, 3).map((folder) => (
                  <Link
                    key={folder.id}
                    to={`/memories/${folder.id}`}
                    className="folder-card"
                    style={{
                      display: "block",
                      textDecoration: "none",
                      color: "inherit",
                      background: "var(--bg-card)",
                      border: "1px solid var(--border-color)",
                      borderRadius: "12px",
                      overflow: "hidden",
                      transition: "all 0.2s ease",
                      cursor: "pointer"
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = "translateY(-4px)";
                      e.currentTarget.style.boxShadow = "0 8px 25px rgba(168, 85, 247, 0.15)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = "translateY(0)";
                      e.currentTarget.style.boxShadow = "none";
                    }}
                  >
                    {folder.coverImage ? (
                      <img
                        src={folder.coverImage}
                        alt={folder.title}
                        style={{
                          width: "100%",
                          height: "140px",
                          objectFit: "cover"
                        }}
                      />
                    ) : (
                      <div style={{
                        width: "100%",
                        height: "140px",
                        background: "linear-gradient(135deg, rgba(168, 85, 247, 0.1), rgba(168, 85, 247, 0.05))",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center"
                      }}>
                        <ImageIcon size={32} strokeWidth={1.5} style={{ color: "var(--accent-color)", opacity: 0.5 }} />
                      </div>
                    )}
                    <div style={{ padding: "16px" }}>
                      <h4 style={{
                        margin: "0 0 8px",
                        fontSize: "1rem",
                        fontWeight: "600",
                        color: "var(--text-primary)"
                      }}>
                        {folder.title}
                      </h4>
                      <div style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "12px",
                        fontSize: "0.85rem",
                        color: "var(--text-secondary)"
                      }}>
                        <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                          <ImageIcon size={14} strokeWidth={2} />
                          {folder.mediaCount || 0} items
                        </span>
                        {folder.dateFormatted && (
                          <span>Â· {folder.dateFormatted}</span>
                        )}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Recent Memories Section */}
          {sharedMemories.length > 0 ? (
            <div className="overview-section-block">
              <div style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "20px"
              }}>
                <h3 style={{
                  fontFamily: "DM Serif Display, serif",
                  fontSize: "1.4rem",
                  margin: 0,
                  color: "var(--text-primary)"
                }}>
                  Recent Memories
                </h3>
                {sharedMemories.length > 6 && (
                  <button
                    className="secondary-button compact"
                    onClick={() => setActiveTab("memories")}
                    style={{ padding: "6px 12px", fontSize: "0.85rem" }}
                  >
                    View all
                  </button>
                )}
              </div>

              <div className="memories-grid" style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                gap: "20px"
              }}>
                {sharedMemories.slice(0, 6).map((mem) => (
                  <MemoryCard
                    key={mem.id}
                    memory={mem}
                    onFavoriteToggle={handleFavoriteToggle}
                  />
                ))}
              </div>
            </div>
          ) : (
            /* Empty State for No Memories */
            <div className="empty-state" style={{
              textAlign: "center",
              padding: "60px 20px",
              background: "rgba(255, 255, 255, 0.02)",
              borderRadius: "16px",
              border: "1px dashed var(--border-color)"
            }}>
              <Users size={56} strokeWidth={1.5} style={{
                color: "var(--text-muted)",
                marginBottom: "16px",
                opacity: 0.6
              }} />
              <h3 style={{
                fontFamily: "DM Serif Display, serif",
                fontSize: "1.45rem",
                marginBottom: "10px",
                color: "var(--text-primary)"
              }}>
                No memories with {displayUser?.displayName || displayUser?.name || "this person"} yet
              </h3>
              <p style={{
                color: "var(--text-secondary)",
                marginBottom: "22px",
                fontSize: "0.95rem",
                maxWidth: "420px",
                margin: "0 auto 22px",
                lineHeight: "1.5"
              }}>
                Create a memory and add {displayUser?.displayName || displayUser?.name || "them"} to start building their shared timeline.
              </p>
              <button
                className="primary-button"
                onClick={() => setIsAddModalOpen(true)}
                style={{ padding: "10px 22px", display: "inline-flex", alignItems: "center", gap: "8px" }}
              >
                <UserPlus size={16} strokeWidth={2} />
                <span>Create Memory</span>
              </button>
            </div>
          )}

          {/* Connected Places (only if we have memories) */}
          {sharedMemories.length > 0 && places.length > 0 && (
            <div className="overview-section-block" style={{ marginTop: "40px" }}>
              <h3 style={{
                fontFamily: "DM Serif Display, serif",
                fontSize: "1.4rem",
                marginBottom: "20px",
                color: "var(--text-primary)"
              }}>
                Connected Places
              </h3>
              <div style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "12px"
              }}>
                {places.map((place, index) => (
                  <div key={index} style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "10px 18px",
                    background: "rgba(168, 85, 247, 0.1)",
                    borderRadius: "25px",
                    fontSize: "0.95rem",
                    color: "var(--text-primary)",
                    border: "1px solid rgba(168, 85, 247, 0.2)"
                  }}>
                    <MapPin size={16} strokeWidth={2} style={{ color: "var(--accent-color)" }} />
                    {place}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "memories" && (
        <div className="memories-tab-section">
          <div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "24px"
          }}>
            <h3 style={{
              fontFamily: "DM Serif Display, serif",
              fontSize: "1.4rem",
              margin: 0,
              color: "var(--text-primary)"
            }}>
              Memories with {displayUser?.displayName || displayUser?.name}
            </h3>
            <span style={{
              color: "var(--text-secondary)",
              fontSize: "0.9rem"
            }}>
              {sharedMemories.length} {sharedMemories.length === 1 ? 'memory' : 'memories'}
            </span>
          </div>

          {sharedMemories.length > 0 ? (
            <div className="memories-grid" style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
              gap: "20px"
            }}>
              {sharedMemories.map((mem) => (
                <MemoryCard
                  key={mem.id}
                  memory={mem}
                  onFavoriteToggle={handleFavoriteToggle}
                />
              ))}
            </div>
          ) : (
            <div className="empty-state" style={{
              textAlign: "center",
              padding: "60px 20px",
              background: "rgba(255, 255, 255, 0.02)",
              borderRadius: "16px",
              border: "1px dashed var(--border-color)"
            }}>
              <ImageIcon size={56} strokeWidth={1.5} style={{
                color: "var(--text-muted)",
                marginBottom: "16px",
                opacity: 0.6
              }} />
              <h3 style={{
                fontFamily: "DM Serif Display, serif",
                fontSize: "1.45rem",
                marginBottom: "10px",
                color: "var(--text-primary)"
              }}>
                No memories with {displayUser?.displayName || displayUser?.name || "this person"} yet
              </h3>
              <p style={{
                color: "var(--text-secondary)",
                marginBottom: "22px",
                fontSize: "0.95rem",
                maxWidth: "420px",
                margin: "0 auto 22px",
                lineHeight: "1.5"
              }}>
                Create a memory and add {displayUser?.displayName || displayUser?.name || "them"} to start building their shared timeline.
              </p>
              <button
                className="primary-button"
                onClick={() => setIsAddModalOpen(true)}
                style={{ padding: "10px 22px", display: "inline-flex", alignItems: "center", gap: "8px" }}
              >
                <UserPlus size={16} strokeWidth={2} />
                <span>Create Memory</span>
              </button>
            </div>
          )}
        </div>
      )}

      {activeTab === "folders" && (
        <div className="folders-tab-section">
          <div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "24px"
          }}>
            <h3 style={{
              fontFamily: "DM Serif Display, serif",
              fontSize: "1.4rem",
              margin: 0,
              color: "var(--text-primary)"
            }}>
              Folders
            </h3>
            <span style={{
              color: "var(--text-secondary)",
              fontSize: "0.9rem"
            }}>
              {folders.length} {folders.length === 1 ? 'folder' : 'folders'}
            </span>
          </div>

          {folders.length > 0 ? (
            <div className="folders-grid" style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
              gap: "20px"
            }}>
              {folders.map((folder) => (
                <Link
                  key={folder.id}
                  to={`/memories/${folder.id}`}
                  className="folder-card"
                  style={{
                    display: "block",
                    textDecoration: "none",
                    color: "inherit",
                    background: "var(--bg-card)",
                    border: "1px solid var(--border-color)",
                    borderRadius: "12px",
                    overflow: "hidden",
                    transition: "all 0.2s ease",
                    cursor: "pointer"
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = "translateY(-4px)";
                    e.currentTarget.style.boxShadow = "0 8px 25px rgba(168, 85, 247, 0.15)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = "translateY(0)";
                    e.currentTarget.style.boxShadow = "none";
                  }}
                >
                  {folder.coverImage ? (
                    <img
                      src={folder.coverImage}
                      alt={folder.title}
                      style={{
                        width: "100%",
                        height: "160px",
                        objectFit: "cover"
                      }}
                    />
                  ) : (
                    <div style={{
                      width: "100%",
                      height: "160px",
                      background: "linear-gradient(135deg, rgba(168, 85, 247, 0.1), rgba(168, 85, 247, 0.05))",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center"
                    }}>
                      <ImageIcon size={32} strokeWidth={1.5} style={{ color: "var(--accent-color)", opacity: 0.5 }} />
                    </div>
                  )}
                  <div style={{ padding: "16px" }}>
                    <h4 style={{
                      margin: "0 0 8px",
                      fontSize: "1rem",
                      fontWeight: "600",
                      color: "var(--text-primary)"
                    }}>
                      {folder.title}
                    </h4>
                    <div style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "12px",
                      fontSize: "0.85rem",
                      color: "var(--text-secondary)"
                    }}>
                      <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                        <ImageIcon size={14} strokeWidth={2} />
                        {folder.mediaCount || 0} items
                      </span>
                      {folder.dateFormatted && (
                        <span>Â· {folder.dateFormatted}</span>
                      )}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="empty-state" style={{
              textAlign: "center",
              padding: "60px 20px",
              background: "rgba(255, 255, 255, 0.02)",
              borderRadius: "16px",
              border: "1px dashed var(--border-color)"
            }}>
              <ImageIcon size={64} strokeWidth={1.5} style={{
                color: "var(--text-muted)",
                marginBottom: "20px",
                opacity: 0.5
              }} />
              <h3 style={{
                fontFamily: "DM Serif Display, serif",
                fontSize: "1.5rem",
                marginBottom: "12px",
                color: "var(--text-primary)"
              }}>
                No folders yet
              </h3>
              <p style={{
                color: "var(--text-secondary)",
                fontSize: "1rem",
                maxWidth: "400px",
                margin: "0 auto"
              }}>
                Folders will be created when memories are organized.
              </p>
            </div>
          )}
        </div>
      )}

      {selectedMedia && (
        <Lightbox item={selectedMedia} onClose={() => setSelectedMedia(null)} />
      )}

      {isAddModalOpen && (
        <AddMemoryModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          onAdd={handleMemoryAdded}
        />
      )}
        </div>
      </AppLayout>
    </>
  );
}

export default PersonDetailPage;
