import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, FolderOpen, Image, UsersRound, MapPin, Clock, Trash2, ArrowRight, Image as ImageIcon, Sparkles, Lock } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import AddMemoryModal from "../components/common/AddMemoryModal";
import { normalizeMemoryRecord, isMemoryReady } from "../utils/media";
import { useMemSpace } from "../context/MemSpaceContext";
import { useToast } from "../context/ToastContext";
import { memoriesAPI, documentsAPI, authAPI } from "../services/api";
import ctaBackground from "../assets/CTA_Background.png";

// IndexedDB helpers for draft file deletion
const DB_NAME = "MemoryWeaverDrafts";
const DB_VERSION = 1;
const STORE_NAME = "draftFiles";

const initDB = () => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
  });
};

const deleteDraftFiles = async (fileIds) => {
  const db = await initDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([STORE_NAME], "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    fileIds.forEach(id => store.delete(id));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
};

function DashboardPage() {
  const navigate = useNavigate();
  const { filterMemory, activeMemSpace, resolvedActiveMemSpaceId, initState } = useMemSpace();
  const { success, error, info } = useToast();
  const [memories, setMemories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [stats, setStats] = useState(null);

  const [statsLoading, setStatsLoading] = useState(false);
  const [drafts, setDrafts] = useState([]);
  const [backendInProgress, setBackendInProgress] = useState([]);
  const [inProgressDocuments, setInProgressDocuments] = useState([]);
  const [selectedDraft, setSelectedDraft] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [draftToDelete, setDraftToDelete] = useState(null);


  const renderIcon = (icon) => {
    // Lucide React component - safely render it
    if (typeof icon === "function") {
      const IconComponent = icon;
      return <IconComponent size={24} strokeWidth={2} />;
    }

    // Handle React component objects (like Lucide components)
    if (icon && typeof icon === "object" && icon.$$typeof) {
      try {
        const IconComponent = icon;
        return <IconComponent size={24} strokeWidth={2} />;
      } catch (e) {
        console.warn("Failed to render icon component:", e);
      }
    }

    // Custom MemSpaces normally store an emoji/string icon
    if (typeof icon === "string") {
      return icon;
    }

    // Safe fallback
    return "📁";
  };

  // Keep filterMemory in a ref so we can access the latest version without
  // making it a dependency of the fetch effect (it's stable via useCallback now,
  // but keeping it as a ref is the safest pattern).
  const filterMemoryRef = useRef(filterMemory);
  useEffect(() => { filterMemoryRef.current = filterMemory; }, [filterMemory]);

  useEffect(() => {
    let cancelled = false;

    const fetchMemories = async () => {
      // While MemSpaces are still initializing, keep loading=true so the
      // dashboard never flashes "No memory space selected".
      if (initState === "idle" || initState === "loading") {
        setLoading(true);
        return;
      }

      // MemSpaces have loaded. If there's no active space (user has none yet),
      // stop loading and let the empty state render.
      if (!resolvedActiveMemSpaceId) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setApiError(null);
        // Document progress is secondary to memory cards. Start it alongside
        // the primary request so it never adds a sequential wait to the page.
        const documentsRequest = documentsAPI.list(resolvedActiveMemSpaceId)
          .then((docData) => {
            if (!cancelled && Array.isArray(docData)) {
              setInProgressDocuments(docData.filter((d) => ["uploaded", "processing"].includes(d.status)));
            }
          })
          .catch(() => {
            // Documents are optional on the dashboard.
          });

        const data = await memoriesAPI.list(resolvedActiveMemSpaceId);
        if (cancelled) return;
        const normalized = data.map((m) => ({ ...m, id: m._id }));
        const filtered = normalized.filter(filterMemoryRef.current);
        const readyMemories = filtered.filter(m => isMemoryReady(m));
        const inProgressMemories = filtered.filter(m => !isMemoryReady(m));
        setMemories(readyMemories);
        setBackendInProgress(inProgressMemories);
        void documentsRequest;
      } catch (err) {
        if (cancelled) return;
        console.error("Failed to fetch memories for dashboard", err);
        setApiError(err.message || "Failed to load memories");
        setMemories([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchMemories();
    return () => { cancelled = true; };
  }, [resolvedActiveMemSpaceId, initState]);


  const backendInProgressRef = useRef(backendInProgress);
  useEffect(() => { backendInProgressRef.current = backendInProgress; }, [backendInProgress]);

  const inProgressDocsRef = useRef(inProgressDocuments);
  useEffect(() => { inProgressDocsRef.current = inProgressDocuments; }, [inProgressDocuments]);

  const fetchStats = useCallback(async (spaceId = resolvedActiveMemSpaceId) => {
    if (!spaceId) {
      setStats(null);
      return;
    }

    try {
      setStatsLoading(true);
      const data = await authAPI.getStatistics(spaceId);
      // Map API response to match expected field names
      setStats({
        memories: data?.totalMemories || 0,
        media: data?.totalMediaFiles || 0,
        people: data?.totalPeople || 0,
        places: data?.totalPlaces || 0
      });
    } catch (err) {
      console.error("Failed to fetch statistics", err);
      // Fallback: keep previous stats or empty counts
      setStats(prev => prev || { memories: 0, media: 0, people: 0, places: 0 });
    } finally {
      setStatsLoading(false);
    }
  }, [resolvedActiveMemSpaceId]);

  useEffect(() => {
    fetchStats(resolvedActiveMemSpaceId);
  }, [resolvedActiveMemSpaceId, fetchStats]);

  // Load drafts from localStorage
  useEffect(() => {
    const loadDrafts = () => {
      try {
        const savedDrafts = localStorage.getItem('memoryweaver-drafts');
        if (savedDrafts) {
          const drafts = JSON.parse(savedDrafts);
          setDrafts(drafts);
        }
      } catch (err) {
        console.error("Failed to load drafts", err);
        setDrafts([]);
      }
    };
    loadDrafts();

    // Listen for draft changes
    const handleDraftChange = () => loadDrafts();
    window.addEventListener('mw-draft-changed', handleDraftChange);
    return () => window.removeEventListener('mw-draft-changed', handleDraftChange);
  }, []);

  // Poll in-progress memories and documents until they complete processing and become ready
  useEffect(() => {
    if (!resolvedActiveMemSpaceId) return;

    const interval = setInterval(async () => {
      const hasActiveMemories = backendInProgressRef.current.some(
        (memory) => !["Ready", "Failed"].includes(memory.status)
      );
      const hasActiveDocs = inProgressDocsRef.current.some(
        (doc) => ["uploaded", "processing"].includes(doc.status)
      );
      if (!hasActiveMemories && !hasActiveDocs) return;

      try {
        const data = await memoriesAPI.list(resolvedActiveMemSpaceId);
        const normalized = data.map((m) => ({ ...m, id: m._id }));
        const filtered = normalized.filter(filterMemoryRef.current);
        const readyMemories = filtered.filter(m => isMemoryReady(m));
        const inProgressMemories = filtered.filter(m => !isMemoryReady(m));

        // Only update state if count or statuses have actually changed
        setBackendInProgress(prev => {
          const prevKey = prev.map(m => `${m.id || m._id}:${m.status}:${m.pipelineProgress?.overallProgress || 0}`).join('|');
          const nextKey = inProgressMemories.map(m => `${m.id || m._id}:${m.status}:${m.pipelineProgress?.overallProgress || 0}`).join('|');
          if (prevKey !== nextKey) {
            // Also update ready memories and stats if an item completed
            setMemories(readyMemories);
            fetchStats(resolvedActiveMemSpaceId);
            return inProgressMemories;
          }
          return prev;
        });

        const docData = await documentsAPI.list(resolvedActiveMemSpaceId).catch(() => []);
        if (Array.isArray(docData)) {
          const nextDocs = docData.filter(d => ["uploaded", "processing"].includes(d.status));
          setInProgressDocuments(prev => {
            const prevKey = prev.map(d => `${d._id || d.id}:${d.status}`).join('|');
            const nextKey = nextDocs.map(d => `${d._id || d.id}:${d.status}`).join('|');
            return prevKey !== nextKey ? nextDocs : prev;
          });
        }
      } catch (err) {
        console.error("Failed to poll in-progress items:", err);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [resolvedActiveMemSpaceId, fetchStats]);

  const handleAddMemory = (newMemory) => {
    const normalized = normalizeMemoryRecord({ ...newMemory, id: newMemory._id || newMemory.id });
    if (isMemoryReady(normalized)) {
      setMemories(prev => [normalized, ...prev]);
    } else {
      setBackendInProgress(prev => [normalized, ...prev]);
    }
  };

  // Force render even if loading
  return (
    <>
      <AppLayout title="Welcome back" subtitle={activeMemSpace ? `PERSONAL WORKSPACE: ${activeMemSpace?.name?.toUpperCase()}` : (initState === "ready" ? "No space selected" : "Loading...")} onAddMemory={handleAddMemory}>

        {/* ACTIVE MEMSPACE CONTROL HEADER */}
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "25px",
          padding: "20px 28px",
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          borderRadius: "20px",
          boxShadow: "0 8px 30px rgba(0,0,0,0.02)"
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div style={{
              width: "56px",
              height: "56px",
              borderRadius: "16px",
              background: "var(--accent-transparent)",
              border: "1px solid var(--accent-border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1.5rem"
            }}>
              {renderIcon(activeMemSpace?.icon)}
            </div>
            <div style={{ textAlign: "left" }}>
              <div style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                marginBottom: "4px"
              }}>
                <h4 style={{
                  margin: 0,
                  fontFamily: "DM Serif Display, serif",
                  fontSize: "1.4rem",
                  fontWeight: "400",
                  color: "var(--text-primary)",
                  letterSpacing: "-0.5px"
                }}>
                  {activeMemSpace?.name}
                </h4>
                <span style={{
                  fontSize: "0.75rem",
                  fontWeight: "600",
                  color: "var(--accent-primary)",
                  background: "var(--accent-transparent)",
                  padding: "4px 10px",
                  borderRadius: "20px",
                  border: "1px solid var(--accent-border)"
                }}>
                  ACTIVE
                </span>
              </div>
              <p style={{
                margin: 0,
                fontSize: "0.85rem",
                color: "var(--text-muted)",
                fontWeight: "500"
              }}>
                {activeMemSpace?.description || "Custom memory space"}
              </p>
            </div>
          </div>
        </div>


        {/* LOADING STATE */}
        {
          loading && (
            <div style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              padding: "60px 40px",
              background: "var(--bg-card)",
              border: "1px solid var(--border-color)",
              borderRadius: "20px",
              marginBottom: "30px"
            }}>
              <div style={{
                width: "48px",
                height: "48px",
                borderRadius: "50%",
                border: "3px solid var(--accent-border)",
                borderTopColor: "var(--accent-primary)",
                animation: "spin 1s linear infinite",
                marginBottom: "16px"
              }}></div>
              <p style={{ margin: 0, color: "var(--text-secondary)" }}>Loading memories...</p>

            </div>
          )
        }

        {/* ERROR STATE */}
        {
          apiError && !loading && (
            <div style={{
              padding: "20px",
              background: "rgba(239, 68, 68, 0.1)",
              border: "1px solid rgba(239, 68, 68, 0.3)",
              borderRadius: "12px",
              marginBottom: "30px",
              color: "#ef4444"
            }}>
              {apiError}
            </div>
          )
        }

        {/* NO SPACE SELECTED STATE — only shown AFTER init is complete */}
        {
          !loading && !apiError && initState === "ready" && !resolvedActiveMemSpaceId && (
            <div style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              padding: "60px 40px",
              background: "var(--bg-card)",
              border: "1px solid var(--border-color)",
              borderRadius: "20px",
              marginBottom: "30px",
              textAlign: "center"
            }}>
              <FolderOpen size={48} strokeWidth={1.5} style={{ color: "var(--text-muted)", marginBottom: "16px" }} />
              <h3 style={{ margin: "0 0 8px 0", color: "var(--text-primary)" }}>No memory space selected</h3>
              <p style={{ margin: 0, color: "var(--text-secondary)", marginBottom: "20px" }}>
                Create a memory space to start organizing your memories.
              </p>
              <button
                onClick={() => navigate("/settings")}
                className="primary-button"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "12px 24px"
                }}
              >
                <Plus size={18} strokeWidth={2} />
                Create Space
              </button>
            </div>
          )
        }


        {/* ADD MEMORY HERO SECTION - Show when we have an active space */}
        {
          !loading && !apiError && resolvedActiveMemSpaceId && (
            <section className="dashboard-hero" style={{
              position: "relative",
              minHeight: "380px",
              borderRadius: "24px",
              overflow: "hidden",
              marginBottom: "30px",
              background: "linear-gradient(135deg, #292044 0%, #33275A 50%, #292044 100%)",
              border: "1px solid rgba(168, 85, 247, 0.3)",
              boxShadow: "0 20px 60px rgba(32, 20, 55, 0.4), 0 0 40px rgba(124, 58, 237, 0.15)"
            }}>
              {/* Background Image */}
              <div style={{
                position: "absolute",
                inset: 0,
                backgroundImage: `url('${ctaBackground}')`,
                backgroundSize: "cover",
                backgroundPosition: "center right",
                backgroundRepeat: "no-repeat",
                opacity: "0.35",
                zIndex: 1
              }} />

              {/* Gradient Overlays */}
              <div style={{
                position: "absolute",
                inset: 0,
                background: "radial-gradient(circle at 30% 50%, rgba(168, 85, 247, 0.15) 0%, transparent 50%), radial-gradient(circle at 70% 30%, rgba(244, 199, 161, 0.08) 0%, transparent 40%)",
                zIndex: 2
              }} />

              <div style={{
                position: "absolute",
                inset: 0,
                background: "linear-gradient(to right, rgba(41, 32, 68, 0.85) 0%, rgba(41, 32, 68, 0.4) 50%, transparent 100%)",
                zIndex: 3
              }} />

              {/* Content */}
              <div className="dashboard-hero-content">
                {/* Left Side */}
                <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                  {/* Eyebrow */}
                  <span style={{
                    fontSize: "0.75rem",
                    fontWeight: "600",
                    letterSpacing: "2px",
                    textTransform: "uppercase",
                    color: "#C084FC",
                    marginBottom: "8px"
                  }}>
                    Preserve Your Moments
                  </span>

                  {/* Heading */}
                  <div style={{ marginBottom: "12px" }}>
                    <h2 style={{
                      fontFamily: "DM Serif Display, serif",
                      fontSize: "clamp(2rem, 4vw, 2.8rem)",
                      fontWeight: "400",
                      color: "#ffffff",
                      lineHeight: "1.1",
                      marginBottom: "8px",
                      letterSpacing: "-0.5px"
                    }}>
                      Preserve a moment.
                    </h2>
                    <p style={{
                      fontFamily: "DM Serif Display, serif",
                      fontSize: "clamp(1.5rem, 3vw, 2rem)",
                      fontWeight: "400",
                      fontStyle: "italic",
                      color: "#C084FC",
                      lineHeight: "1.2",
                      textShadow: "0 0 30px rgba(192, 132, 252, 0.3)"
                    }}>
                      Cherish forever.
                    </p>
                  </div>

                  {/* Supporting Copy */}
                  <p style={{
                    fontSize: "1rem",
                    color: "rgba(255, 255, 255, 0.75)",
                    lineHeight: "1.6",
                    maxWidth: "520px",
                    marginBottom: "20px"
                  }}>
                    Bring photos, videos, and stories together into a single memory before it gets lost in the noise.
                  </p>

                  {/* Feature Indicators */}
                  <div style={{
                    display: "flex",
                    gap: "24px",
                    flexWrap: "wrap"
                  }}>
                    <div style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}>
                      <div style={{
                        width: "32px",
                        height: "32px",
                        borderRadius: "8px",
                        background: "rgba(168, 85, 247, 0.15)",
                        border: "1px solid rgba(168, 85, 247, 0.3)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0
                      }}>
                        <ImageIcon size={16} strokeWidth={2} style={{ color: "#C084FC" }} />
                      </div>
                      <div>
                        <div style={{ fontSize: "0.85rem", fontWeight: "600", color: "#ffffff", marginBottom: "2px" }}>Any Media</div>
                        <div style={{ fontSize: "0.75rem", color: "rgba(255, 255, 255, 0.6)" }}>Photos, videos & more</div>
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}>
                      <div style={{
                        width: "32px",
                        height: "32px",
                        borderRadius: "8px",
                        background: "rgba(168, 85, 247, 0.15)",
                        border: "1px solid rgba(168, 85, 247, 0.3)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0
                      }}>
                        <Sparkles size={16} strokeWidth={2} style={{ color: "#C084FC" }} />
                      </div>
                      <div>
                        <div style={{ fontSize: "0.85rem", fontWeight: "600", color: "#ffffff", marginBottom: "2px" }}>Auto Organize</div>
                        <div style={{ fontSize: "0.75rem", color: "rgba(255, 255, 255, 0.6)" }}>We weave your memories together</div>
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}>
                      <div style={{
                        width: "32px",
                        height: "32px",
                        borderRadius: "8px",
                        background: "rgba(168, 85, 247, 0.15)",
                        border: "1px solid rgba(168, 85, 247, 0.3)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0
                      }}>
                        <Lock size={16} strokeWidth={2} style={{ color: "#C084FC" }} />
                      </div>
                      <div>
                        <div style={{ fontSize: "0.85rem", fontWeight: "600", color: "#ffffff", marginBottom: "2px" }}>Private & Yours</div>
                        <div style={{ fontSize: "0.75rem", color: "rgba(255, 255, 255, 0.6)" }}>Only you decide who sees</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Side - Add Memory Card */}
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "12px" }}>
                  <button
                    onClick={() => setIsAddModalOpen(true)}
                    className="hero-add-memory-card"
                    style={{
                      position: "relative",
                      width: "100%",
                      maxWidth: "340px",
                      padding: "32px 28px",
                      background: "linear-gradient(145deg, rgba(139, 61, 255, 0.15), rgba(168, 85, 247, 0.1))",
                      backdropFilter: "blur(20px)",
                      border: "1px solid rgba(168, 85, 247, 0.4)",
                      borderRadius: "20px",
                      boxShadow: "0 16px 40px rgba(124, 58, 237, 0.3), 0 0 30px rgba(168, 85, 247, 0.2)",
                      cursor: "pointer",
                      transition: "all 0.25s ease-out",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: "16px",
                      textAlign: "center"
                    }}
                    onMouseOver={(e) => {
                      e.currentTarget.style.transform = "translateY(-4px) scale(1.01)";
                      e.currentTarget.style.boxShadow = "0 20px 50px rgba(124, 58, 237, 0.4), 0 0 40px rgba(168, 85, 247, 0.3)";
                      e.currentTarget.style.borderColor = "rgba(192, 132, 252, 0.6)";
                    }}
                    onMouseOut={(e) => {
                      e.currentTarget.style.transform = "translateY(0) scale(1)";
                      e.currentTarget.style.boxShadow = "0 16px 40px rgba(124, 58, 237, 0.3), 0 0 30px rgba(168, 85, 247, 0.2)";
                      e.currentTarget.style.borderColor = "rgba(168, 85, 247, 0.4)";
                    }}
                    onFocus={(e) => {
                      e.currentTarget.style.outline = "2px solid #C084FC";
                      e.currentTarget.style.outlineOffset = "2px";
                    }}
                    onBlur={(e) => {
                      e.currentTarget.style.outline = "none";
                    }}
                    aria-label="Add a new memory"
                  >
                    {/* Photo Stack */}
                    <div style={{ position: "relative", width: "80px", height: "80px", marginBottom: "8px" }}>
                      {/* Decorative card stack */}
                      <div style={{
                        position: "absolute",
                        width: "60px",
                        height: "70px",
                        background: "rgba(255, 255, 255, 0.1)",
                        border: "1px solid rgba(255, 255, 255, 0.2)",
                        borderRadius: "12px",
                        transform: "rotate(-8deg) translate(-12px, 8px)",
                        zIndex: 1
                      }} />
                      <div style={{
                        position: "absolute",
                        width: "60px",
                        height: "70px",
                        background: "rgba(255, 255, 255, 0.08)",
                        border: "1px solid rgba(255, 255, 255, 0.15)",
                        borderRadius: "12px",
                        transform: "rotate(6deg) translate(12px, -4px)",
                        zIndex: 2
                      }} />
                      {/* Main card with glow */}
                      <div style={{
                        position: "absolute",
                        width: "64px",
                        height: "74px",
                        background: "linear-gradient(145deg, rgba(139, 61, 255, 0.3), rgba(168, 85, 247, 0.2))",
                        border: "1px solid rgba(192, 132, 252, 0.4)",
                        borderRadius: "12px",
                        zIndex: 3,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        boxShadow: "0 0 20px rgba(192, 132, 252, 0.3)"
                      }}>
                        <Plus size={32} strokeWidth={2.5} style={{ color: "#ffffff" }} />
                      </div>
                    </div>

                    {/* Text */}
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      <span style={{
                        fontSize: "1.25rem",
                        fontWeight: "700",
                        color: "#ffffff",
                        letterSpacing: "-0.3px"
                      }}>
                        Add Memory
                      </span>
                      <span style={{
                        fontSize: "0.85rem",
                        color: "rgba(255, 255, 255, 0.7)",
                        fontWeight: "500"
                      }}>
                        Upload or import photos
                      </span>
                    </div>

                    {/* Arrow */}
                    <ArrowRight size={20} strokeWidth={2} style={{ color: "#C084FC", transition: "transform 0.25s ease" }} />
                  </button>

                  {/* Drag & Drop Hint */}
                  <div style={{
                    fontSize: "0.8rem",
                    color: "rgba(255, 255, 255, 0.5)",
                    fontWeight: "500",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px"
                  }}>
                    <span style={{ color: "#C084FC" }}>✦</span>
                    Drag & drop photos anywhere
                  </div>
                </div>
              </div>
            </section>
          )
        }

        {/* 2-COLUMN RESPONSIVE WORKSPACE */}
        <section className="dashboard-workspace-grid">

          {/* LEFT COLUMN: IN PROGRESS */}
          <div style={{ display: "flex", flexDirection: "column", gap: "25px" }}>

            {/* In Progress - Drafts */}
            <div style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-color)",
              borderRadius: "20px",
              padding: "24px",
              boxShadow: "0 12px 35px rgba(0,0,0,0.04)",
              minHeight: "300px"
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
                <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.35rem", color: "var(--text-primary)", fontWeight: "400" }}>In Progress</h3>
              </div>

              {/* Drafts & In-Progress List */}
              {drafts.length > 0 || backendInProgress.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  {/* Local Drafts */}
                  {drafts.map((draft) => (
                    <div
                      key={draft.id}
                      onClick={() => {
                        setSelectedDraft(draft);
                        setIsAddModalOpen(true);
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "16px",
                        padding: "16px",
                        background: "var(--bg-tertiary)",
                        border: "1px solid var(--border-color)",
                        borderRadius: "12px",
                        cursor: "pointer",
                        transition: "all 0.2s ease"
                      }}
                      onMouseOver={(e) => {
                        e.currentTarget.style.transform = "translateY(-2px)";
                        e.currentTarget.style.borderColor = "var(--accent-border)";
                        e.currentTarget.style.boxShadow = "0 4px 12px rgba(124, 58, 237, 0.1)";
                      }}
                      onMouseOut={(e) => {
                        e.currentTarget.style.transform = "translateY(0)";
                        e.currentTarget.style.borderColor = "var(--border-color)";
                        e.currentTarget.style.boxShadow = "none";
                      }}
                    >
                      <div style={{
                        width: "48px",
                        height: "48px",
                        borderRadius: "10px",
                        background: "var(--accent-transparent)",
                        border: "1px solid var(--accent-border)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0
                      }}>
                        {draft.mediaFiles?.length > 0 ? (
                          <Image size={20} strokeWidth={1.5} style={{ color: "var(--accent-primary)" }} />
                        ) : (
                          <Clock size={20} strokeWidth={1.5} style={{ color: "var(--accent-primary)" }} />
                        )}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{
                          fontSize: "0.95rem",
                          fontWeight: "600",
                          color: "var(--text-primary)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          marginBottom: "4px"
                        }}>
                          {draft.title || "Untitled Memory"}
                        </div>
                        <div style={{
                          fontSize: "0.8rem",
                          color: "var(--text-secondary)",
                          display: "flex",
                          alignItems: "center",
                          gap: "8px"
                        }}>
                          <span>{draft.mediaFiles?.length || 0} file{draft.mediaFiles?.length !== 1 ? "s" : ""}</span>
                          <span>•</span>
                          <span>{draft.lastEdited ? new Date(draft.lastEdited).toLocaleDateString() : "Recently"}</span>
                          <span>•</span>
                          <span style={{ color: "var(--text-muted)", fontWeight: "600" }}>Draft</span>
                        </div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDraftToDelete(draft);
                          setDeleteDialogOpen(true);
                        }}
                        style={{
                          background: "none",
                          border: "none",
                          color: "var(--text-muted)",
                          cursor: "pointer",
                          padding: "8px",
                          borderRadius: "8px",
                          transition: "all 0.2s ease"
                        }}
                        onMouseOver={(e) => {
                          e.currentTarget.style.background = "rgba(239, 68, 68, 0.1)";
                          e.currentTarget.style.color = "#ef4444";
                        }}
                        onMouseOut={(e) => {
                          e.currentTarget.style.background = "none";
                          e.currentTarget.style.color = "var(--text-muted)";
                        }}
                      >
                        <Trash2 size={16} strokeWidth={2} />
                      </button>
                    </div>
                  ))}

                  {/* Backend In-Progress Memories */}
                  {backendInProgress.map((item) => {
                    const mediaStages = [
                      { key: "uploading", label: "Uploading" },
                      { key: "processing", label: "Processing" },
                      { key: "ai_analysis", label: "AI Analysis" },
                      { key: "memory_creation", label: "Memory Creation" },
                      { key: "rag_indexing", label: "Indexing Content" },
                      { key: "completed", label: "Completed" },
                    ];

                    const currentStage = item.pipelineProgress?.stage || (
                      item.status === "Ready" ? "completed" :
                      item.status === "BuildingTimeline" ? "rag_indexing" :
                      item.status === "GeneratingPreviews" ? "memory_creation" :
                      item.status === "Processing" ? "processing" :
                      "uploading"
                    );
                    const failedStage = item.pipelineProgress?.failedStage || (item.status === "Failed" ? "processing" : null);
                    const stageKeys = mediaStages.map(s => s.key);
                    const currentIndex = stageKeys.indexOf(currentStage);
                    const failedIndex = failedStage ? stageKeys.indexOf(failedStage) : -1;

                    return (
                      <div
                        key={item.id}
                        onClick={() => {
                          if (item.status === "Failed") {
                            error("This memory could not be processed: " + (item.pipelineProgress?.message || item.processingError || "Please try re-uploading."));
                          } else {
                            info(`Memory "${item.title}" is processing: ${item.pipelineProgress?.message || item.status || "Processing"}...`);
                          }
                        }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "16px",
                          padding: "16px",
                          background: "var(--bg-tertiary)",
                          border: "1px solid var(--border-color)",
                          borderRadius: "12px",
                          cursor: "pointer",
                          transition: "all 0.2s ease"
                        }}
                        onMouseOver={(e) => {
                          e.currentTarget.style.transform = "translateY(-2px)";
                          e.currentTarget.style.borderColor = "var(--accent-border)";
                          e.currentTarget.style.boxShadow = "0 4px 12px rgba(124, 58, 237, 0.1)";
                        }}
                        onMouseOut={(e) => {
                          e.currentTarget.style.transform = "translateY(0)";
                          e.currentTarget.style.borderColor = "var(--border-color)";
                          e.currentTarget.style.boxShadow = "none";
                        }}
                      >
                        <div style={{
                          width: "48px",
                          height: "48px",
                          borderRadius: "10px",
                          background: "var(--accent-transparent)",
                          border: "1px solid var(--accent-border)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0
                        }}>
                          {item.status === "Failed" ? (
                            <span style={{ color: "#ef4444", fontWeight: "bold" }}>✗</span>
                          ) : (
                            <div style={{
                              width: "16px",
                              height: "16px",
                              border: "2px solid var(--border-color-subtle)",
                              borderTopColor: "var(--accent-primary)",
                              borderRadius: "50%",
                              animation: "spin 1s linear infinite"
                            }} />
                          )}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{
                            fontSize: "0.95rem",
                            fontWeight: "600",
                            color: "var(--text-primary)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            marginBottom: "4px"
                          }}>
                            {item.title || "Untitled Memory"}
                          </div>
                          <div style={{
                            fontSize: "0.8rem",
                            color: "var(--text-secondary)",
                            display: "flex",
                            alignItems: "center",
                            gap: "8px"
                          }}>
                            <span>{item.mediaCount || 0} file{item.mediaCount !== 1 ? "s" : ""}</span>
                            <span>•</span>
                            <span style={{ color: item.status === "Failed" ? "#ef4444" : "var(--accent-primary)", fontWeight: "600" }}>
                              {item.status === "Failed" ? "Failed" : (item.pipelineProgress?.stage ? item.pipelineProgress.stage.replace(/_/g, " ").toUpperCase() : (item.status || "Processing"))}
                            </span>
                            {item.pipelineProgress?.overallProgress > 0 && (
                              <>
                                <span>•</span>
                                <span style={{ color: "var(--text-muted)" }}>{item.pipelineProgress.overallProgress}%</span>
                              </>
                            )}
                          </div>

                          {/* Media Real Pipeline Stages */}
                          <div style={{ display: "flex", flexDirection: "column", gap: "4px", marginTop: "8px", borderTop: "1px dashed var(--border-color-subtle)", paddingTop: "8px" }}>
                            {mediaStages.map((step, idx) => {
                              let symbol = "○";
                              let color = "var(--text-muted)";
                              let fontWeight = "400";

                              if (item.status === "Failed") {
                                if (idx < failedIndex) {
                                  symbol = "✓";
                                  color = "#22c55e";
                                  fontWeight = "600";
                                } else if (idx === failedIndex) {
                                  symbol = "✗";
                                  color = "#ef4444";
                                  fontWeight = "700";
                                } else {
                                  symbol = "○";
                                  color = "var(--text-muted)";
                                }
                              } else if (item.status === "Ready" || currentStage === "completed") {
                                symbol = "✓";
                                color = "#22c55e";
                                fontWeight = "600";
                              } else if (idx < currentIndex) {
                                symbol = "✓";
                                color = "#22c55e";
                                fontWeight = "600";
                              } else if (idx === currentIndex) {
                                symbol = "●";
                                color = "var(--accent-primary)";
                                fontWeight = "700";
                              }

                              return (
                                <div key={step.key} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.78rem", color }}>
                                  <span style={{ fontWeight: "bold", width: "12px", display: "inline-block", textAlign: "center" }}>{symbol}</span>
                                  <span style={{ fontWeight }}>{step.label}</span>
                                </div>
                              );
                            })}
                            {item.pipelineProgress?.message && (
                              <div style={{ fontSize: "0.74rem", color: item.status === "Failed" ? "#ef4444" : "var(--text-secondary)", marginTop: "4px", fontStyle: "italic" }}>
                                {item.pipelineProgress.message}
                              </div>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setDraftToDelete(item);
                            setDeleteDialogOpen(true);
                          }}
                          style={{
                            background: "none",
                            border: "none",
                            color: "var(--text-muted)",
                            cursor: "pointer",
                            padding: "8px",
                            borderRadius: "8px",
                            transition: "all 0.2s ease"
                          }}
                          onMouseOver={(e) => {
                            e.currentTarget.style.background = "rgba(239, 68, 68, 0.1)";
                            e.currentTarget.style.color = "#ef4444";
                          }}
                          onMouseOut={(e) => {
                            e.currentTarget.style.background = "none";
                            e.currentTarget.style.color = "var(--text-muted)";
                          }}
                        >
                          <Trash2 size={16} strokeWidth={2} />
                        </button>
                      </div>
                    );
                  })}

                  {/* Backend In-Progress Documents */}
                  {inProgressDocuments.map((doc) => {
                    const docStages = [
                      { key: "uploading", label: "Uploading" },
                      { key: "extraction_ocr", label: "Extracting Content" },
                      { key: "chunking", label: "Analyzing Content" },
                      { key: "embedding", label: "Connecting Moments" },
                      { key: "rag_indexing", label: "Indexing Content" },
                      { key: "ready", label: "Ready" },
                    ];

                    let currentStage = "uploading";
                    if (doc.status === "ready") currentStage = "ready";
                    else if (doc.indexStatus === "processing") currentStage = "rag_indexing";
                    else if (doc.embeddingStatus === "processing") currentStage = "embedding";
                    else if (doc.chunkingStatus === "processing") currentStage = "chunking";
                    else if (doc.extractionStatus === "processing" || doc.ocrStatus === "processing") currentStage = "extraction_ocr";
                    else if (doc.status === "processing") currentStage = "extraction_ocr";

                    let failedStage = null;
                    if (doc.status === "failed") {
                      if (doc.indexStatus === "failed") failedStage = "rag_indexing";
                      else if (doc.embeddingStatus === "failed") failedStage = "embedding";
                      else if (doc.chunkingStatus === "failed") failedStage = "chunking";
                      else if (doc.extractionStatus === "failed") failedStage = "extraction_ocr";
                      else failedStage = "extraction_ocr";
                    }

                    const stageKeys = docStages.map(s => s.key);
                    const currentIndex = stageKeys.indexOf(currentStage);
                    const failedIndex = failedStage ? stageKeys.indexOf(failedStage) : -1;

                    return (
                      <div
                        key={doc._id || doc.id}
                        onClick={() => {
                          if (doc.status === "failed") {
                            error(`Document "${doc.name}" failed: ${doc.processingError || "Please try re-uploading."}`);
                          } else if (doc.status === "ready") {
                            info(`Document "${doc.name}" is ready.`);
                          } else {
                            info(`Document "${doc.name}" is currently processing...`);
                          }
                        }}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "16px",
                          padding: "16px",
                          background: "var(--bg-tertiary)",
                          border: "1px solid var(--border-color)",
                          borderRadius: "12px",
                          cursor: "pointer",
                          transition: "all 0.2s ease"
                        }}
                      >
                        <div style={{
                          width: "48px",
                          height: "48px",
                          borderRadius: "10px",
                          background: "var(--accent-transparent)",
                          border: "1px solid var(--accent-border)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0
                        }}>
                          {doc.status === "failed" ? (
                            <span style={{ color: "#ef4444", fontWeight: "bold" }}>✗</span>
                          ) : (
                            <div style={{
                              width: "16px",
                              height: "16px",
                              border: "2px solid var(--border-color-subtle)",
                              borderTopColor: "var(--accent-primary)",
                              borderRadius: "50%",
                              animation: "spin 1s linear infinite"
                            }} />
                          )}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{
                            fontSize: "0.95rem",
                            fontWeight: "600",
                            color: "var(--text-primary)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            marginBottom: "4px"
                          }}>
                            {doc.name}
                          </div>
                          <div style={{
                            fontSize: "0.8rem",
                            color: "var(--text-secondary)",
                            display: "flex",
                            alignItems: "center",
                            gap: "8px"
                          }}>
                            <span>Document</span>
                            <span>•</span>
                            <span style={{ color: doc.status === "failed" ? "#ef4444" : "var(--accent-primary)", fontWeight: "600" }}>
                              {doc.status === "failed" ? "Failed" : (currentStage.replace(/_/g, " ").toUpperCase())}
                            </span>
                          </div>

                          {/* Document Real Pipeline Stages */}
                          <div style={{ display: "flex", flexDirection: "column", gap: "4px", marginTop: "8px", borderTop: "1px dashed var(--border-color-subtle)", paddingTop: "8px" }}>
                            {docStages.map((step, idx) => {
                              let symbol = "○";
                              let color = "var(--text-muted)";
                              let fontWeight = "400";

                              if (doc.status === "failed") {
                                if (idx < failedIndex) {
                                  symbol = "✓";
                                  color = "#22c55e";
                                  fontWeight = "600";
                                } else if (idx === failedIndex) {
                                  symbol = "✗";
                                  color = "#ef4444";
                                  fontWeight = "700";
                                } else {
                                  symbol = "○";
                                  color = "var(--text-muted)";
                                }
                              } else if (doc.status === "ready") {
                                symbol = "✓";
                                color = "#22c55e";
                                fontWeight = "600";
                              } else if (idx < currentIndex) {
                                symbol = "✓";
                                color = "#22c55e";
                                fontWeight = "600";
                              } else if (idx === currentIndex) {
                                symbol = "●";
                                color = "var(--accent-primary)";
                                fontWeight = "700";
                              }

                              return (
                                <div key={step.key} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.78rem", color }}>
                                  <span style={{ fontWeight: "bold", width: "12px", display: "inline-block", textAlign: "center" }}>{symbol}</span>
                                  <span style={{ fontWeight }}>{step.label}</span>
                                </div>
                              );
                            })}
                            {doc.processingError && doc.status === "failed" && (
                              <div style={{ fontSize: "0.74rem", color: "#ef4444", marginTop: "4px", fontStyle: "italic" }}>
                                {doc.processingError}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Empty State */
                <div style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "60px 24px",
                  textAlign: "center",
                  minHeight: "200px"
                }}>
                  <div style={{
                    width: "56px",
                    height: "56px",
                    borderRadius: "50%",
                    background: "var(--accent-transparent)",
                    border: "1px solid var(--accent-border)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: "16px"
                  }}>
                    <Clock size={24} strokeWidth={1.5} style={{ color: "var(--accent-primary)" }} />
                  </div>
                  <h4 style={{
                    margin: "0 0 8px 0",
                    fontSize: "1rem",
                    fontWeight: "600",
                    color: "var(--text-primary)"
                  }}>
                    Nothing in progress
                  </h4>
                  <p style={{
                    margin: "0 0 20px 0",
                    fontSize: "0.85rem",
                    color: "var(--text-secondary)",
                    maxWidth: "280px",
                    lineHeight: "1.5"
                  }}>
                    Start creating a memory or story. Your progress will be saved here automatically.
                  </p>
                  <button
                    onClick={() => setIsAddModalOpen(true)}
                    className="primary-button"
                    style={{
                      padding: "10px 20px",
                      fontSize: "0.85rem",
                      fontWeight: "600"
                    }}
                  >
                    Start Creating
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: MEMSPACE STATISTICS */}
          <div style={{ display: "flex", flexDirection: "column", gap: "25px" }}>

            {/* Statistics Cards */}
            <div style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-color)",
              borderRadius: "20px",
              padding: "24px",
              boxShadow: "0 12px 35px rgba(0,0,0,0.04)"
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
                <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.35rem", color: "var(--text-primary)", fontWeight: "400" }}>Overview</h3>
              </div>

              {statsLoading ? (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} style={{
                      background: "var(--bg-tertiary)",
                      border: "1px solid var(--border-color)",
                      borderRadius: "14px",
                      padding: "20px"
                    }}>
                      <div style={{
                        width: "40px",
                        height: "40px",
                        borderRadius: "10px",
                        marginBottom: "12px",
                        background: "linear-gradient(90deg, var(--bg-tertiary) 25%, var(--bg-secondary) 50%, var(--bg-tertiary) 75%)",
                        backgroundSize: "200% 100%",
                        animation: "shimmer 1.5s infinite"
                      }} />
                      <div style={{
                        width: "60px",
                        height: "28px",
                        marginBottom: "4px",
                        background: "linear-gradient(90deg, var(--bg-tertiary) 25%, var(--bg-secondary) 50%, var(--bg-tertiary) 75%)",
                        backgroundSize: "200% 100%",
                        animation: "shimmer 1.5s infinite"
                      }} />
                      <div style={{
                        width: "40px",
                        height: "12px",
                        background: "linear-gradient(90deg, var(--bg-tertiary) 25%, var(--bg-secondary) 50%, var(--bg-tertiary) 75%)",
                        backgroundSize: "200% 100%",
                        animation: "shimmer 1.5s infinite"
                      }} />
                    </div>
                  ))}
                </div>
              ) : stats && (stats.memories !== undefined || stats.media !== undefined || stats.people !== undefined || stats.places !== undefined) ? (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                  {/* Memories Stat */}
                  <div
                    style={{
                      background: "var(--bg-tertiary)",
                      border: "1px solid var(--border-color)",
                      borderRadius: "14px",
                      padding: "20px",
                      transition: "all 0.2s ease",
                      cursor: "default"
                    }}
                    onMouseOver={(e) => {
                      e.currentTarget.style.transform = "translateY(-2px)";
                      e.currentTarget.style.borderColor = "var(--accent-border)";
                      e.currentTarget.style.boxShadow = "0 4px 12px rgba(124, 58, 237, 0.1)";
                    }}
                    onMouseOut={(e) => {
                      e.currentTarget.style.transform = "translateY(0)";
                      e.currentTarget.style.borderColor = "var(--border-color)";
                      e.currentTarget.style.boxShadow = "none";
                    }}
                  >
                    <div style={{
                      width: "40px",
                      height: "40px",
                      borderRadius: "10px",
                      background: "var(--accent-transparent)",
                      border: "1px solid var(--accent-border)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      marginBottom: "12px"
                    }}>
                      <Image size={20} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
                    </div>
                    <div style={{ fontSize: "1.75rem", fontWeight: "700", color: "var(--text-primary)", marginBottom: "4px" }}>
                      {stats.memories || 0}
                    </div>
                    <div style={{ fontSize: "0.75rem", fontWeight: "600", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                      Memories
                    </div>
                  </div>

                  {/* Media Stat */}
                  <div
                    style={{
                      background: "var(--bg-tertiary)",
                      border: "1px solid var(--border-color)",
                      borderRadius: "14px",
                      padding: "20px",
                      transition: "all 0.2s ease",
                      cursor: "default"
                    }}
                    onMouseOver={(e) => {
                      e.currentTarget.style.transform = "translateY(-2px)";
                      e.currentTarget.style.borderColor = "var(--accent-border)";
                      e.currentTarget.style.boxShadow = "0 4px 12px rgba(124, 58, 237, 0.1)";
                    }}
                    onMouseOut={(e) => {
                      e.currentTarget.style.transform = "translateY(0)";
                      e.currentTarget.style.borderColor = "var(--border-color)";
                      e.currentTarget.style.boxShadow = "none";
                    }}
                  >
                    <div style={{
                      width: "40px",
                      height: "40px",
                      borderRadius: "10px",
                      background: "var(--accent-transparent)",
                      border: "1px solid var(--accent-border)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      marginBottom: "12px"
                    }}>
                      <Image size={20} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
                    </div>
                    <div style={{ fontSize: "1.75rem", fontWeight: "700", color: "var(--text-primary)", marginBottom: "4px" }}>
                      {stats.media || 0}
                    </div>
                    <div style={{ fontSize: "0.75rem", fontWeight: "600", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                      Media
                    </div>
                  </div>

                  {/* People Stat */}
                  <div
                    style={{
                      background: "var(--bg-tertiary)",
                      border: "1px solid var(--border-color)",
                      borderRadius: "14px",
                      padding: "20px",
                      transition: "all 0.2s ease",
                      cursor: "default"
                    }}
                    onMouseOver={(e) => {
                      e.currentTarget.style.transform = "translateY(-2px)";
                      e.currentTarget.style.borderColor = "var(--accent-border)";
                      e.currentTarget.style.boxShadow = "0 4px 12px rgba(124, 58, 237, 0.1)";
                    }}
                    onMouseOut={(e) => {
                      e.currentTarget.style.transform = "translateY(0)";
                      e.currentTarget.style.borderColor = "var(--border-color)";
                      e.currentTarget.style.boxShadow = "none";
                    }}
                  >
                    <div style={{
                      width: "40px",
                      height: "40px",
                      borderRadius: "10px",
                      background: "var(--accent-transparent)",
                      border: "1px solid var(--accent-border)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      marginBottom: "12px"
                    }}>
                      <UsersRound size={20} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
                    </div>
                    <div style={{ fontSize: "1.75rem", fontWeight: "700", color: "var(--text-primary)", marginBottom: "4px" }}>
                      {stats.people || 0}
                    </div>
                    <div style={{ fontSize: "0.75rem", fontWeight: "600", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                      People
                    </div>
                  </div>

                  {/* Places Stat */}
                  <div
                    style={{
                      background: "var(--bg-tertiary)",
                      border: "1px solid var(--border-color)",
                      borderRadius: "14px",
                      padding: "20px",
                      transition: "all 0.2s ease",
                      cursor: "default"
                    }}
                    onMouseOver={(e) => {
                      e.currentTarget.style.transform = "translateY(-2px)";
                      e.currentTarget.style.borderColor = "var(--accent-border)";
                      e.currentTarget.style.boxShadow = "0 4px 12px rgba(124, 58, 237, 0.1)";
                    }}
                    onMouseOut={(e) => {
                      e.currentTarget.style.transform = "translateY(0)";
                      e.currentTarget.style.borderColor = "var(--border-color)";
                      e.currentTarget.style.boxShadow = "none";
                    }}
                  >
                    <div style={{
                      width: "40px",
                      height: "40px",
                      borderRadius: "10px",
                      background: "var(--accent-transparent)",
                      border: "1px solid var(--accent-border)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      marginBottom: "12px"
                    }}>
                      <MapPin size={20} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
                    </div>
                    <div style={{ fontSize: "1.75rem", fontWeight: "700", color: "var(--text-primary)", marginBottom: "4px" }}>
                      {stats.places || 0}
                    </div>
                    <div style={{ fontSize: "0.75rem", fontWeight: "600", color: "var(--text-secondary)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                      Places
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "40px 24px",
                  textAlign: "center"
                }}>
                  <p style={{ color: "var(--text-secondary)", fontSize: "0.85rem" }}>
                    Statistics unavailable
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* FULL-WIDTH RECENT MEMORIES - Show when we have an active space */}
        {
          !loading && !apiError && resolvedActiveMemSpaceId && (
            <section style={{ marginBottom: "30px" }}>
              <div style={{
                background: "var(--bg-card)",
                border: "1px solid var(--border-color)",
                borderRadius: "20px",
                padding: "24px",
                boxShadow: "0 12px 35px rgba(0,0,0,0.04)"
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
                  <div>
                    <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.35rem", color: "var(--text-primary)", fontWeight: "400" }}>Recent Memories</h3>
                    <p style={{ color: "var(--text-secondary)", fontSize: "0.88rem", marginTop: "4px" }}>Your most recent memories in this space.</p>
                  </div>
                  {memories.length > 0 && (
                    <button className="secondary-button compact" onClick={() => navigate("/memories")}>
                      View all ({memories.length})
                    </button>
                  )}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "20px" }}>
                  {memories.length > 0 ? (
                    memories.slice(0, 3).map((mem) => (
                      <MemoryCard key={mem.id} memory={mem} />
                    ))
                  ) : (
                    <div style={{
                      gridColumn: "1 / -1",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: "60px 24px",
                      textAlign: "center",
                      minHeight: "200px"
                    }}>
                      <div style={{
                        width: "64px",
                        height: "64px",
                        borderRadius: "50%",
                        background: "var(--accent-transparent)",
                        border: "1px solid var(--accent-border)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        marginBottom: "16px"
                      }}>
                        <Image size={28} strokeWidth={1.5} style={{ color: "var(--accent-primary)" }} />
                      </div>
                      <h4 style={{
                        margin: "0 0 8px 0",
                        fontSize: "1.25rem",
                        fontWeight: "600",
                        color: "var(--text-primary)",
                        fontFamily: "DM Serif Display, serif"
                      }}>
                        Your story starts here
                      </h4>
                      <p style={{
                        margin: "0 0 20px 0",
                        fontSize: "0.9rem",
                        color: "var(--text-secondary)",
                        maxWidth: "320px",
                        lineHeight: "1.5"
                      }}>
                        Create your first memory and bring your photos, people, and places together.
                      </p>
                      <button
                        onClick={() => setIsAddModalOpen(true)}
                        className="primary-button"
                        style={{
                          padding: "10px 20px",
                          fontSize: "0.85rem",
                          fontWeight: "600"
                        }}
                      >
                        <Plus size={16} strokeWidth={2} style={{ marginRight: "8px" }} />
                        Create Memory
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )
        }
      </AppLayout>

      <AddMemoryModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setSelectedDraft(null);
        }}
        onAdd={handleAddMemory}
        selectedDraft={selectedDraft}
      />

      {/* Custom Delete Confirmation Dialog */}
      {deleteDialogOpen && draftToDelete && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.55)",
            backdropFilter: "blur(4px)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center"
          }}
          onClick={() => setDeleteDialogOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-color)",
              borderRadius: "20px",
              boxShadow: "var(--shadow-soft)",
              padding: "32px 28px",
              maxWidth: "400px",
              width: "90%",
              animation: "modalFadeIn 0.2s ease"
            }}
          >
            <div style={{
              width: "48px",
              height: "48px",
              borderRadius: "50%",
              background: "rgba(239, 68, 68, 0.1)",
              border: "1px solid rgba(239, 68, 68, 0.3)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: "16px"
            }}>
              <Trash2 size={24} strokeWidth={2} style={{ color: "#ef4444" }} />
            </div>
            <h2 style={{ margin: "0 0 8px 0", fontSize: "1.25rem", fontWeight: "700", color: "var(--text-primary)" }}>
              Delete Draft?
            </h2>
            <p style={{ margin: "0 0 8px 0", fontSize: "0.95rem", color: "var(--text-primary)", fontWeight: "600" }}>
              {draftToDelete.title || "Untitled Memory"}
            </p>
            <p style={{ margin: "0 0 24px 0", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
              This will permanently delete this draft and all its files. This action cannot be undone.
            </p>
            <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
              <button
                onClick={() => setDeleteDialogOpen(false)}
                style={{
                  padding: "10px 20px",
                  borderRadius: "10px",
                  fontWeight: "600",
                  fontSize: "14px",
                  background: "transparent",
                  border: "1px solid var(--border-color)",
                  color: "var(--text-secondary)",
                  cursor: "pointer"
                }}
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  try {
                    if (draftToDelete.status) {
                      // Backend Memory
                      await memoriesAPI.delete(draftToDelete.id);
                      setBackendInProgress(prev => prev.filter(m => m.id !== draftToDelete.id));
                      success("Memory deleted successfully");
                    } else {
                      // Local Draft
                      if (draftToDelete.mediaFiles?.length > 0) {
                        const fileIds = draftToDelete.mediaFiles.map(f => f.id);
                        try {
                          await deleteDraftFiles(fileIds);
                        } catch (err) {
                          console.error("Failed to delete draft files:", err);
                        }
                      }

                      const updatedDrafts = drafts.filter(d => d.id !== draftToDelete.id);
                      setDrafts(updatedDrafts);
                      localStorage.setItem('memoryweaver-drafts', JSON.stringify(updatedDrafts));
                      window.dispatchEvent(new Event('mw-draft-changed'));
                      success("Draft deleted successfully");
                    }
                  } catch (err) {
                    console.error("Failed to delete item:", err);
                    error("Failed to delete item: " + (err.message || "Please try again."));
                  } finally {
                    setDeleteDialogOpen(false);
                    setDraftToDelete(null);
                  }
                }}
                style={{
                  padding: "10px 20px",
                  borderRadius: "10px",
                  fontWeight: "700",
                  fontSize: "14px",
                  background: "#ef4444",
                  border: "none",
                  color: "#ffffff",
                  cursor: "pointer"
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default DashboardPage;
