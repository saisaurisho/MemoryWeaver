import { useState, useEffect, useCallback, useRef } from "react";
import { Search, ShieldCheck, Users, UserPlus, Clock, UserCheck, Inbox, Loader2, Sparkles } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import PersonCard from "../components/memory/PersonCard";
import FriendActionButton from "../components/common/FriendActionButton";
import { friendsAPI, usersAPI } from "../services/api";
import { getDefaultAvatar } from "../utils/avatar";

function PeoplePage() {
  const [activeTab, setActiveTab] = useState("friends"); // "friends" | "requests" | "discover"
  
  // Friends state
  const [friends, setFriends] = useState([]);
  const [loadingFriends, setLoadingFriends] = useState(true);
  const [friendsError, setFriendsError] = useState(null);

  // Requests state
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [outgoingRequests, setOutgoingRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [requestsError, setRequestsError] = useState(null);

  // Discover state
  const [discoverQuery, setDiscoverQuery] = useState("");
  const [discoverUsers, setDiscoverUsers] = useState([]);
  const [loadingDiscover, setLoadingDiscover] = useState(false);
  const discoverDebounceRef = useRef(null);

  // Fetch accepted friends
  const fetchFriends = useCallback(async () => {
    try {
      setLoadingFriends(true);
      setFriendsError(null);
      const data = await friendsAPI.list();
      const mapped = (Array.isArray(data) ? data : []).map((u) => ({
        id: u._id,
        _id: u._id,
        name: u.displayName || u.name,
        relation: u.username ? `@${u.username}` : "Friend",
        avatar: u.profilePicture || "",
        bio: u.bio || "",
        photosCount: u.photosCount || 0,
        albumsCount: u.albumsCount || 0,
        recentMemory: u.recentMemory || "—",
        sharedMemoriesCount: u.albumsCount || 0,
        friendshipStatus: { status: "accepted", friendshipId: u.friendshipId }
      }));
      setFriends(mapped);
    } catch (err) {
      setFriendsError(err.message || "Failed to load friends");
    } finally {
      setLoadingFriends(false);
    }
  }, []);

  // Fetch friend requests (incoming and outgoing)
  const fetchRequests = useCallback(async () => {
    try {
      setLoadingRequests(true);
      setRequestsError(null);

      const [incoming, outgoing] = await Promise.all([
        friendsAPI.pendingRequests("incoming").catch(() => []),
        friendsAPI.pendingRequests("sent").catch(() => [])
      ]);

      setIncomingRequests(Array.isArray(incoming) ? incoming : []);
      setOutgoingRequests(Array.isArray(outgoing) ? outgoing : []);
    } catch (err) {
      setRequestsError(err.message || "Failed to load requests");
    } finally {
      setLoadingRequests(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    fetchFriends();
    fetchRequests();
  }, [fetchFriends, fetchRequests]);

  // Sync on global friendship change event
  useEffect(() => {
    const handleFriendshipChange = () => {
      fetchFriends();
      fetchRequests();
    };

    window.addEventListener("mw-friendship-changed", handleFriendshipChange);
    return () => window.removeEventListener("mw-friendship-changed", handleFriendshipChange);
  }, [fetchFriends, fetchRequests]);

  // Discover search debounce
  useEffect(() => {
    if (!discoverQuery.trim()) {
      setDiscoverUsers([]);
      setLoadingDiscover(false);
      return;
    }

    setLoadingDiscover(true);
    clearTimeout(discoverDebounceRef.current);

    discoverDebounceRef.current = setTimeout(async () => {
      try {
        const results = await usersAPI.search(discoverQuery.trim());
        setDiscoverUsers(Array.isArray(results) ? results : []);
      } catch {
        setDiscoverUsers([]);
      } finally {
        setLoadingDiscover(false);
      }
    }, 300);

    return () => clearTimeout(discoverDebounceRef.current);
  }, [discoverQuery]);

  const incomingCount = incomingRequests.length;

  return (
    <AppLayout title="People & Friends" subtitle="CONNECT AND SHARE MEMORIES">
      {/* Tabs Navigation */}
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          marginBottom: "14px"
        }}
      >
        <div
          style={{
            display: "inline-flex",
            background: "var(--bg-card)",
            padding: "4px",
            borderRadius: "14px",
            border: "1px solid var(--border-color)",
            boxShadow: "0 2px 10px rgba(0,0,0,0.03)",
            gap: "4px"
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab("friends")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "7px 16px",
              borderRadius: "10px",
              border: "none",
              background: activeTab === "friends" ? "var(--accent-gradient, #a855f7)" : "transparent",
              color: activeTab === "friends" ? "#ffffff" : "var(--text-secondary)",
              fontWeight: "600",
              fontSize: "0.88rem",
              cursor: "pointer",
              transition: "all 0.15s ease"
            }}
          >
            <Users size={15} strokeWidth={2} />
            <span>Friends</span>
            {friends.length > 0 && (
              <span
                style={{
                  background: activeTab === "friends" ? "rgba(255,255,255,0.25)" : "var(--bg-tertiary)",
                  color: activeTab === "friends" ? "#ffffff" : "var(--text-primary)",
                  padding: "1px 7px",
                  borderRadius: "10px",
                  fontSize: "11px",
                  fontWeight: "700"
                }}
              >
                {friends.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("requests");
              fetchRequests();
            }}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "7px 16px",
              borderRadius: "10px",
              border: "none",
              background: activeTab === "requests" ? "var(--accent-gradient, #a855f7)" : "transparent",
              color: activeTab === "requests" ? "#ffffff" : "var(--text-secondary)",
              fontWeight: "600",
              fontSize: "0.88rem",
              cursor: "pointer",
              transition: "all 0.15s ease"
            }}
          >
            <Inbox size={15} strokeWidth={2} />
            <span>Requests</span>
            {incomingCount > 0 && (
              <span
                style={{
                  background: activeTab === "requests" ? "#ffffff" : "var(--accent-primary, #a855f7)",
                  color: activeTab === "requests" ? "var(--accent-primary, #a855f7)" : "#ffffff",
                  padding: "1px 7px",
                  borderRadius: "10px",
                  fontSize: "11px",
                  fontWeight: "700"
                }}
              >
                {incomingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("discover")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "7px 16px",
              borderRadius: "10px",
              border: "none",
              background: activeTab === "discover" ? "var(--accent-gradient, #a855f7)" : "transparent",
              color: activeTab === "discover" ? "#ffffff" : "var(--text-secondary)",
              fontWeight: "600",
              fontSize: "0.88rem",
              cursor: "pointer",
              transition: "all 0.15s ease"
            }}
          >
            <UserPlus size={15} strokeWidth={2} />
            <span>Find People</span>
          </button>
        </div>
      </div>

      {/* ── TAB 1: FRIENDS ── */}
      {activeTab === "friends" && (
        <>
          {friendsError && (
            <div
              style={{
                color: "var(--color-danger)",
                fontSize: "var(--text-sm)",
                textAlign: "center",
                padding: "16px",
                background: "var(--color-danger-bg)",
                border: "1px solid var(--color-danger-border)",
                borderRadius: "12px",
                maxWidth: "var(--container-lg)",
                margin: "0 auto 16px"
              }}
            >
              {friendsError}
            </div>
          )}

          {loadingFriends && (
            <div
              style={{
                textAlign: "center",
                padding: "40px",
                color: "var(--text-secondary)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "12px"
              }}
            >
              <Loader2 size={28} className="spin" style={{ color: "var(--accent-primary)" }} />
              <p style={{ margin: 0, fontSize: "0.9rem" }}>Loading friends...</p>
            </div>
          )}

          {!loadingFriends && !friendsError && friends.length === 0 && (
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-color)",
                borderRadius: "16px",
                boxShadow: "0 8px 24px rgba(0,0,0,0.03)",
                padding: "40px 28px",
                textAlign: "center",
                maxWidth: "560px",
                margin: "0 auto"
              }}
            >
              <div
                style={{
                  width: "48px",
                  height: "48px",
                  borderRadius: "50%",
                  background: "var(--accent-transparent)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto 14px"
                }}
              >
                <Users size={24} strokeWidth={1.75} style={{ color: "var(--accent-primary)" }} />
              </div>
              <h3
                style={{
                  fontSize: "1.15rem",
                  fontWeight: "600",
                  color: "var(--text-primary)",
                  margin: "0 0 6px"
                }}
              >
                No friends yet
              </h3>
              <p
                style={{
                  fontSize: "0.9rem",
                  color: "var(--text-secondary)",
                  margin: "0 0 20px",
                  lineHeight: "1.5"
                }}
              >
                Connect with friends on MemoryWeaver to share private memory folders, collaborate, and relive stories together.
              </p>
              <button
                type="button"
                className="primary-button"
                onClick={() => setActiveTab("discover")}
                style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}
              >
                <UserPlus size={16} strokeWidth={2} />
                Find People to Add
              </button>
            </div>
          )}

          {!loadingFriends && !friendsError && friends.length > 0 && (
            <div className="people-page-grid">
              {friends.map((person) => (
                <PersonCard key={person.id} person={person} />
              ))}
            </div>
          )}
        </>
      )}

      {/* ── TAB 2: REQUESTS ── */}
      {activeTab === "requests" && (
        <div style={{ maxWidth: "720px", margin: "0 auto" }}>
          {requestsError && (
            <div
              style={{
                color: "var(--color-danger)",
                fontSize: "var(--text-sm)",
                textAlign: "center",
                padding: "16px",
                background: "var(--color-danger-bg)",
                border: "1px solid var(--color-danger-border)",
                borderRadius: "12px",
                marginBottom: "20px"
              }}
            >
              {requestsError}
            </div>
          )}

          {loadingRequests && (
            <div style={{ textAlign: "center", padding: "50px", color: "var(--text-secondary)" }}>
              <Loader2 size={32} className="spin" style={{ color: "var(--accent-primary)", margin: "0 auto 12px" }} />
              <p>Loading requests...</p>
            </div>
          )}

          {!loadingRequests && (
            <>
              {/* Incoming requests section */}
              <div style={{ marginBottom: "36px" }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    marginBottom: "16px",
                    fontSize: "14px",
                    fontWeight: "700",
                    color: "var(--text-secondary)",
                    textTransform: "uppercase",
                    letterSpacing: "0.06em"
                  }}
                >
                  <Inbox size={16} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
                  <span>Incoming Requests ({incomingRequests.length})</span>
                </div>

                {incomingRequests.length === 0 ? (
                  <div
                    style={{
                      background: "var(--bg-card)",
                      border: "1px solid var(--border-color)",
                      borderRadius: "14px",
                      padding: "32px 20px",
                      textAlign: "center",
                      color: "var(--text-muted)",
                      fontSize: "0.9rem"
                    }}
                  >
                    No incoming friend requests at the moment.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    {incomingRequests.map((req) => {
                      const u = req.user || {};
                      return (
                        <div
                          key={req.friendshipId}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "16px",
                            padding: "14px 20px",
                            background: "var(--bg-card)",
                            border: "1px solid var(--border-color)",
                            borderRadius: "14px",
                            boxShadow: "0 2px 8px rgba(0,0,0,0.02)"
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                            {(() => {
                              const defaultAvatar = getDefaultAvatar(u.displayName || u.name || "User");
                              return (
                                <img
                                  src={u.profilePicture || defaultAvatar}
                                  alt={u.displayName || u.name || "User"}
                                  style={{
                                    width: "44px",
                                    height: "44px",
                                    borderRadius: "50%",
                                    objectFit: "cover"
                                  }}
                                  onError={(e) => {
                                    if (e.target.src !== defaultAvatar) {
                                      e.target.src = defaultAvatar;
                                    }
                                  }}
                                />
                              );
                            })()}
                            <div>
                              <strong style={{ fontSize: "14px", color: "var(--text-primary)" }}>
                                {u.displayName || u.name}
                              </strong>
                              {u.username && (
                                <span style={{ display: "block", fontSize: "12px", color: "var(--text-muted)" }}>
                                  @{u.username}
                                </span>
                              )}
                            </div>
                          </div>

                          <FriendActionButton
                            userId={u._id}
                            userName={u.displayName || u.name}
                            initialStatus={{
                              status: "pending",
                              direction: "incoming",
                              friendshipId: req.friendshipId
                            }}
                            size="compact"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Outgoing sent requests section */}
              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    marginBottom: "16px",
                    fontSize: "14px",
                    fontWeight: "700",
                    color: "var(--text-secondary)",
                    textTransform: "uppercase",
                    letterSpacing: "0.06em"
                  }}
                >
                  <Clock size={16} strokeWidth={2} />
                  <span>Sent Requests ({outgoingRequests.length})</span>
                </div>

                {outgoingRequests.length === 0 ? (
                  <div
                    style={{
                      background: "var(--bg-card)",
                      border: "1px solid var(--border-color)",
                      borderRadius: "14px",
                      padding: "32px 20px",
                      textAlign: "center",
                      color: "var(--text-muted)",
                      fontSize: "0.9rem"
                    }}
                  >
                    You have no pending outgoing friend requests.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                    {outgoingRequests.map((req) => {
                      const u = req.user || {};
                      return (
                        <div
                          key={req.friendshipId}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "16px",
                            padding: "14px 20px",
                            background: "var(--bg-card)",
                            border: "1px solid var(--border-color)",
                            borderRadius: "14px",
                            boxShadow: "0 2px 8px rgba(0,0,0,0.02)"
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                            {(() => {
                              const defaultAvatar = getDefaultAvatar(u.displayName || u.name || "User");
                              return (
                                <img
                                  src={u.profilePicture || defaultAvatar}
                                  alt={u.displayName || u.name || "User"}
                                  style={{
                                    width: "44px",
                                    height: "44px",
                                    borderRadius: "50%",
                                    objectFit: "cover"
                                  }}
                                  onError={(e) => {
                                    if (e.target.src !== defaultAvatar) {
                                      e.target.src = defaultAvatar;
                                    }
                                  }}
                                />
                              );
                            })()}
                            <div>
                              <strong style={{ fontSize: "14px", color: "var(--text-primary)" }}>
                                {u.displayName || u.name}
                              </strong>
                              {u.username && (
                                <span style={{ display: "block", fontSize: "12px", color: "var(--text-muted)" }}>
                                  @{u.username}
                                </span>
                              )}
                            </div>
                          </div>

                          <FriendActionButton
                            userId={u._id}
                            userName={u.displayName || u.name}
                            initialStatus={{
                              status: "pending",
                              direction: "outgoing",
                              friendshipId: req.friendshipId
                            }}
                            size="compact"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ── TAB 3: DISCOVER / FIND PEOPLE ── */}
      {activeTab === "discover" && (
        <div style={{ maxWidth: "720px", margin: "0 auto" }}>
          <div
            className="dashboard-search-container"
            style={{
              display: "flex",
              width: "100%",
              background: "var(--bg-card)",
              border: "1px solid var(--border-color)",
              borderRadius: "14px",
              padding: "12px 18px",
              alignItems: "center",
              gap: "12px",
              boxShadow: "0 4px 20px rgba(0,0,0,0.02)",
              marginBottom: "24px"
            }}
          >
            <span style={{ color: "var(--accent-primary)", display: "flex", alignItems: "center" }}>
              <Search size={20} strokeWidth={2} />
            </span>
            <input
              type="text"
              autoFocus
              placeholder="Search people on MemoryWeaver by name or username..."
              value={discoverQuery}
              onChange={(e) => setDiscoverQuery(e.target.value)}
              style={{
                flex: 1,
                background: "transparent",
                border: "none",
                outline: "none",
                color: "var(--text-primary)",
                fontSize: "1rem"
              }}
            />
            {loadingDiscover && <Loader2 size={18} className="spin" style={{ color: "var(--accent-primary)" }} />}
          </div>

          {!discoverQuery.trim() && (
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-color)",
                borderRadius: "16px",
                padding: "48px 32px",
                textAlign: "center",
                color: "var(--text-secondary)"
              }}
            >
              <Sparkles size={36} strokeWidth={1.5} style={{ color: "var(--accent-primary)", margin: "0 auto 16px" }} />
              <h3 style={{ margin: "0 0 8px", color: "var(--text-primary)", fontSize: "1.15rem" }}>
                Find your circle
              </h3>
              <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--text-muted)", maxWidth: "420px", marginLeft: "auto", marginRight: "auto" }}>
                Type a name or username in the search box above to find and connect with friends across MemoryWeaver.
              </p>
            </div>
          )}

          {discoverQuery.trim() && !loadingDiscover && discoverUsers.length === 0 && (
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-color)",
                borderRadius: "16px",
                padding: "40px 24px",
                textAlign: "center",
                color: "var(--text-muted)"
              }}
            >
              No users found matching "{discoverQuery}".
            </div>
          )}

          {discoverUsers.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {discoverUsers.map((u) => (
                <div
                  key={u._id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "16px",
                    padding: "16px 20px",
                    background: "var(--bg-card)",
                    border: "1px solid var(--border-color)",
                    borderRadius: "14px",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.02)"
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                    {(() => {
                      const defaultAvatar = getDefaultAvatar(u.displayName || u.name || "User");
                      return (
                        <img
                          src={u.profilePicture || defaultAvatar}
                          alt={u.displayName || u.name || "User"}
                          style={{
                            width: "48px",
                            height: "48px",
                            borderRadius: "50%",
                            objectFit: "cover"
                          }}
                          onError={(e) => {
                            if (e.target.src !== defaultAvatar) {
                              e.target.src = defaultAvatar;
                            }
                          }}
                        />
                      );
                    })()}
                    <div>
                      <strong style={{ fontSize: "15px", color: "var(--text-primary)" }}>
                        {u.displayName || u.name}
                      </strong>
                      {u.username && (
                        <span style={{ display: "block", fontSize: "13px", color: "var(--text-muted)" }}>
                          @{u.username}
                        </span>
                      )}
                    </div>
                  </div>

                  <FriendActionButton
                    userId={u._id}
                    userName={u.displayName || u.name}
                    size="compact"
                    showSelfBadge={true}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </AppLayout>
  );
}

export default PeoplePage;