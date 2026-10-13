import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Users, UserPlus, Clock, UserCheck, Inbox, Loader2, Sparkles, EyeOff, RotateCcw } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import PersonCard from "../components/memory/PersonCard";
import FriendActionButton from "../components/common/FriendActionButton";
import { useMemSpace } from "../context/MemSpaceContext";
import { friendsAPI, usersAPI, peopleAPI, facesAPI } from "../services/api";
import { useToast } from "../context/ToastContext";
import { getDefaultAvatar } from "../utils/avatar";

const relationshipOptions = [
  { value: "", label: "Select relationship..." },
  { value: "Sister", label: "Sister" },
  { value: "Brother", label: "Brother" },
  { value: "Mother", label: "Mother" },
  { value: "Father", label: "Father" },
  { value: "Friend", label: "Friend" },
  { value: "Partner", label: "Partner" },
  { value: "Spouse", label: "Spouse" },
  { value: "Family", label: "Family" },
  { value: "Sibling", label: "Sibling" },
  { value: "Parent", label: "Parent" },
  { value: "Child", label: "Child" },
  { value: "Relative", label: "Relative" },
  { value: "Colleague", label: "Colleague" },
  { value: "Classmate", label: "Classmate" },
  { value: "Other", label: "Other" },
];

const isPlaceholderPerson = (person) => /^unknown person/i.test((person?.name || "").trim());

function FaceThumbnail({ src, boundingBox, alt = "Face" }) {
  const [imgDims, setImgDims] = useState(null);
  const [hasError, setHasError] = useState(false);

  if (!src || hasError) {
    return (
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
    );
  }

  let imgStyle = {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    objectPosition: "center center",
    display: "block",
  };

  const validBox = Array.isArray(boundingBox) && boundingBox.length === 4 && boundingBox.some((v) => Number(v) > 0);

  if (imgDims && validBox) {
    const { naturalWidth, naturalHeight } = imgDims;
    let x1 = Number(boundingBox[0]) || 0;
    let y1 = Number(boundingBox[1]) || 0;
    let x2 = Number(boundingBox[2]) || 0;
    let y2 = Number(boundingBox[3]) || 0;

    // Convert normalized [0..1] to pixel values if required
    if (x2 <= 1.0 && y2 <= 1.0 && naturalWidth > 1) {
      x1 *= naturalWidth;
      x2 *= naturalWidth;
      y1 *= naturalHeight;
      y2 *= naturalHeight;
    }

    const fw = Math.max(10, x2 - x1);
    const fh = Math.max(10, y2 - y1);
    const cx = x1 + fw / 2;
    const cy = y1 + fh / 2;

    // Generous crop with 45% margin around the face for natural hair and chin framing
    const cropSize = Math.max(fw, fh) * 1.5;
    const cropX = Math.max(0, Math.min(naturalWidth - cropSize, cx - cropSize / 2));
    const cropY = Math.max(0, Math.min(naturalHeight - cropSize, cy - cropSize / 2));
    const finalSize = Math.max(1, cropSize);

    imgStyle = {
      position: "absolute",
      width: `${(naturalWidth / finalSize) * 100}%`,
      height: `${(naturalHeight / finalSize) * 100}%`,
      left: `-${(cropX / finalSize) * 100}%`,
      top: `-${(cropY / finalSize) * 100}%`,
      maxWidth: "none",
      maxHeight: "none",
      display: "block",
    };
  }

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>
      <img
        src={src}
        alt={alt}
        onLoad={(e) => {
          const { naturalWidth, naturalHeight } = e.currentTarget;
          if (naturalWidth && naturalHeight) {
            setImgDims({ naturalWidth, naturalHeight });
          }
        }}
        onError={() => setHasError(true)}
        style={imgStyle}
      />
    </div>
  );
}

