import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Users, UserPlus, Clock, UserCheck, Inbox, Loader2, Sparkles } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import PersonCard from "../components/memory/PersonCard";
import FriendActionButton from "../components/common/FriendActionButton";
import { useMemSpace } from "../context/MemSpaceContext";
import { friendsAPI, usersAPI, peopleAPI, facesAPI } from "../services/api";
import { useToast } from "../context/ToastContext";
import { getDefaultAvatar } from "../utils/avatar";

const relationshipOptions = [
  { value: "", label: "No relationship" },
  { value: "Family", label: "Family" },
  { value: "Friend", label: "Friend" },
  { value: "Partner", label: "Partner" },
  { value: "Parent", label: "Parent" },
  { value: "Sibling", label: "Sibling" },
  { value: "Child", label: "Child" },
  { value: "Spouse", label: "Spouse" },
  { value: "Relative", label: "Relative" },
  { value: "Colleague", label: "Colleague" },
  { value: "Classmate", label: "Classmate" },
  { value: "Other", label: "Other" },
];

const isPlaceholderPerson = (person) => /^unknown person/i.test((person?.name || "").trim());

function FaceClusterCard({ cluster, onIdentify, onOpenPerson }) {
  const [imageError, setImageError] = useState(false);
  const representative = cluster.representativeFace || {};
  const imageSrc = representative.thumbnailUrl || representative.url || "";
  const identified = Boolean(cluster.personId && cluster.personName && !isPlaceholderPerson({ name: cluster.personName }));

  return (
    <div
      onClick={() => {
        if (identified) {
          onOpenPerson?.(cluster.personId);
        } else {
          onIdentify?.(cluster);
        }
      }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (identified) {
            onOpenPerson?.(cluster.personId);
          } else {
            onIdentify?.(cluster);
          }
        }
      }}
      style={{
        textAlign: "left",
        background: "var(--bg-card)",
        border: identified ? "1px solid var(--accent-border)" : "1px solid var(--border-color)",
        borderRadius: "18px",
        overflow: "hidden",
        cursor: "pointer",
        boxShadow: "0 4px 18px rgba(0,0,0,0.04)",
        transition: "transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease",
      }}
      onMouseOver={(e) => {
        e.currentTarget.style.transform = "translateY(-3px)";
        e.currentTarget.style.boxShadow = "0 12px 28px rgba(0,0,0,0.08)";
      }}
      onMouseOut={(e) => {
        e.currentTarget.style.transform = "translateY(0)";
        e.currentTarget.style.boxShadow = "0 4px 18px rgba(0,0,0,0.04)";
      }}
    >
      <div style={{ position: "relative", aspectRatio: "1", background: "var(--bg-tertiary)" }}>
        {imageSrc && !imageError ? (
          <img
            src={imageSrc}
            alt={cluster.personName || "Face cluster"}
            onError={() => setImageError(true)}
            style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center center" }}
          />
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "linear-gradient(135deg, rgba(124, 58, 237, 0.12), rgba(15, 23, 42, 0.85))",
              color: "var(--accent-primary)",
              flexDirection: "column",
              gap: "8px",
            }}
          >
            <UserCheck size={34} strokeWidth={1.5} />
            <span style={{ fontSize: "0.8rem", fontWeight: "600" }}>No preview</span>
          </div>
        )}
        <div
          style={{
            position: "absolute",
            top: "10px",
            left: "10px",
            background: identified ? "rgba(16, 185, 129, 0.92)" : "rgba(124, 58, 237, 0.92)",
            color: "#fff",
            fontSize: "11px",
            fontWeight: "700",
            padding: "4px 9px",
            borderRadius: "999px",
          }}
        >
          {identified ? cluster.personName : "Identify"}
        </div>
      </div>

      <div style={{ padding: "14px 14px 16px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "8px" }}>
          <strong style={{ fontSize: "0.95rem", color: "var(--text-primary)" }}>
            {identified ? cluster.personName : "Unidentified face cluster"}
          </strong>
          <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
            {cluster.memoryCount || 0} memories
          </span>
        </div>
        <p style={{ margin: "0 0 10px", fontSize: "0.84rem", color: "var(--text-secondary)" }}>
          {cluster.faceCount || 0} appearances
          {identified && cluster.relationship ? ` · ${cluster.relationship}` : ""}
        </p>
        {!identified ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onIdentify?.(cluster);
            }}
            className="primary-button compact"
            style={{ width: "100%", justifyContent: "center" }}
          >
            Identify
          </button>
        ) : (
          <div
            style={{
              width: "100%",
              display: "flex",
              justifyContent: "center",
              padding: "8px 12px",
              borderRadius: "10px",
              background: "var(--accent-transparent)",
              color: "var(--accent-primary)",
              fontSize: "0.85rem",
              fontWeight: "600",
            }}
          >
            View person
          </div>
        )}
      </div>
    </div>
  );
}

