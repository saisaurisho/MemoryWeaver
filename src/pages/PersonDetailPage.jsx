import { useState, useEffect, useRef } from "react";
import { useParams, Link, useLocation } from "react-router-dom";
import { ArrowLeft, Users, Image as ImageIcon, MapPin, Share2, UserPlus, Check, MoreVertical, Copy, Clock } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import Lightbox from "../components/common/Lightbox";
import AddMemoryModal from "../components/common/AddMemoryModal";
import { usersAPI, peopleAPI, memoriesAPI, friendsAPI } from "../services/api";
import { useMemSpace } from "../context/MemSpaceContext";

function PersonDetailPage() {
  const { id, userId } = useParams();
  const location = useLocation();
  const { filterMemory, activeMemSpaceId } = useMemSpace();
  
  const personId = id || userId; // Support both routing patterns
  
  const [profile, setProfile] = useState(null);
  const [person, setPerson] = useState(null);
  const [sharedMemories, setSharedMemories] = useState([]);
  const [activeTab, setActiveTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [selectedMedia, setSelectedMedia] = useState(null);
  const [isUserProfile, setIsUserProfile] = useState(false);
  const [friendshipStatus, setFriendshipStatus] = useState("none"); // "none", "pending", "accepted", "rejected"
  const [showActionsMenu, setShowActionsMenu] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const actionsMenuRef = useRef(null);

  useEffect(() => {
    const fetchPersonData = async () => {
      try {
        setLoading(true);
        setError(false);

        // Try to fetch as user profile first (from usersAPI)
        try {
          const userProfile = await usersAPI.getProfile(personId);
          setProfile(userProfile);
          setIsUserProfile(true);
          
          // Also set person data for consistent UI
          setPerson({
            id: userProfile.user._id || personId,
            name: userProfile.user.displayName || userProfile.user.name,
            username: userProfile.user.username,
            avatar: userProfile.user.profilePicture,
            bio: userProfile.user.bio,
            isFriend: userProfile.isFriend,
            folders: userProfile.folders
          });

          // Fetch friendship status
          try {
            const status = await friendsAPI.status(personId);
            setFriendshipStatus(status.status || "none");
          } catch (friendErr) {
            console.log("Could not fetch friendship status", friendErr);
          }
        } catch (userErr) {
          // If user profile fails, try as person in memspace (from peopleAPI)
          console.log("User profile fetch failed, trying person API", userErr);
          
          // First, try to get person data from navigation state (passed from PeoplePage)
          const personDataFromState = location.state?.personData;

          if (personDataFromState) {
            const normalizedPerson = {
              ...personDataFromState,
              id: personDataFromState._id || personDataFromState.key,
              name: personDataFromState.name || personDataFromState.displayName,
              username: personDataFromState.username ? `@${personDataFromState.username}` : '',
              avatar: personDataFromState.profilePicture || personDataFromState.avatar,
              bio: personDataFromState.bio || '',
              sharedMemoriesCount: 0,
              photosCount: 0,
              albumsCount: 0,
              placesCount: 0,
            };
            setPerson(normalizedPerson);
          } else {
            // Fallback: try to fetch from API
            try {
              const personData = await peopleAPI.get(personId, activeMemSpaceId);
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
            } catch (apiErr) {
              console.error("API fetch failed, no state data available", apiErr);
              setPerson(null);
              setError(true);
            }
          }

          // Fetch memories for memspace person
          if (activeMemSpaceId) {
            try {
              const allMemories = await memoriesAPI.list(activeMemSpaceId);
              const normalizedMemories = allMemories.map((m) => ({ ...m, id: m._id }));

              const filtered = normalizedMemories.filter((m) =>
                filterMemory(m) && (person?.sharedMemories?.includes(m.id) || person?.sharedMemories?.includes(m._id))
              );
              setSharedMemories(filtered);
            } catch (memErr) {
              console.error("Failed to fetch memories", memErr);
            }
          }
        }
      } catch (err) {
        console.error("Failed to fetch person details", err);
        setError(true);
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

  const handleFriendAction = async () => {
    try {
      if (friendshipStatus === "none") {
        await friendsAPI.sendRequest(personId);
        setFriendshipStatus("pending");
      } else if (friendshipStatus === "accepted") {
        // Find friendship ID and remove
        const friends = await friendsAPI.list();
        const friendship = friends.find(f => 
          (f.user?._id === personId || f.user === personId) || 
          (f.friend?._id === personId || f.friend === personId)
        );
        if (friendship) {
          await friendsAPI.remove(friendship._id || friendship.id);
          setFriendshipStatus("none");
        }
      }
    } catch (err) {
      console.error("Failed to handle friend action", err);
    }
  };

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
      // Show feedback that link was copied
      alert("Profile link copied to clipboard!");
    }
  };

  const handleCopyProfileLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setShowActionsMenu(false);
    alert("Profile link copied to clipboard!");
  };

  const handleMemoryAdded = () => {
    // Refresh memories when a new memory is added
    if (activeMemSpaceId) {
      memoriesAPI.list(activeMemSpaceId).then(allMemories => {
        const normalizedMemories = allMemories.map((m) => ({ ...m, id: m._id }));
        const filtered = normalizedMemories.filter((m) =>
          filterMemory(m) && (person?.sharedMemories?.includes(m.id) || person?.sharedMemories?.includes(m._id))
        );
        setSharedMemories(filtered);
      });
    }
    setActiveTab("memories");
  };

  const handleFavoriteToggle = async (id) => {
    const found = sharedMemories.find((m) => m.id === id);
    if (!found) return;
    try {
      await memoriesAPI.update(id, { isFavorite: !found.favorite });
      // Refresh memories
      if (activeMemSpaceId) {
        const allMemories = await memoriesAPI.list(activeMemSpaceId);
        const normalizedMemories = allMemories.map((m) => ({ ...m, id: m._id }));
        const filtered = normalizedMemories.filter((m) =>
          filterMemory(m) && (person?.sharedMemories?.includes(m.id) || person?.sharedMemories?.includes(m._id))
        );
        setSharedMemories(filtered);
      }
    } catch (err) {
      console.error("Failed to toggle favorite", err);
    }
  };

  const handleArchiveToggle = async (id) => {
    const found = sharedMemories.find((m) => m.id === id);
    if (!found) return;
    try {
      await memoriesAPI.update(id, { isArchived: !found.archived });
      // Refresh memories
      if (activeMemSpaceId) {
        const allMemories = await memoriesAPI.list(activeMemSpaceId);
        const normalizedMemories = allMemories.map((m) => ({ ...m, id: m._id }));
        const filtered = normalizedMemories.filter((m) =>
          filterMemory(m) && (person?.sharedMemories?.includes(m.id) || person?.sharedMemories?.includes(m._id))
        );
        setSharedMemories(filtered);
      }
    } catch (err) {
      console.error("Failed to toggle archive", err);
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

  if (error || (!profile && !person)) {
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
  const avatarSrc = displayUser?.avatar || displayUser?.profilePicture || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 24 24' fill='none' stroke='%23a855f7' stroke-width='1.5'%3E%3Ccircle cx='12' cy='12' r='10'/%3E%3Cpath d='M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'/%3E%3Cpath d='M12 16v4'/%3E%3C/svg%3E";

  // Get places from memories
  const places = [...new Set(sharedMemories.map(m => m.location).filter(Boolean))].slice(0, 5);

  // Get friend button text and styling based on status
  const getFriendButton = () => {
    switch (friendshipStatus) {
      case "pending":
        return (
          <button 
            className="secondary-button compact"
            disabled
            style={{ padding: "8px 16px", opacity: 0.7 }}
          >
            <Clock size={14} strokeWidth={2} /> Request Sent
          </button>
        );
      case "accepted":
        return (
          <button 
            className="primary-button compact following"
            onClick={handleFriendAction}
            style={{ padding: "8px 16px" }}
          >
            <Check size={14} strokeWidth={2} /> Friends
          </button>
        );
      default:
        return (
          <button 
            className="primary-button compact"
            onClick={handleFriendAction}
            style={{ padding: "8px 16px" }}
          >
            <UserPlus size={14} strokeWidth={2} /> Add Friend
          </button>
        );
    }
  };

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
            marginBottom: "30px",
            background: "rgba(255, 255, 255, 0.05)",
            backdropFilter: "blur(10px)",
            borderRadius: "16px",
            padding: "24px",
            border: "1px solid rgba(255, 255, 255, 0.08)"
          }}>
        <Link to="/people" className="back-link" style={{ 
          display: "inline-flex", 
          alignItems: "center", 
          gap: "6px", 
          color: "var(--text-secondary)", 
          textDecoration: "none", 
          marginBottom: "20px",
          fontSize: "0.9rem"
        }}>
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
            alt={displayUser?.name}
            className="person-hero-avatar"
            style={{ 
              width: "100px", 
              height: "100px", 
              borderRadius: "50%", 
              objectFit: "cover",
              border: "3px solid rgba(168, 85, 247, 0.3)",
              boxShadow: "0 4px 20px rgba(168, 85, 247, 0.2)"
            }}
          />

          <div className="profile-hero-info" style={{ 
            flex: 1,
            minWidth: "200px"
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap", marginBottom: "8px" }}>
              {displayUser?.username && (
                <span className="relation-pill" style={{ 
                  display: "inline-flex", 
                  alignItems: "center",
                  padding: "4px 12px", 
                  background: "rgba(168, 85, 247, 0.15)", 
                  borderRadius: "20px", 
                  fontSize: "0.85rem",
                  color: "var(--accent-color)",
                  fontWeight: "500"
                }}>
                  @{displayUser.username}
                </span>
              )}
              {isFriend && (
                <span className="relation-pill" style={{ 
                  display: "inline-flex", 
                  alignItems: "center",
                  padding: "4px 12px", 
                  background: "rgba(34, 197, 94, 0.15)", 
                  borderRadius: "20px", 
                  fontSize: "0.85rem",
                  color: "#22c55e",
                  fontWeight: "500"
                }}>
                  <Check size={12} strokeWidth={2.5} style={{ marginRight: "4px" }} />
                  Friend
                </span>
              )}
            </div>
            
            <h1 style={{ 
              fontFamily: "DM Serif Display, serif", 
              fontSize: "1.8rem", 
              margin: "0 0 8px",
              color: "var(--text-primary)"
            }}>
              {displayUser?.displayName || displayUser?.name}
            </h1>
            
            {displayUser?.bio && (
              <p style={{ 
                color: "var(--text-secondary)", 
                margin: "0 0 16px", 
                fontSize: "0.95rem",
                lineHeight: "1.5"
              }}>
                {displayUser.bio}
              </p>
            )}

            <div className="profile-stats-bar" style={{ 
              display: "flex", 
              gap: "24px", 
              marginBottom: "16px",
              flexWrap: "wrap"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <strong style={{ fontSize: "1.1rem" }}>{sharedMemories.length}</strong>
                <span style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>Memories</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <strong style={{ fontSize: "1.1rem" }}>{folders.length}</strong>
                <span style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>Folders</span>
              </div>
              {places.length > 0 && (
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <strong style={{ fontSize: "1.1rem" }}>{places.length}</strong>
                  <span style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>Places</span>
                </div>
              )}
            </div>

            <div className="profile-actions" style={{ 
              display: "flex", 
              gap: "10px", 
              alignItems: "center",
              flexWrap: "wrap"
            }}>
              {isUserProfile && getFriendButton()}
              <button 
                className="secondary-button compact" 
                onClick={handleShare} 
                style={{ padding: "8px 16px" }}
              >
                <Share2 size={14} strokeWidth={2} /> Share Profile
              </button>
              <div style={{ position: "relative" }} ref={actionsMenuRef}>
                <button 
                  className="secondary-button compact"
                  onClick={() => setShowActionsMenu(!showActionsMenu)}
                  style={{ 
                    padding: "8px 12px",
                    minWidth: "auto"
                  }}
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
        gap: "4px", 
        borderBottom: "1px solid var(--border-color)", 
        marginBottom: "30px",
        overflowX: "auto"
      }}>
        {["overview", "memories", "folders"].map((tab) => (
          <button
            key={tab}
            className={`profile-tab ${activeTab === tab ? "active" : ""}`}
            onClick={() => setActiveTab(tab)}
            style={{
              padding: "12px 24px",
              background: "transparent",
              border: "none",
              borderBottom: activeTab === tab ? "2px solid var(--accent-color)" : "2px solid transparent",
              color: activeTab === tab ? "var(--accent-color)" : "var(--text-secondary)",
              cursor: "pointer",
              fontSize: "0.95rem",
              fontWeight: activeTab === tab ? "600" : "400",
              textTransform: "capitalize",
              whiteSpace: "nowrap",
              transition: "all 0.2s ease"
            }}
          >
            {tab}
          </button>
        ))}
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
                          <span>· {folder.dateFormatted}</span>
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
                    onArchiveToggle={handleArchiveToggle}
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
              <Users size={64} strokeWidth={1.5} style={{ 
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
                No memories with this person yet
              </h3>
              <p style={{ 
                color: "var(--text-secondary)", 
                marginBottom: "24px",
                fontSize: "1rem",
                maxWidth: "400px",
                margin: "0 auto 24px"
              }}>
                Create your first memory together to start building your shared timeline.
              </p>
              <button 
                className="primary-button"
                onClick={() => setIsAddModalOpen(true)}
                style={{ padding: "12px 24px" }}
              >
                <UserPlus size={16} strokeWidth={2} style={{ marginRight: "8px" }} />
                Create Memory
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
              Memories with {displayUser?.name}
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
                  onArchiveToggle={handleArchiveToggle}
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
                No shared memories
              </h3>
              <p style={{ 
                color: "var(--text-secondary)", 
                marginBottom: "24px",
                fontSize: "1rem",
                maxWidth: "400px",
                margin: "0 auto 24px"
              }}>
                No memories have been shared with this person yet.
              </p>
              <button 
                className="primary-button"
                onClick={() => setIsAddModalOpen(true)}
                style={{ padding: "12px 24px" }}
              >
                <UserPlus size={16} strokeWidth={2} style={{ marginRight: "8px" }} />
                Create Memory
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
                        <span>· {folder.dateFormatted}</span>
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