function FaceClusterCard({ cluster, onIdentify, onOpenPerson, onIgnore, onUnignore }) {
  const representative = cluster.representativeFace || {};
  const imageSrc = representative.thumbnailUrl || representative.url || "";
  const boundingBox = representative.boundingBox || representative.bounding_box;
  const isIgnored = Boolean(cluster.isIgnored);
  const identified = Boolean(!isIgnored && cluster.personId && cluster.personName && !isPlaceholderPerson({ name: cluster.personName }));

  const displayName = isIgnored
    ? (cluster.personName || "Ignored face")
    : identified
    ? cluster.personName
    : "Unidentified face cluster";

  const badgeText = isIgnored
    ? "Ignored Face"
    : identified
    ? `${cluster.personName}${cluster.relationship ? ` (${cluster.relationship})` : ""}`
    : "Identify Face";

  return (
    <div
      onClick={() => {
        if (isIgnored) {
          onUnignore?.(cluster);
        } else if (identified) {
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
          if (isIgnored) {
            onUnignore?.(cluster);
          } else if (identified) {
            onOpenPerson?.(cluster.personId);
          } else {
            onIdentify?.(cluster);
          }
        }
      }}
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        textAlign: "left",
        background: "var(--bg-card)",
        border: isIgnored
          ? "1px dashed var(--border-color)"
          : identified
          ? "1px solid var(--accent-border)"
          : "1px solid var(--border-color)",
        opacity: isIgnored ? 0.78 : 1,
        borderRadius: "18px",
        overflow: "hidden",
        cursor: "pointer",
        boxShadow: "0 4px 18px rgba(0,0,0,0.04)",
        transition: "transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease, opacity 0.2s ease",
      }}
      onMouseOver={(e) => {
        e.currentTarget.style.transform = "translateY(-3px)";
        e.currentTarget.style.boxShadow = "0 12px 28px rgba(0,0,0,0.08)";
        if (isIgnored) e.currentTarget.style.opacity = "1";
      }}
      onMouseOut={(e) => {
        e.currentTarget.style.transform = "translateY(0)";
        e.currentTarget.style.boxShadow = "0 4px 18px rgba(0,0,0,0.04)";
        if (isIgnored) e.currentTarget.style.opacity = "0.78";
      }}
    >
      <div style={{ position: "relative", width: "100%", aspectRatio: "1", background: "var(--bg-tertiary)", overflow: "hidden", flexShrink: 0 }}>
        <FaceThumbnail
          src={imageSrc}
          boundingBox={boundingBox}
          alt={cluster.personName || "Face cluster"}
        />
        <div
          title={badgeText}
          style={{
            position: "absolute",
            top: "10px",
            left: "10px",
            maxWidth: "calc(100% - 20px)",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            background: isIgnored
              ? "rgba(100, 116, 139, 0.92)"
              : identified
              ? "rgba(16, 185, 129, 0.92)"
              : "rgba(124, 58, 237, 0.92)",
            color: "#fff",
            fontSize: "11px",
            fontWeight: "700",
            padding: "4px 9px",
            borderRadius: "999px",
            boxShadow: "0 2px 6px rgba(0,0,0,0.2)",
            zIndex: 2,
          }}
        >
          {badgeText}
        </div>

        {typeof representative.orientation === "number" && (
          <div
            style={{
              position: "absolute",
              bottom: "10px",
              right: "10px",
              background: representative.orientation >= 0.70 ? "rgba(15, 23, 42, 0.78)" : "rgba(220, 38, 38, 0.85)",
              color: "#fff",
              fontSize: "10.5px",
              fontWeight: "700",
              padding: "3px 8px",
              borderRadius: "999px",
              backdropFilter: "blur(4px)",
              boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
              border: "1px solid rgba(255,255,255,0.18)",
              zIndex: 2,
            }}
          >
            {Math.round(representative.orientation * 100)}% Camera
          </div>
        )}
      </div>

      <div style={{ padding: "16px 16px 16px", display: "flex", flexDirection: "column", flex: 1, justifyContent: "space-between" }}>
        <div>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "10px", marginBottom: "6px" }}>
            <strong
              title={displayName}
              style={{
                fontSize: "0.96rem",
                fontWeight: "600",
                color: "var(--text-primary)",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                flex: 1,
                minWidth: 0,
              }}
            >
              {displayName}
            </strong>
            <span style={{ fontSize: "0.78rem", color: "var(--text-muted)", flexShrink: 0, whiteSpace: "nowrap" }}>
              {cluster.memoryCount || 0} {cluster.memoryCount === 1 ? "memory" : "memories"}
            </span>
          </div>
          <p
            title={`${cluster.faceCount || 0} appearances${identified && cluster.relationship ? ` · ${cluster.relationship}` : ""}${isIgnored ? " · Won't prompt in further images" : ""}`}
            style={{
              margin: "0 0 14px",
              fontSize: "0.84rem",
              color: "var(--text-secondary)",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {cluster.faceCount || 0} {cluster.faceCount === 1 ? "appearance" : "appearances"}
            {identified && cluster.relationship ? ` · ${cluster.relationship}` : ""}
            {isIgnored && " · Won't prompt in further images"}
          </p>
        </div>

        {isIgnored ? (
          <div style={{ marginTop: "auto" }}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUnignore?.(cluster);
              }}
              className="secondary-button compact"
              style={{ width: "100%", justifyContent: "center", display: "inline-flex", alignItems: "center", gap: "6px" }}
            >
              <RotateCcw size={14} />
              <span>Undo Ignore</span>
            </button>
          </div>
        ) : !identified ? (
          <div style={{ display: "flex", gap: "8px", alignItems: "center", marginTop: "auto" }}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onIdentify?.(cluster);
              }}
              className="primary-button compact"
              style={{ flex: 1, justifyContent: "center", display: "inline-flex", alignItems: "center" }}
            >
              <Sparkles size={14} style={{ marginRight: "6px" }} />
              Identify
            </button>
            <button
              type="button"
              title="Ignore this face in future images"
              onClick={(e) => {
                e.stopPropagation();
                onIgnore?.(cluster);
              }}
              style={{
                padding: "8px 10px",
                borderRadius: "10px",
                border: "1px solid var(--border-color)",
                background: "var(--bg-tertiary)",
                color: "var(--text-muted)",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                transition: "all 0.15s ease",
                flexShrink: 0,
              }}
              onMouseOver={(e) => {
                e.currentTarget.style.color = "#ef4444";
                e.currentTarget.style.borderColor = "rgba(239, 68, 68, 0.4)";
                e.currentTarget.style.background = "rgba(239, 68, 68, 0.08)";
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.color = "var(--text-muted)";
                e.currentTarget.style.borderColor = "var(--border-color)";
                e.currentTarget.style.background = "var(--bg-tertiary)";
              }}
            >
              <EyeOff size={15} />
            </button>
          </div>
        ) : (
          <div style={{ display: "flex", gap: "8px", alignItems: "center", marginTop: "auto" }}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenPerson?.(cluster.personId);
              }}
              className="secondary-button compact"
              style={{
                flex: 1,
                padding: "8px 10px",
                fontSize: "0.82rem",
                fontWeight: "600",
                justifyContent: "center",
                textAlign: "center",
              }}
            >
              View
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onIdentify?.(cluster);
              }}
              className="primary-button compact"
              style={{
                flex: 1.1,
                padding: "8px 10px",
                fontSize: "0.82rem",
                fontWeight: "600",
                justifyContent: "center",
                textAlign: "center",
              }}
            >
              Edit Details
            </button>
            <button
              type="button"
              title="Ignore this face in future images"
              onClick={(e) => {
                e.stopPropagation();
                onIgnore?.(cluster);
              }}
              style={{
                padding: "8px 10px",
                borderRadius: "10px",
                border: "1px solid var(--border-color)",
                background: "var(--bg-tertiary)",
                color: "var(--text-muted)",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                transition: "all 0.15s ease",
                flexShrink: 0,
              }}
              onMouseOver={(e) => {
                e.currentTarget.style.color = "#ef4444";
                e.currentTarget.style.borderColor = "rgba(239, 68, 68, 0.4)";
                e.currentTarget.style.background = "rgba(239, 68, 68, 0.08)";
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.color = "var(--text-muted)";
                e.currentTarget.style.borderColor = "var(--border-color)";
                e.currentTarget.style.background = "var(--bg-tertiary)";
              }}
            >
              <EyeOff size={14} />
            </button>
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
  const isIdentified = Boolean(cluster.personId && cluster.personName && !isPlaceholderPerson({ name: cluster.personName }));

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
          width: "min(100%, 450px)",
          background: "var(--bg-card)",
          borderRadius: "20px",
          border: "1px solid var(--border-color)",
          boxShadow: "0 28px 80px rgba(0,0,0,0.24)",
          overflow: "hidden",
        }}
      >
        <div style={{ padding: "20px 22px 0" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
            <Sparkles size={18} style={{ color: "var(--accent-primary)" }} />
            <h3 style={{ margin: 0, color: "var(--text-primary)", fontSize: "1.2rem", fontWeight: "600" }}>
              {isIdentified ? "Update Person Details" : "Identify Person"}
            </h3>
          </div>
          <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.86rem", lineHeight: "1.4" }}>
            Assign a <strong>Name</strong> and <strong>Relationship</strong> (e.g. <em>Sister</em>, <em>Friend</em>) so MemoryWeaver can recognize them across your memories.
          </p>
        </div>

        <div style={{ padding: "18px 22px 22px", display: "grid", gap: "16px" }}>
          {/* Coherent person summary block */}
          <div
            style={{
              display: "flex",
              gap: "14px",
              alignItems: "center",
              padding: "12px 14px",
              background: "var(--bg-tertiary)",
              borderRadius: "14px",
              border: "1px solid var(--border-color)",
            }}
          >
            <div
              style={{
                width: "74px",
                height: "74px",
                borderRadius: "12px",
                overflow: "hidden",
                border: "1px solid var(--border-color)",
                background: "var(--bg-card)",
                flexShrink: 0,
                position: "relative",
              }}
            >
              <FaceThumbnail
                src={previewSrc}
                boundingBox={representative.boundingBox || representative.bounding_box}
                alt={cluster.personName || "Face preview"}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "3px", minWidth: 0, flex: 1, fontSize: "0.86rem" }}>
              <div style={{ fontWeight: "600", color: "var(--text-primary)" }}>
                {cluster.faceCount || 0} {cluster.faceCount === 1 ? "appearance" : "appearances"}
              </div>
              <div style={{ color: "var(--text-secondary)" }}>
                {cluster.memoryCount || 0} {cluster.memoryCount === 1 ? "memory" : "memories"}
              </div>
              {typeof representative.orientation === "number" && (
                <div
                  style={{
                    color: representative.orientation >= 0.70 ? "#10b981" : "#f59e0b",
                    fontSize: "0.82rem",
                    fontWeight: "600",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                  }}
                >
                  <span>{Math.round(representative.orientation * 100)}% camera-facing</span>
                  <span style={{ fontSize: "0.76rem", opacity: 0.85, fontWeight: "500" }}>
                    {representative.orientation >= 0.70 ? "(Frontal)" : "(Angled)"}
                  </span>
                </div>
              )}
            </div>
          </div>

          {(localError || errorMessage) && (
            <div style={{ color: "var(--color-danger)", fontSize: "0.88rem", background: "var(--color-danger-bg)", border: "1px solid var(--color-danger-border)", borderRadius: "10px", padding: "10px 12px" }}>
              {localError || errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: "grid", gap: "14px" }}>
            <label htmlFor="face-person-name" style={{ display: "grid", gap: "6px" }}>
              <span style={{ fontSize: "0.86rem", fontWeight: "600", color: "var(--text-primary)" }}>Name</span>
              <input
                id="face-person-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter a name"
                autoFocus
                style={{
                  width: "100%",
                  border: "1px solid var(--border-color)",
                  background: "var(--bg-tertiary)",
                  borderRadius: "10px",
                  padding: "10px 12px",
                  color: "var(--text-primary)",
                  outline: "none",
                  fontSize: "0.9rem",
                }}
              />
            </label>

            <label htmlFor="face-person-relationship" style={{ display: "grid", gap: "6px" }}>
              <span style={{ fontSize: "0.86rem", fontWeight: "600", color: "var(--text-primary)" }}>Relationship</span>
              <select
                id="face-person-relationship"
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
                  borderRadius: "10px",
                  padding: "10px 12px",
                  color: "var(--text-primary)",
                  outline: "none",
                  fontSize: "0.9rem",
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
              <label htmlFor="face-custom-relationship" style={{ display: "grid", gap: "6px" }}>
                <span style={{ fontSize: "0.86rem", fontWeight: "600", color: "var(--text-primary)" }}>Custom relationship</span>
                <input
                  id="face-custom-relationship"
                  type="text"
                  value={customRelationship}
                  onChange={(e) => setCustomRelationship(e.target.value)}
                  placeholder="e.g. Mentor"
                  style={{
                    width: "100%",
                    border: "1px solid var(--border-color)",
                    background: "var(--bg-tertiary)",
                    borderRadius: "10px",
                    padding: "10px 12px",
                    color: "var(--text-primary)",
                    outline: "none",
                    fontSize: "0.9rem",
                  }}
                />
              </label>
            )}

            <label htmlFor="face-person-notes" style={{ display: "grid", gap: "6px" }}>
              <span style={{ fontSize: "0.86rem", fontWeight: "600", color: "var(--text-primary)" }}>Details / Notes</span>
              <textarea
                id="face-person-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional notes about this person"
                rows={3}
                style={{
                  width: "100%",
                  resize: "vertical",
                  minHeight: "85px",
                  border: "1px solid var(--border-color)",
                  background: "var(--bg-tertiary)",
                  borderRadius: "10px",
                  padding: "10px 12px",
                  color: "var(--text-primary)",
                  outline: "none",
                  fontSize: "0.9rem",
                }}
              />
            </label>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", paddingTop: "6px" }}>
              <button type="button" className="secondary-button compact" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="primary-button compact" disabled={isSubmitting}>
                {isSubmitting
                  ? (isIdentified ? "Saving..." : "Identifying...")
                  : (isIdentified ? "Save Changes" : "Identify")}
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
  const [faceOrientationFilter, setFaceOrientationFilter] = useState("frontal"); // "frontal" | "all"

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

  const ignoredFaceClusters = faceClusters.filter((c) => c.isIgnored);
  const activeFaceClusters = faceClusters.filter((c) => !c.isIgnored);
  const frontalFaceClusters = activeFaceClusters.filter((c) => {
    const ori = c.representativeFace?.orientation;
    return typeof ori === "number" ? ori >= 0.70 : true;
  });

  const displayedFaceClusters =
    faceOrientationFilter === "ignored"
      ? ignoredFaceClusters
      : faceOrientationFilter === "all"
      ? activeFaceClusters
      : frontalFaceClusters;

  const handleIgnoreCluster = async (cluster) => {
    try {
      await facesAPI.ignore(cluster.clusterId, activeMemSpaceId, true);
      success("Face ignored. Similar faces will be ignored in future images.");
      await loadFaces();
    } catch (err) {
      toastError(err.message || "Failed to ignore face");
    }
  };

  const handleUnignoreCluster = async (cluster) => {
    try {
      await facesAPI.ignore(cluster.clusterId, activeMemSpaceId, false);
      success("Face restored to active list.");
      await loadFaces();
    } catch (err) {
      toastError(err.message || "Failed to restore face");
    }
  };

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
            <span>Friends</span>
            {friends.length > 0 && (
              <span
                style={{
                  background: mainTab === "people" ? "rgba(255,255,255,0.25)" : "var(--bg-tertiary)",
                  color: mainTab === "people" ? "#ffffff" : "var(--text-primary)",
                  padding: "1px 7px",
                  borderRadius: "10px",
                  fontSize: "11px",
                  fontWeight: "700",
                }}
              >
                {friends.length}
              </span>
            )}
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
            <span>Recognized Faces</span>
          </button>
        </div>
      </div>



      {mainTab === "people" && (
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            gap: "8px",
            marginBottom: "20px",
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab("friends")}
            style={{
              padding: "7px 16px",
              borderRadius: "10px",
              border: activeTab === "friends" ? "1px solid var(--accent-border)" : "1px solid transparent",
              background: activeTab === "friends" ? "var(--accent-transparent)" : "transparent",
              color: activeTab === "friends" ? "var(--accent-primary)" : "var(--text-secondary)",
              fontWeight: "600",
              fontSize: "0.85rem",
              cursor: "pointer",
            }}
          >
            Friends ({friends.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("requests")}
            style={{
              padding: "7px 16px",
              borderRadius: "10px",
              border: activeTab === "requests" ? "1px solid var(--accent-border)" : "1px solid transparent",
              background: activeTab === "requests" ? "var(--accent-transparent)" : "transparent",
              color: activeTab === "requests" ? "var(--accent-primary)" : "var(--text-secondary)",
              fontWeight: "600",
              fontSize: "0.85rem",
              cursor: "pointer",
            }}
          >
            Requests {incomingCount > 0 ? `(${incomingCount})` : ""}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("discover")}
            style={{
              padding: "7px 16px",
              borderRadius: "10px",
              border: activeTab === "discover" ? "1px solid var(--accent-border)" : "1px solid transparent",
              background: activeTab === "discover" ? "var(--accent-transparent)" : "transparent",
              color: activeTab === "discover" ? "var(--accent-primary)" : "var(--text-secondary)",
              fontWeight: "600",
              fontSize: "0.85rem",
              cursor: "pointer",
            }}
          >
            Find People
          </button>
        </div>
      )}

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
                margin: "0 auto 16px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <span>{friendsError}</span>
              <button
                type="button"
                className="secondary-button compact"
                onClick={fetchFriends}
                style={{ fontSize: "0.8rem", padding: "4px 12px" }}
              >
                Retry
              </button>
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
                marginBottom: "20px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <span>{requestsError}</span>
              <button
                type="button"
                className="secondary-button compact"
                onClick={fetchRequests}
                style={{ fontSize: "0.8rem", padding: "4px 12px" }}
              >
                Retry
              </button>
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
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                  <Sparkles size={18} style={{ color: "var(--accent-primary)" }} />
                  <h3 style={{ margin: 0, color: "var(--text-primary)", fontSize: "1.15rem" }}>Recognized Faces</h3>
                </div>
                <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem" }}>
                  AI-detected faces from your memory photos. Identify them and specify their relationship (e.g. Sister, Friend) to help MemoryWeaver organize your moments and stories.
                </p>
              </div>
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
                <span style={{ background: "var(--accent-transparent)", color: "var(--accent-primary)", padding: "6px 10px", borderRadius: "999px", fontSize: "0.8rem", fontWeight: "700" }}>
                  {activeFaceClusters.length} active
                </span>
                <span style={{ background: "rgba(16, 185, 129, 0.12)", color: "#10b981", padding: "6px 10px", borderRadius: "999px", fontSize: "0.8rem", fontWeight: "700" }}>
                  {activeFaceClusters.filter((c) => c.personId).length} identified
                </span>
                <span style={{ background: "rgba(245, 158, 11, 0.12)", color: "#d97706", padding: "6px 10px", borderRadius: "999px", fontSize: "0.8rem", fontWeight: "700" }}>
                  {activeFaceClusters.filter((c) => !c.personId).length} pending
                </span>
                {ignoredFaceClusters.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFaceOrientationFilter("ignored")}
                    style={{
                      background: faceOrientationFilter === "ignored" ? "rgba(100, 116, 139, 0.25)" : "rgba(100, 116, 139, 0.12)",
                      color: "#64748b",
                      border: "none",
                      padding: "6px 10px",
                      borderRadius: "999px",
                      fontSize: "0.8rem",
                      fontWeight: "700",
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "5px",
                    }}
                  >
                    <EyeOff size={13} />
                    <span>{ignoredFaceClusters.length} ignored</span>
                  </button>
                )}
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
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <span>We couldn&apos;t load face data right now. {facesError}</span>
              <button
                type="button"
                className="secondary-button compact"
                onClick={loadFaces}
                style={{ fontSize: "0.8rem", padding: "4px 12px" }}
              >
                Retry
              </button>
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
            <>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "16px",
                  flexWrap: "wrap",
                  gap: "12px",
                }}
              >
                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={() => setFaceOrientationFilter("frontal")}
                    style={{
                      padding: "7px 14px",
                      borderRadius: "10px",
                      border: faceOrientationFilter === "frontal" ? "1px solid var(--accent-primary)" : "1px solid var(--border-color)",
                      background: faceOrientationFilter === "frontal" ? "var(--accent-transparent)" : "var(--bg-tertiary)",
                      color: faceOrientationFilter === "frontal" ? "var(--accent-primary)" : "var(--text-secondary)",
                      fontSize: "0.84rem",
                      fontWeight: "600",
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <span>Facing Camera (70%–100%)</span>
                    <span
                      style={{
                        background: faceOrientationFilter === "frontal" ? "var(--accent-primary)" : "var(--border-color)",
                        color: faceOrientationFilter === "frontal" ? "#ffffff" : "var(--text-primary)",
                        padding: "1px 7px",
                        borderRadius: "10px",
                        fontSize: "11px",
                        fontWeight: "700",
                      }}
                    >
                      {frontalFaceClusters.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFaceOrientationFilter("all")}
                    style={{
                      padding: "7px 14px",
                      borderRadius: "10px",
                      border: faceOrientationFilter === "all" ? "1px solid var(--accent-primary)" : "1px solid var(--border-color)",
                      background: faceOrientationFilter === "all" ? "var(--accent-transparent)" : "var(--bg-tertiary)",
                      color: faceOrientationFilter === "all" ? "var(--accent-primary)" : "var(--text-secondary)",
                      fontSize: "0.84rem",
                      fontWeight: "600",
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <span>All Active</span>
                    <span
                      style={{
                        background: faceOrientationFilter === "all" ? "var(--accent-primary)" : "var(--border-color)",
                        color: faceOrientationFilter === "all" ? "#ffffff" : "var(--text-primary)",
                        padding: "1px 7px",
                        borderRadius: "10px",
                        fontSize: "11px",
                        fontWeight: "700",
                      }}
                    >
                      {activeFaceClusters.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFaceOrientationFilter("ignored")}
                    style={{
                      padding: "7px 14px",
                      borderRadius: "10px",
                      border: faceOrientationFilter === "ignored" ? "1px solid #64748b" : "1px solid var(--border-color)",
                      background: faceOrientationFilter === "ignored" ? "rgba(100, 116, 139, 0.18)" : "var(--bg-tertiary)",
                      color: faceOrientationFilter === "ignored" ? "var(--text-primary)" : "var(--text-secondary)",
                      fontSize: "0.84rem",
                      fontWeight: "600",
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <EyeOff size={14} />
                    <span>Ignored Faces</span>
                    {ignoredFaceClusters.length > 0 && (
                      <span
                        style={{
                          background: faceOrientationFilter === "ignored" ? "#64748b" : "var(--border-color)",
                          color: "#ffffff",
                          padding: "1px 7px",
                          borderRadius: "10px",
                          fontSize: "11px",
                          fontWeight: "700",
                        }}
                      >
                        {ignoredFaceClusters.length}
                      </span>
                    )}
                  </button>
                </div>

                <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                  {faceOrientationFilter === "ignored"
                    ? "Viewing ignored faces. Similar faces won't be prompted in future images. Click 'Undo Ignore' to restore."
                    : faceOrientationFilter === "frontal"
                    ? "Showing frontal faces (70%–100% camera orientation)"
                    : "Showing all detected active face angles"}
                </div>
              </div>

              {displayedFaceClusters.length === 0 ? (
                <div
                  style={{
                    background: "var(--bg-card)",
                    border: "1px dashed var(--border-color)",
                    borderRadius: "16px",
                    padding: "36px 20px",
                    textAlign: "center",
                    color: "var(--text-secondary)",
                  }}
                >
                  <p style={{ margin: "0 0 12px", fontSize: "0.95rem" }}>
                    {faceOrientationFilter === "ignored"
                      ? "No ignored faces yet. You can click the ignore icon on any face card to hide it and ignore similar faces in future images."
                      : "No faces found matching the 70%–100% camera orientation criteria."}
                  </p>
                  {faceOrientationFilter !== "all" && (
                    <button
                      type="button"
                      className="secondary-button compact"
                      onClick={() => setFaceOrientationFilter("all")}
                    >
                      View all active faces
                    </button>
                  )}
                </div>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                    gap: "16px",
                  }}
                >
                  {displayedFaceClusters.map((cluster) => (
                    <FaceClusterCard
                      key={cluster.clusterId}
                      cluster={cluster}
                      onIdentify={(nextCluster) => {
                        setSelectedCluster(nextCluster);
                        setIdentifyError("");
                      }}
                      onOpenPerson={(personKey) => {
                        const representative = cluster.representativeFace || {};
                        navigate(`/people/${personKey}`, {
                          state: {
                            personData: {
                              key: personKey,
                              id: personKey,
                              name: cluster.personName,
                              relation: cluster.relationship,
                              bio: cluster.notes,
                              avatar: representative.thumbnailUrl || representative.url || "",
                              sharedMemories: cluster.memoryIds || [],
                              sharedMemoriesCount: cluster.memoryCount || 0,
                              photosCount: cluster.faceCount || 0,
                              faceCount: cluster.faceCount || 0,
                            },
                          },
                        });
                      }}
                      onIgnore={handleIgnoreCluster}
                      onUnignore={handleUnignoreCluster}
                    />
                  ))}
                </div>
              )}
            </>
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