function FaceIdentificationModal({ cluster, isOpen, onClose, onSubmit, isSubmitting, errorMessage }) {
  const [name, setName] = useState("");
  const [relationshipChoice, setRelationshipChoice] = useState("");
  const [customRelationship, setCustomRelationship] = useState("");
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    if (!cluster || !isOpen) return;
    setName(cluster.personName || "");
    setRelationshipChoice(cluster.relationship || "");
    setCustomRelationship("");
    setNotes(cluster.notes || "");
    setLocalError("");
  }, [cluster, isOpen]);

  if (!isOpen || !cluster) return null;

  const representative = cluster.representativeFace || {};
  const previewSrc = representative.thumbnailUrl || representative.url || "";
  const resolvedRelationship = relationshipChoice === "Other" ? customRelationship.trim() : relationshipChoice.trim();

  const handleSubmit = async (event) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedRelationship = resolvedRelationship.trim();
    const trimmedNotes = notes.trim();

    if (!trimmedName) {
      setLocalError("Name is required.");
      return;
    }

    setLocalError("");
    await onSubmit({
      name: trimmedName,
      relationship: trimmedRelationship,
      notes: trimmedNotes,
    });
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(10, 10, 18, 0.68)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1200,
        padding: "20px",
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(100%, 560px)",
          background: "var(--bg-card)",
          borderRadius: "20px",
          border: "1px solid var(--border-color)",
          boxShadow: "0 28px 80px rgba(0,0,0,0.24)",
          overflow: "hidden",
        }}
      >
        <div style={{ padding: "20px 22px 0" }}>
          <h3 style={{ margin: "0 0 6px", color: "var(--text-primary)", fontSize: "1.3rem" }}>
            Identify this person
          </h3>
          <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem" }}>
            This will create or reuse a real person record and link the memories where this face appears.
          </p>
        </div>

        <div style={{ padding: "20px 22px 22px", display: "grid", gap: "18px" }}>
          <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
            <div
              style={{
                width: "110px",
                height: "110px",
                borderRadius: "18px",
                overflow: "hidden",
                border: "1px solid var(--border-color)",
                background: "var(--bg-tertiary)",
                flexShrink: 0,
              }}
            >
              {previewSrc ? (
                <img
                  src={previewSrc}
                  alt="Selected face"
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <UserCheck size={28} strokeWidth={1.5} style={{ color: "var(--accent-primary)" }} />
                </div>
              )}
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ color: "var(--text-primary)", fontWeight: "600", marginBottom: "4px" }}>
                {cluster.faceCount || 0} appearances
              </div>
              <div style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                {cluster.memoryCount || 0} memories contain this cluster
              </div>
            </div>
          </div>

          {(localError || errorMessage) && (
            <div style={{ color: "var(--color-danger)", fontSize: "0.9rem", background: "var(--color-danger-bg)", border: "1px solid var(--color-danger-border)", borderRadius: "12px", padding: "12px 14px" }}>
              {localError || errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: "grid", gap: "14px" }}>
            <label style={{ display: "grid", gap: "7px" }}>
              <span style={{ fontSize: "0.88rem", fontWeight: "600", color: "var(--text-primary)" }}>Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter a name"
                autoFocus
                style={{
                  width: "100%",
                  border: "1px solid var(--border-color)",
                  background: "var(--bg-tertiary)",
                  borderRadius: "12px",
                  padding: "12px 14px",
                  color: "var(--text-primary)",
                  outline: "none",
                }}
              />
            </label>

            <label style={{ display: "grid", gap: "7px" }}>
              <span style={{ fontSize: "0.88rem", fontWeight: "600", color: "var(--text-primary)" }}>Relationship</span>
              <select
                value={relationshipChoice}
                onChange={(e) => {
                  setRelationshipChoice(e.target.value);
                  if (e.target.value !== "Other") {
                    setCustomRelationship("");
                  }
                }}
                style={{
                  width: "100%",
                  border: "1px solid var(--border-color)",
                  background: "var(--bg-tertiary)",
                  borderRadius: "12px",
                  padding: "12px 14px",
                  color: "var(--text-primary)",
                  outline: "none",
                }}
              >
                {relationshipOptions.map((option) => (
                  <option key={option.value || "none"} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            {relationshipChoice === "Other" && (
              <label style={{ display: "grid", gap: "7px" }}>
                <span style={{ fontSize: "0.88rem", fontWeight: "600", color: "var(--text-primary)" }}>Custom relationship</span>
                <input
                  type="text"
                  value={customRelationship}
                  onChange={(e) => setCustomRelationship(e.target.value)}
                  placeholder="e.g. Mentor"
                  style={{
                    width: "100%",
                    border: "1px solid var(--border-color)",
                    background: "var(--bg-tertiary)",
                    borderRadius: "12px",
                    padding: "12px 14px",
                    color: "var(--text-primary)",
                    outline: "none",
                  }}
                />
              </label>
            )}

            <label style={{ display: "grid", gap: "7px" }}>
              <span style={{ fontSize: "0.88rem", fontWeight: "600", color: "var(--text-primary)" }}>Details / Notes</span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional notes about this person"
                rows={4}
                style={{
                  width: "100%",
                  resize: "vertical",
                  minHeight: "110px",
                  border: "1px solid var(--border-color)",
                  background: "var(--bg-tertiary)",
                  borderRadius: "12px",
                  padding: "12px 14px",
                  color: "var(--text-primary)",
                  outline: "none",
                }}
              />
            </label>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "4px" }}>
              <button type="button" className="secondary-button compact" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="primary-button compact" disabled={isSubmitting}>
                {isSubmitting ? "Identifying..." : "Identify"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

function PeoplePage() {
  const { activeMemSpaceId } = useMemSpace();
  const navigate = useNavigate();
  const { success, error: toastError } = useToast();
  const [mainTab, setMainTab] = useState("people"); // "people" | "faces"
  const [activeTab, setActiveTab] = useState("friends"); // "friends" | "requests" | "discover"
  
  const [people, setPeople] = useState([]);
  const [loadingPeople, setLoadingPeople] = useState(true);
  const [peopleError, setPeopleError] = useState(null);

  const [faceClusters, setFaceClusters] = useState([]);
  const [faceCounts, setFaceCounts] = useState({ total: 0, identified: 0, unidentified: 0 });
  const [loadingFaces, setLoadingFaces] = useState(true);
  const [facesError, setFacesError] = useState(null);
  const [selectedCluster, setSelectedCluster] = useState(null);
  const [identifyError, setIdentifyError] = useState("");
  const [isIdentifying, setIsIdentifying] = useState(false);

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

  const loadPeople = useCallback(async () => {
    if (!peopleAPI || !peopleAPI.list) return;
    try {
      setLoadingPeople(true);
      setPeopleError(null);
      if (!activeMemSpaceId) {
        setPeople([]);
        return;
      }
      const data = await peopleAPI.list(activeMemSpaceId);
      const confirmed = (Array.isArray(data) ? data : []).filter((person) => !isPlaceholderPerson(person));
      setPeople(confirmed);
    } catch (err) {
      setPeopleError(err.message || "Failed to load people");
      setPeople([]);
    } finally {
      setLoadingPeople(false);
    }
  }, [activeMemSpaceId]);

  const loadFaces = useCallback(async () => {
    try {
      setLoadingFaces(true);
      setFacesError(null);
      if (!activeMemSpaceId) {
        setFaceClusters([]);
        setFaceCounts({ total: 0, identified: 0, unidentified: 0 });
        return;
      }
      const response = await facesAPI.list(activeMemSpaceId);
      const clusters = Array.isArray(response?.clusters) ? response.clusters : [];
      setFaceClusters(clusters);
      setFaceCounts(response?.counts || {
        total: clusters.length,
        identified: clusters.filter((cluster) => cluster.personId).length,
        unidentified: clusters.filter((cluster) => !cluster.personId).length,
      });
    } catch (err) {
      setFacesError(err.message || "Failed to load face clusters");
      setFaceClusters([]);
      setFaceCounts({ total: 0, identified: 0, unidentified: 0 });
    } finally {
      setLoadingFaces(false);
    }
  }, [activeMemSpaceId]);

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
    loadPeople();
    loadFaces();
  }, [fetchFriends, fetchRequests, loadFaces, loadPeople]);

  // Sync on global friendship change event
  useEffect(() => {
    const handleFriendshipChange = () => {
      fetchFriends();
      fetchRequests();
    };

    window.addEventListener("mw-friendship-changed", handleFriendshipChange);
    return () => window.removeEventListener("mw-friendship-changed", handleFriendshipChange);
  }, [fetchFriends, fetchRequests]);

  useEffect(() => {
    if (mainTab === "faces") {
      loadFaces();
    }
  }, [mainTab, loadFaces]);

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

  const handleClusterIdentify = async ({ name, relationship, notes }) => {
    if (!selectedCluster) return;
    try {
      setIsIdentifying(true);
      setIdentifyError("");
      await facesAPI.identify(selectedCluster.clusterId, activeMemSpaceId, {
        name,
        relationship,
        notes,
      });
      success("Face cluster identified.");
      setSelectedCluster(null);
      await Promise.all([loadFaces(), loadPeople()]);
    } catch (err) {
      setIdentifyError(err.message || "Failed to identify face cluster");
      toastError(err.message || "Failed to identify face cluster");
    } finally {
      setIsIdentifying(false);
    }
  };

  return (
    <AppLayout title="People & Friends" subtitle="CONNECT AND SHARE MEMORIES">
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          marginBottom: "14px",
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
            gap: "4px",
          }}
        >
          <button
            type="button"
            onClick={() => setMainTab("people")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "7px 16px",
              borderRadius: "10px",
              border: "none",
              background: mainTab === "people" ? "var(--accent-gradient, #a855f7)" : "transparent",
              color: mainTab === "people" ? "#ffffff" : "var(--text-secondary)",
              fontWeight: "600",
              fontSize: "0.88rem",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <Users size={15} strokeWidth={2} />
            <span>People</span>
          </button>

          <button
            type="button"
            onClick={() => setMainTab("faces")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "7px 16px",
              borderRadius: "10px",
              border: "none",
              background: mainTab === "faces" ? "var(--accent-gradient, #a855f7)" : "transparent",
              color: mainTab === "faces" ? "#ffffff" : "var(--text-secondary)",
              fontWeight: "600",
              fontSize: "0.88rem",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <UserCheck size={15} strokeWidth={2} />
            <span>Faces</span>
          </button>
        </div>
      </div>

      {mainTab === "people" && (
        <div
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-color)",
            borderRadius: "18px",
            padding: "20px",
            boxShadow: "0 4px 18px rgba(0,0,0,0.04)",
            marginBottom: "20px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", alignItems: "center", marginBottom: "14px" }}>
            <div>
              <h3 style={{ margin: "0 0 4px", color: "var(--text-primary)", fontSize: "1.05rem" }}>Identified people</h3>
              <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                Confirmed people in this memory space. These are the same people used in memory details.
              </p>
            </div>
            <div style={{ color: "var(--text-muted)", fontSize: "0.9rem", whiteSpace: "nowrap" }}>
              {people.length} total
            </div>
          </div>

          {peopleError && (
            <div style={{ color: "var(--color-danger)", fontSize: "0.9rem", background: "var(--color-danger-bg)", border: "1px solid var(--color-danger-border)", borderRadius: "12px", padding: "12px 14px", marginBottom: "14px" }}>
              {peopleError}
            </div>
          )}

          {loadingPeople ? (
            <div style={{ textAlign: "center", padding: "28px 0", color: "var(--text-secondary)", display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
              <Loader2 size={28} className="spin" style={{ color: "var(--accent-primary)" }} />
              <p style={{ margin: 0, fontSize: "0.9rem" }}>Loading people...</p>
            </div>
          ) : people.length === 0 ? (
            <div
              style={{
                background: "var(--bg-tertiary)",
                border: "1px dashed var(--border-color)",
                borderRadius: "14px",
                padding: "24px",
                textAlign: "center",
                color: "var(--text-secondary)",
              }}
            >
              No identified people yet. Use the Faces tab to confirm a face cluster.
            </div>
          ) : (
            <div className="people-page-grid">
              {people.map((person) => (
                <PersonCard key={person.key || person._id} person={person} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tabs Navigation */}
      <div
        style={{
          display: mainTab === "people" ? "flex" : "none",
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
      {mainTab === "people" && activeTab === "friends" && (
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
      {mainTab === "people" && activeTab === "requests" && (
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
      {mainTab === "people" && activeTab === "discover" && (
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

      {mainTab === "faces" && (
        <div style={{ maxWidth: "var(--container-lg)", margin: "0 auto" }}>
          <div
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-color)",
              borderRadius: "18px",
              padding: "20px",
              boxShadow: "0 4px 18px rgba(0,0,0,0.04)",
              marginBottom: "18px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
              <div>
                <h3 style={{ margin: "0 0 4px", color: "var(--text-primary)", fontSize: "1.1rem" }}>Faces</h3>
                <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                  AI-derived face clusters from actual stored detections. Identify a cluster to attach it to a real person.
                </p>
              </div>
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <span style={{ background: "var(--accent-transparent)", color: "var(--accent-primary)", padding: "6px 10px", borderRadius: "999px", fontSize: "0.8rem", fontWeight: "700" }}>
                  {faceCounts.total} clusters
                </span>
                <span style={{ background: "rgba(16, 185, 129, 0.12)", color: "#10b981", padding: "6px 10px", borderRadius: "999px", fontSize: "0.8rem", fontWeight: "700" }}>
                  {faceCounts.identified} identified
                </span>
                <span style={{ background: "rgba(245, 158, 11, 0.12)", color: "#d97706", padding: "6px 10px", borderRadius: "999px", fontSize: "0.8rem", fontWeight: "700" }}>
                  {faceCounts.unidentified} pending
                </span>
              </div>
            </div>
          </div>

          {facesError && (
            <div
              style={{
                color: "var(--color-danger)",
                fontSize: "var(--text-sm)",
                textAlign: "center",
                padding: "16px",
                background: "var(--color-danger-bg)",
                border: "1px solid var(--color-danger-border)",
                borderRadius: "12px",
                marginBottom: "16px",
              }}
            >
              We couldn&apos;t load face data right now. {facesError}
            </div>
          )}

          {loadingFaces && (
            <div
              style={{
                textAlign: "center",
                padding: "48px 24px",
                color: "var(--text-secondary)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "12px",
              }}
            >
              <Loader2 size={30} className="spin" style={{ color: "var(--accent-primary)" }} />
              <p style={{ margin: 0, fontSize: "0.95rem" }}>Finding faces...</p>
            </div>
          )}

          {!loadingFaces && !facesError && faceClusters.length === 0 && (
            <div
              style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-color)",
                borderRadius: "16px",
                padding: "40px 28px",
                textAlign: "center",
                color: "var(--text-secondary)",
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
                  margin: "0 auto 14px",
                }}
              >
                <UserCheck size={24} strokeWidth={1.75} style={{ color: "var(--accent-primary)" }} />
              </div>
              <h3 style={{ margin: "0 0 8px", color: "var(--text-primary)", fontSize: "1.1rem" }}>
                No faces found yet
              </h3>
              <p style={{ margin: 0, lineHeight: "1.5" }}>
                Once the AI pipeline detects face embeddings for this memory space, the clusters will appear here.
              </p>
            </div>
          )}

          {!loadingFaces && !facesError && faceClusters.length > 0 && faceCounts.unidentified === 0 && (
            <div
              style={{
                background: "rgba(16, 185, 129, 0.08)",
                color: "#0f766e",
                border: "1px solid rgba(16, 185, 129, 0.18)",
                padding: "12px 14px",
                borderRadius: "12px",
                marginBottom: "16px",
                fontWeight: "600",
              }}
            >
              All detected faces have been identified.
            </div>
          )}

          {!loadingFaces && !facesError && faceClusters.length > 0 && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                gap: "16px",
              }}
            >
              {faceClusters.map((cluster) => (
                <FaceClusterCard
                  key={cluster.clusterId}
                  cluster={cluster}
                  onIdentify={(nextCluster) => {
                    setSelectedCluster(nextCluster);
                    setIdentifyError("");
                  }}
                  onOpenPerson={(personKey) => navigate(`/people/${personKey}`)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <FaceIdentificationModal
        cluster={selectedCluster}
        isOpen={Boolean(selectedCluster)}
        onClose={() => {
          if (!isIdentifying) {
            setSelectedCluster(null);
            setIdentifyError("");
          }
        }}
        onSubmit={handleClusterIdentify}
        isSubmitting={isIdentifying}
        errorMessage={identifyError}
      />
    </AppLayout>
  );
}

export default PeoplePage;
