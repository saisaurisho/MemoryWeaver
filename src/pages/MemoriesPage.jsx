import { useState, useEffect, useMemo, useCallback, lazy, Suspense } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Plus, Image as ImageIcon, Folder, HardDrive, Cloud, ChevronDown, ChevronUp, FileText } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import SourceCard from "../components/memory/SourceCard";
import Lightbox from "../components/common/Lightbox";
import { useMemSpace } from "../context/MemSpaceContext";
import { useToast } from "../context/ToastContext";
import { memoriesAPI, documentsAPI, peopleAPI, placesAPI } from "../services/api";
import { normalizeMemoryRecord, getMediaKind } from "../utils/media";
import { getDocumentItems } from "../utils/documents";
import DocumentCard from "../components/documents/DocumentCard";
import DocumentImportModal from "../components/documents/DocumentImportModal";

const DocumentPreviewModal = lazy(() => import("../components/documents/DocumentPreviewModal"));

const loadingMessages = [
  "Gathering Memories...",
  "Finding Connections...",
  "Understanding Relationships...",
  "Writing Your Story...",
  "Generating Video..."
];

function MemoriesPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { filterMemory, activeMemSpaceId, activeMemSpace } = useMemSpace();
  const { success, error, info } = useToast();
  const initialQuery = searchParams.get("q") || "";

  // Standard Memories States
  const [searchTerm, setSearchTerm] = useState("");
  const [layout, setLayout] = useState("grid"); // grid | list
  const [sortOrder, setSortOrder] = useState("newest"); // newest | oldest
  const [mediaTypeFilter, setMediaTypeFilter] = useState("all"); // all | image | video | audio | document | archive
  const [memoryFilter, setMemoryFilter] = useState("all"); // all | favorites | archived
  const [importsExpanded, setImportsExpanded] = useState(false);
  const [showDocumentImport, setShowDocumentImport] = useState(false);

  // AI Assistant States
  const [inputQuery, setInputQuery] = useState(initialQuery);
  const [response] = useState(null);
  const [isThinking] = useState(false);
  const [selectedMedia, setSelectedMedia] = useState(null);
  const [selectedStoryMemory, setSelectedStoryMemory] = useState("");
  const [generatedStory, setGeneratedStory] = useState("");
  const [isGeneratingStory, setIsGeneratingStory] = useState(false);

  const [messageIndex, setMessageIndex] = useState(0);

  useEffect(() => {
    if (!isThinking && !isGeneratingStory) return;
    const interval = setInterval(() => {
      setMessageIndex((prev) => (prev + 1) % loadingMessages.length);
    }, 700);
    return () => clearInterval(interval);
  }, [isThinking, isGeneratingStory]);

  const [memoriesList, setMemoriesList] = useState([]);
  const [people, setPeople] = useState([]);
  const [places, setPlaces] = useState([]);
  const [isLoadingMemories, setIsLoadingMemories] = useState(false);
  const [memoriesError, setMemoriesError] = useState("");
  const [documentRecords, setDocumentRecords] = useState([]);
  const [previewDocument, setPreviewDocument] = useState(null);

  const loadMemories = useCallback(async () => {
    if (!activeMemSpaceId) {
      Promise.resolve().then(() => {
        setMemoriesList([]);
        setMemoriesError("");
      });
      return;
    }

    setIsLoadingMemories(true);
    setMemoriesError("");
    try {
      const data = await memoriesAPI.list(activeMemSpaceId);
      // Normalize _id to id
      const normalized = data.map((m) => normalizeMemoryRecord({ ...m, id: m._id }));
      setMemoriesList(normalized);
    } catch (err) {
      console.error("Failed to load memories", err);
      setMemoriesError(err.message || "Failed to load memories");
      setMemoriesList([]);
    } finally {
      setIsLoadingMemories(false);
    }
  }, [activeMemSpaceId]);

  const loadDocuments = useCallback(async () => {
    if (!activeMemSpaceId) { setDocumentRecords([]); return; }
    try {
      setDocumentRecords(await documentsAPI.list(activeMemSpaceId));
    } catch (err) {
      console.warn("Dedicated document records unavailable; using memory media fallback.", err);
      setDocumentRecords([]);
    }
  }, [activeMemSpaceId]);

  const loadPeopleAndPlaces = useCallback(async () => {
    if (!activeMemSpaceId) {
      Promise.resolve().then(() => {
        setPeople([]);
        setPlaces([]);
      });
      return;
    }

    try {
      const [ppl, plc] = await Promise.all([
        peopleAPI.list(activeMemSpaceId),
        placesAPI.list(activeMemSpaceId),
      ]);
      setPeople(ppl.map((p) => ({ ...p, id: p.key })));
      setPlaces(plc.map((p) => ({ ...p, id: p.key })));
    } catch (err) {
      console.error("Failed to load people and places", err);
      setPeople([]);
      setPlaces([]);
    }
  }, [activeMemSpaceId]);

  useEffect(() => {
    const memoriesTask = window.setTimeout(loadMemories, 0);
    const documentsTask = window.setTimeout(loadDocuments, 0);
    const peopleAndPlacesTask = window.setTimeout(loadPeopleAndPlaces, 0);
    return () => {
      window.clearTimeout(memoriesTask);
      window.clearTimeout(documentsTask);
      window.clearTimeout(peopleAndPlacesTask);
    };
  }, [activeMemSpaceId, loadMemories, loadDocuments, loadPeopleAndPlaces]);

  useEffect(() => {
    const hasActiveDocuments = documentRecords.some((document) => ["uploaded", "processing"].includes(document.status));
    if (!activeMemSpaceId || !hasActiveDocuments) return undefined;
    const interval = setInterval(() => loadDocuments(), 5000);
    return () => clearInterval(interval);
  }, [activeMemSpaceId, documentRecords, loadDocuments]);

  const dynamicChips = useMemo(() => {
    const memoriesInSpace = memoriesList.filter(filterMemory);
    const newChips = [];

    if (memoriesInSpace.length > 0) {
      const recent = memoriesInSpace[0];
      newChips.push(`What did we do during ${recent.title}?`);
    }

    const spacePeople = people.filter((p) =>
      p.sharedMemories && p.sharedMemories.some((id) => memoriesInSpace.some((m) => m.id === id || m._id === id))
    );
    if (spacePeople.length > 0) {
      newChips.push(`Find memories with ${spacePeople[0].name}`);
    }

    const spacePlaces = places.filter((p) =>
      p.memoryIds && p.memoryIds.some((id) => memoriesInSpace.some((m) => m.id === id || m._id === id))
    );
    if (spacePlaces.length > 0) {
      newChips.push(`Show moments from ${spacePlaces[0].name}`);
    }

    const allTags = Array.from(new Set(memoriesInSpace.flatMap((m) => m.tags || [])));
    if (allTags.length > 0) {
      newChips.push(`Find memories tagged with ${allTags[0]}`);
    }

    const defaultFallbacks = [
      "What did we do on our second day in Goa?",
      "What was the happiest moment from our Goa trip?",
      "Find the photo where all 5 of us were together at the beach.",
      "When did we reach Goa and where did we stay?"
    ];

    while (newChips.length < 4 && defaultFallbacks.length > 0) {
      const next = defaultFallbacks.shift();
      if (!newChips.includes(next)) {
        newChips.push(next);
      }
    }

    return newChips;
  }, [filterMemory, memoriesList, people, places]);

  // AddMemoryModal saves the memory via POST /api/memories/upload and calls onAdd with the saved memory
  // We use optimistic update to add the new memory to the list immediately
  const handleAddMemory = (newMemory) => {
    setMemoriesList(prev => [
      normalizeMemoryRecord({ ...newMemory, id: newMemory._id || newMemory.id }),
      ...prev
    ]);
  };

  const handleFavoriteToggle = async (id) => {
    const found = memoriesList.find((m) => m.id === id);
    if (!found) return;

    // Optimistic update
    const previousValue = found.favorite;
    setMemoriesList(prev => 
      prev.map(m => m.id === id ? { ...m, favorite: !previousValue } : m)
    );

    try {
      await memoriesAPI.update(id, { isFavorite: !previousValue });
      success(previousValue ? "Removed from favorites" : "Added to favorites");
    } catch (err) {
      console.error("Failed to toggle favorite", err);
      // Revert on error
      setMemoriesList(prev => 
        prev.map(m => m.id === id ? { ...m, favorite: previousValue } : m)
      );
      error("Failed to update favorite status");
    }
  };

  const handleGenerateStory = (e) => {
    e.preventDefault();
    if (!selectedStoryMemory) return;
    setMessageIndex(0);
    setIsGeneratingStory(true);
    setGeneratedStory("");
    
    setTimeout(() => {
      const selectedObj = memoriesList.find(m => m.id === selectedStoryMemory);
      if (selectedObj) {
        setGeneratedStory(
          `📖 A Memory Written in Time:\nWe gathered at ${selectedObj.location} for ${selectedObj.title}. The air was filled with laughter and nostalgic energy. Highlights included exploring scenic spots and capturing ${selectedObj.mediaCount || 1} beautiful snapshots. It remains one of our most treasured milestones.`
        );
      } else {
        setGeneratedStory("Could not find the chosen memory vault.");
      }
      setIsGeneratingStory(false);
    }, 3500);
  };

  const handleAsk = useCallback((queryText) => {
    if (!queryText.trim()) return;
    navigate(`/ask-memoryweaver?q=${encodeURIComponent(queryText.trim())}`);
  }, [navigate]);

  const handleAskSubmit = (e) => {
    e.preventDefault();
    handleAsk(inputQuery);
  };

  // Calculate source statistics from memories
  const calculateSourceStats = (memoriesData) => {
    const stats = {
      googlePhotos: { count: 0, size: 0, lastSync: "Never" },
      googleDrive: { count: 0, size: 0, lastSync: "Never" },
      localDevice: { count: 0, size: 0, lastSync: "Never" },
      iCloud: { count: 0, size: 0, lastSync: "Never" }
    };

    let latestGooglePhotos = null;
    let latestGoogleDrive = null;
    let latestLocalDevice = null;
    let latestICloud = null;

    memoriesData.forEach(memory => {
      const memorySource = memory.sources?.[0] || memory.source || "Device";
      const mediaCount = memory.mediaCount || 0;
      const size = memory.size || 0;
      const createdAt = new Date(memory.createdAt || memory.date);
      
      if (memorySource === "Google Photos") {
        stats.googlePhotos.count += mediaCount;
        stats.googlePhotos.size += size;
        if (!latestGooglePhotos || createdAt > latestGooglePhotos) {
          latestGooglePhotos = createdAt;
        }
      } else if (memorySource === "Google Drive") {
        stats.googleDrive.count += mediaCount;
        stats.googleDrive.size += size;
        if (!latestGoogleDrive || createdAt > latestGoogleDrive) {
          latestGoogleDrive = createdAt;
        }
      } else if (memorySource === "Device") {
        stats.localDevice.count += mediaCount;
        stats.localDevice.size += size;
        if (!latestLocalDevice || createdAt > latestLocalDevice) {
          latestLocalDevice = createdAt;
        }
      } else if (memorySource === "iCloud" || memorySource === "iCloud Photos") {
        stats.iCloud.count += mediaCount;
        stats.iCloud.size += size;
        if (!latestICloud || createdAt > latestICloud) {
          latestICloud = createdAt;
        }
      }
    });

    const formatSize = (bytes) => {
      if (bytes === 0) return "0 GB";
      const gb = bytes / (1024 * 1024 * 1024);
      return gb < 1 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${gb.toFixed(1)} GB`;
    };

    const formatLastSync = (date) => {
      if (!date) return "Never";
      const now = new Date();
      const diff = now - date;
      const minutes = Math.floor(diff / 60000);
      const hours = Math.floor(diff / 3600000);
      const days = Math.floor(diff / 86400000);

      if (minutes < 1) return "Just now";
      if (minutes < 60) return `${minutes} minute${minutes > 1 ? "s" : ""} ago`;
      if (hours < 24) return `${hours} hour${hours > 1 ? "s" : ""} ago`;
      if (days < 7) return `${days} day${days > 1 ? "s" : ""} ago`;
      return date.toLocaleDateString();
    };

    stats.googlePhotos.size = formatSize(stats.googlePhotos.size);
    stats.googlePhotos.lastSync = formatLastSync(latestGooglePhotos);
    stats.googleDrive.size = formatSize(stats.googleDrive.size);
    stats.googleDrive.lastSync = formatLastSync(latestGoogleDrive);
    stats.localDevice.size = formatSize(stats.localDevice.size);
    stats.localDevice.lastSync = formatLastSync(latestLocalDevice);
    stats.iCloud.size = formatSize(stats.iCloud.size);
    stats.iCloud.lastSync = formatLastSync(latestICloud);

    return stats;
  };

  const [imports, setImports] = useState([]);

  // Update imports when memories change
  useEffect(() => {
    const stats = calculateSourceStats(memoriesList);
    const updatedImports = [
      {
        id: 1,
        name: "Google Photos",
        category: "Cloud Service",
        description: "Import photos and albums from your Google Photos library with full metadata preservation.",
        icon: <ImageIcon size={24} strokeWidth={2} />,
        status: stats.googlePhotos.count > 0 ? "Connected" : "Not Connected",
        badgeColor: stats.googlePhotos.count > 0 ? "green" : "gray",
        connectedAccount: stats.googlePhotos.count > 0 ? "Connected" : "N/A",
        itemsSynced: stats.googlePhotos.count,
        size: stats.googlePhotos.size,
        lastSynced: stats.googlePhotos.lastSync
      },
      {
        id: 2,
        name: "Google Drive",
        category: "Cloud Storage",
        description: "Sync folders and documents from Google Drive with automatic OCR for text extraction.",
        icon: <Folder size={24} strokeWidth={2} />,
        status: stats.googleDrive.count > 0 ? "Connected" : "Not Connected",
        badgeColor: stats.googleDrive.count > 0 ? "green" : "gray",
        connectedAccount: stats.googleDrive.count > 0 ? "Connected" : "N/A",
        itemsSynced: stats.googleDrive.count,
        size: stats.googleDrive.size,
        lastSynced: stats.googleDrive.lastSync
      },
      {
        id: 3,
        name: "Local Device",
        category: "Direct Upload",
        description: "Upload photos directly from your computer or mobile device with drag-and-drop support.",
        icon: <HardDrive size={24} strokeWidth={2} />,
        status: stats.localDevice.count > 0 ? "Connected" : "Not Connected",
        badgeColor: stats.localDevice.count > 0 ? "green" : "gray",
        connectedAccount: "This Device",
        itemsSynced: stats.localDevice.count,
        size: stats.localDevice.size,
        lastSynced: stats.localDevice.lastSync
      },
      {
        id: 4,
        name: "iCloud Photos",
        category: "Cloud Service",
        description: "Import from your Apple iCloud Photos library with original quality and EXIF data.",
        icon: <Cloud size={24} strokeWidth={2} />,
        status: stats.iCloud.count > 0 ? "Connected" : "Not Connected",
        badgeColor: stats.iCloud.count > 0 ? "green" : "gray",
        connectedAccount: stats.iCloud.count > 0 ? "Connected" : "N/A",
        itemsSynced: stats.iCloud.count,
        size: stats.iCloud.size,
        lastSynced: stats.iCloud.lastSync
      }
    ];
    setTimeout(() => setImports(updatedImports), 0);
  }, [memoriesList]);

  const handleSync = (sourceName) => {
    success(`Successfully synced ${sourceName}!`);
  };

  const handleConnect = (sourceName) => {
    info(`Initiating connection to ${sourceName}...`);
  };

  // Standard Filtering pipeline
  const filteredMemories = memoriesList
    .filter((m) => {
      const matchesSpace = filterMemory(m);

      const matchesSearch =
        m.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        m.location.toLowerCase().includes(searchTerm.toLowerCase()) ||
        m.description.toLowerCase().includes(searchTerm.toLowerCase());

      const mediaKinds = (m.media && m.media.length > 0 ? m.media : []).map((media) => getMediaKind(media));
      const matchesMediaType =
        mediaTypeFilter === "all" || mediaKinds.includes(mediaTypeFilter);

      const matchesFilter =
        memoryFilter === "all" ? true :
        memoryFilter === "favorites" ? m.favorite && !m.archived :
        memoryFilter === "archived" ? m.archived : true;

      return matchesSpace && matchesSearch && matchesMediaType && matchesFilter;
    })
    .sort((a, b) => {
      const dateA = new Date(a.createdAt || a.importedAt || 0);
      const dateB = new Date(b.createdAt || b.importedAt || 0);
      if (sortOrder === "newest") {
        return dateB - dateA;
      } else {
        return dateA - dateB;
      }
    });

  const legacyDocuments = useMemo(() => getDocumentItems(memoriesList.filter(filterMemory)), [filterMemory, memoriesList]);
  const documents = useMemo(() => {
    const records = documentRecords
      .map((document) => ({ ...document, id: document._id || document.id, name: document.name || "Document", processingStatus: document.status === "ready" ? "Ready" : document.status === "failed" ? "Failed" : "Processing" }));
    const known = new Set(records.map((document) => `${document.memoryId}-${document.mediaId || document.id}`));
    return [...records, ...legacyDocuments.filter((document) => !known.has(`${document.memoryId}-${document.id}`))];
  }, [documentRecords, legacyDocuments]);
  const filteredDocuments = documents.filter((document) => document.name.toLowerCase().includes(searchTerm.toLowerCase()));
  const handleRetryDocument = async (document) => {
    try {
      await documentsAPI.retry(document.id);
      info("Document retry started.");
      await loadDocuments();
    } catch (err) {
      error(err.message || "Couldn't retry this document.");
    }
  };

  return (
    <AppLayout
      title="Memory Vaults"
      subtitle="EXPLORE, SEARCH & RELIVE YOUR MOMENTS"
      onAddMemory={handleAddMemory}
    >
      {/* 1. AI RETRIEVAL BANNER (LAYERED APPROACH) */}
      <div 
        style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          borderRadius: "20px",
          padding: "24px",
          boxShadow: "0 12px 35px rgba(0,0,0,0.04)",
          marginBottom: "25px"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px" }}>
          <span className="sparkle-pill" style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "5px",
            fontSize: "0.72rem",
            fontWeight: "700",
            letterSpacing: "1px",
            color: "var(--accent-primary)",
            background: "var(--accent-transparent)",
            padding: "4px 10px",
            borderRadius: "20px",
            fontFamily: "Manrope, sans-serif"
          }}>
            <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor" stroke="none">
              <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"/>
            </svg>
            INTELLIGENT SEARCH
          </span>
        </div>
        <h2 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.75rem", color: "var(--text-primary)", fontWeight: "400", marginBottom: "8px" }}>
          Ask your memory graph
        </h2>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", marginBottom: "20px" }}>
          Inquire about dates, people, locations, or descriptions. Reconstructed evidence will pull linked media.
        </p>

        <form onSubmit={handleAskSubmit} style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          background: "var(--bg-tertiary)",
          padding: "8px 12px",
          borderRadius: "16px",
          border: "1px solid var(--border-color)",
          boxShadow: "0 4px 15px rgba(0, 0, 0, 0.02)",
          marginBottom: "15px",
          maxWidth: "100%",
          boxSizing: "border-box"
        }}>
          <span style={{ display: "flex", alignItems: "center", color: "var(--text-muted)", marginLeft: "8px", flexShrink: 0 }}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
          </span>
          <input
            type="text"
            placeholder="Ask anything... e.g. 'What did we do on the second day in Goa?'"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            style={{
              flex: 1,
              minWidth: 0,
              border: "none",
              background: "transparent",
              outline: "none",
              color: "var(--text-primary)",
              fontSize: "0.95rem"
            }}
          />
          <button type="submit" className="primary-button compact" disabled={isThinking} style={{ flexShrink: 0, whiteSpace: "nowrap" }}>
            {isThinking ? "Thinking..." : "Ask AI"}
          </button>
        </form>

        <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: "0.78rem", fontWeight: "600", color: "var(--text-muted)", fontFamily: "Manrope, sans-serif" }}>Suggestions:</span>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {dynamicChips.map((q, idx) => (
              <button
                key={idx}
                onClick={() => {
                  setInputQuery(q);
                  handleAsk(q);
                }}
                style={{
                  background: "var(--bg-tertiary)",
                  border: "1px solid var(--border-color)",
                  borderRadius: "10px",
                  padding: "5px 12px",
                  fontSize: "0.78rem",
                  color: "var(--text-secondary)",
                  cursor: "pointer",
                  transition: "all 0.2s"
                }}
                className="clickable-hover"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2. RAG AI RESPONSES LOADER & DISPLAY */}
      {isThinking && (
        <div style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          borderRadius: "20px",
          padding: "30px",
          boxShadow: "0 12px 35px rgba(0,0,0,0.04)",
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "12px",
          marginBottom: "25px"
        }}>
          <div style={{ display: "flex", alignItems: "center", color: "var(--accent-primary)", animation: "float-core 2s ease-in-out infinite" }}>
            <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2L2 12l10 10 10-10z"></path>
            </svg>
          </div>
          <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.25rem", color: "var(--text-primary)" }}>{loadingMessages[messageIndex]}</h3>
          <p style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>Analyzing metadata files • Extracting landmarks • Retrieving connected resources</p>
        </div>
      )}

      {response && !isThinking && (
        <div 
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-color)",
            borderRadius: "20px",
            padding: "24px",
            boxShadow: "0 12px 35px rgba(0,0,0,0.04)",
            marginBottom: "25px"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-color-subtle)", paddingBottom: "14px", marginBottom: "16px" }}>
            <div>
              <span style={{ fontSize: "10px", fontWeight: "700", color: "var(--text-muted)", letterSpacing: "1px" }}>ANSWER FOR</span>
              <h3 style={{ color: "var(--text-primary)", fontSize: "1.1rem", marginTop: "2px" }}>"{response.question}"</h3>
            </div>
            <span style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              fontSize: "0.75rem",
              fontWeight: "700",
              color: "var(--accent-primary)",
              background: "var(--accent-transparent)",
              padding: "4px 10px",
              borderRadius: "10px"
            }}>
              <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor" stroke="none">
                <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"/>
              </svg>
              {response.confidence} Match
            </span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <p style={{ fontSize: "0.95rem", color: "var(--text-primary)", lineHeight: "1.6" }}>{response.answer}</p>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "15px", padding: "16px", borderRadius: "14px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)" }}>
              <div>
                <span style={{ display: "block", fontSize: "10px", color: "var(--text-muted)", fontWeight: "600", letterSpacing: "0.5px", marginBottom: "4px" }}>DATE</span>
                <strong style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.85rem", color: "var(--text-primary)" }}>
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                    <line x1="16" y1="2" x2="16" y2="6"></line>
                    <line x1="8" y1="2" x2="8" y2="6"></line>
                    <line x1="3" y1="10" x2="21" y2="10"></line>
                  </svg>
                  {response.date}
                </strong>
              </div>
              <div>
                <span style={{ display: "block", fontSize: "10px", color: "var(--text-muted)", fontWeight: "600", letterSpacing: "0.5px", marginBottom: "4px" }}>LOCATION</span>
                <strong style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.85rem", color: "var(--text-primary)" }}>
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                    <circle cx="12" cy="10" r="3"></circle>
                  </svg>
                  {response.location}
                </strong>
              </div>
              <div>
                <span style={{ display: "block", fontSize: "10px", color: "var(--text-muted)", fontWeight: "600", letterSpacing: "0.5px", marginBottom: "4px" }}>SOURCE COLLECTION</span>
                <button
                  onClick={() => navigate(`/memories/${response.memoryId}`)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--accent-primary)",
                    fontWeight: "700",
                    fontSize: "0.85rem",
                    cursor: "pointer",
                    padding: 0,
                    textAlign: "left",
                    display: "flex",
                    alignItems: "center",
                    gap: "4px"
                  }}
                  className="clickable-hover"
                >
                  {response.memoryTitle}
                  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="5" y1="12" x2="19" y2="12"></line>
                    <polyline points="12 5 19 12 12 19"></polyline>
                  </svg>
                </button>
              </div>
            </div>

            {response.people && (
              <div>
                <span style={{ display: "block", fontSize: "11px", color: "var(--text-muted)", fontWeight: "700", letterSpacing: "0.5px", marginBottom: "8px" }}>PEOPLE</span>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {response.people.map((name, i) => (
                    <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: "5px", background: "var(--bg-tertiary)", border: "1px solid var(--border-color)", color: "var(--text-primary)", fontSize: "0.78rem", padding: "4px 10px", borderRadius: "10px" }}>
                      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                        <circle cx="12" cy="7" r="4"></circle>
                      </svg>
                      {name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {response.sourcesUsed && (
              <div>
                <span style={{ display: "block", fontSize: "11px", color: "var(--text-muted)", fontWeight: "700", letterSpacing: "0.5px", marginBottom: "8px" }}>SOURCES</span>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {response.sourcesUsed.map((src, i) => (
                    <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: "5px", background: "var(--accent-transparent)", border: "1px solid var(--accent-border)", color: "var(--accent-primary)", fontSize: "0.75rem", padding: "3px 8px", borderRadius: "8px" }}>
                      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12"></polyline>
                      </svg>
                      {src}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {response.evidenceMedia && response.evidenceMedia.length > 0 && (
              <div>
                <span style={{ display: "block", fontSize: "11px", color: "var(--text-muted)", fontWeight: "700", letterSpacing: "0.5px", marginBottom: "10px" }}>CONNECTED MEDIA</span>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "15px" }}>
                  {response.evidenceMedia.map((media, i) => (
                    <div
                      key={i}
                      style={{
                        background: "var(--bg-tertiary)",
                        border: "1px solid var(--border-color)",
                        borderRadius: "14px",
                        overflow: "hidden",
                        cursor: "pointer"
                      }}
                      className="clickable-hover"
                      onClick={() => setSelectedMedia({ ...media, timestamp: response.date })}
                    >
                      <img src={media.url} alt={media.caption} style={{ width: "100%", height: "110px", objectFit: "cover" }} />
                      <div style={{ padding: "10px" }}>
                        <strong style={{ display: "block", fontSize: "0.8rem", color: "var(--text-primary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{media.caption}</strong>
                        <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Source: {media.source}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. Search, filters, and view controls */}
      <div
        className="memories-section"
        style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          borderRadius: "20px",
          padding: "24px",
          boxShadow: "0 12px 35px rgba(0,0,0,0.04)",
          marginBottom: "25px"
        }}
      >
        <div
          className="memories-controls"
          style={{
            padding: "24px",
            borderBottom: "1px solid var(--border-color-subtle)"
          }}
        >
          <div className="memories-controls-row">
          <div className="search-input-group memories-controls-search">
              <span className="search-icon" style={{ display: "flex", alignItems: "center" }}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8"></circle>
                  <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                </svg>
              </span>
              <input
                type="text"
                placeholder="Search memories by title, location, or tag..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button className="clear-btn" onClick={() => setSearchTerm("")} style={{ display: "flex", alignItems: "center" }}>
                  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                  </svg>
                </button>
              )}
            </div>

          <div className="filter-dropdowns memories-controls-filters">
              <select
                value={sortOrder}
                aria-label="Sort memories"
                onChange={(e) => setSortOrder(e.target.value)}
                className="filter-select"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
              </select>

              <select
                value={mediaTypeFilter}
                onChange={(e) => setMediaTypeFilter(e.target.value)}
                aria-label="Filter by media type"
                className="filter-select"
              >
                <option value="all">All Media</option>
                <option value="image">Photos</option>
                <option value="video">Videos</option>
                <option value="audio">Audio</option>
                <option value="document">Documents</option>
                <option value="archive">Archives</option>
              </select>

              <select
                value={memoryFilter}
                onChange={(e) => setMemoryFilter(e.target.value)}
                aria-label="Filter by memory status"
                className="filter-select"
              >
                <option value="all">All Memories</option>
                <option value="favorites">Favorites</option>
                <option value="archived">Archived</option>
              </select>
          </div>

          <div className="memories-view-controls">
            <button
              className={`secondary-button compact ${layout === "grid" ? "active" : ""}`}
              type="button"
              onClick={() => setLayout("grid")}
              style={{ background: layout === "grid" ? "var(--accent-transparent)" : "none", border: "1px solid var(--border-color)" }}
            >
              Grid
            </button>
            <button
              className={`secondary-button compact ${layout === "list" ? "active" : ""}`}
              type="button"
              onClick={() => setLayout("list")}
              style={{ background: layout === "list" ? "var(--accent-transparent)" : "none", border: "1px solid var(--border-color)" }}
            >
              List
            </button>
          </div>
          </div>
        </div>

      {/* 4. YOUR MEMORIES */}
      <div className="memories-results" style={{ padding: "24px" }}>
        <div className="results-meta-header" style={{ marginBottom: "1.5rem" }}>
          <div className="memories-library-heading">
            <div>
              <div className="memories-library-title-row">
                <span className="memories-library-title">{mediaTypeFilter === "document" ? "Documents in this MemSpace" : "Total memories in this MemSpace"} </span>
                <span className="memories-library-count" aria-label={`${filteredMemories.length} memories`}>
                  {mediaTypeFilter === "document" ? filteredDocuments.length : filteredMemories.length}
                </span>
              </div>
              
            </div>
          </div>
          {isLoadingMemories ? (
            <span className="memories-library-status">Loading memories...</span>
          ) : memoriesError ? (
            <span className="memories-library-status error">Error: {memoriesError}</span>
          ) : null}
        </div>

        {isLoadingMemories ? (
          <div className="empty-state-container">
            <div className="empty-state-icon-ring">
              <div style={{ 
                width: "32px", 
                height: "32px", 
                border: "3px solid var(--border-color)", 
                borderTopColor: "var(--accent-primary)", 
                borderRadius: "50%", 
                animation: "spin 1s linear infinite" 
              }}></div>
            </div>
            <h3 className="empty-state-title">Loading memories...</h3>
            <p className="empty-state-body">Fetching your memories from this MemSpace</p>
          </div>
        ) : memoriesError ? (
          <div className="empty-state-container">
            <div className="empty-state-icon-ring" style={{ borderColor: "rgba(239,68,68,0.4)", color: "#ef4444" }}>
              <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
            </div>
            <h3 className="empty-state-title">Failed to load memories</h3>
            <p className="empty-state-body">{memoriesError}</p>
            <div className="empty-state-actions">
              <button className="secondary-button compact" onClick={loadMemories}>Retry</button>
            </div>
          </div>
        ) : mediaTypeFilter === "document" ? (
                  filteredDocuments.length > 0 ? <div className="memories-container memory-library-grid">{filteredDocuments.map((document) => <DocumentCard key={`${document.memoryId}-${document.id}`} document={document} onRetry={handleRetryDocument} onOpen={(item) => setPreviewDocument(item)} />)}</div> : <div className="empty-state-container" style={{ padding: "80px 40px", textAlign: "center" }}><FileText size={42} style={{ color: "var(--accent-primary)", marginBottom: "16px" }} /><h3 className="empty-state-title">No documents yet</h3><p className="empty-state-body">Add a document from your device or Google Drive.</p><button className="primary-button compact" onClick={() => setShowDocumentImport(true)}><Plus size={14} /> Add Document</button></div>
        ) : filteredMemories.length > 0 ? (
          <div className={`memories-container memory-library-grid ${layout === "list" ? "memory-library-list" : ""}`}>
            {filteredMemories.map((mem) => (
              <MemoryCard
                key={mem.id}
                memory={mem}
                layout={layout}
                presentation="library"
                onFavoriteToggle={handleFavoriteToggle}
              />
            ))}
          </div>
        ) : (
          <div className="empty-state-container" style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "80px 40px",
            textAlign: "center",
            minHeight: "300px"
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
              marginBottom: "20px"
            }}>
              <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent-primary)" }}>
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <path d="m3 9 9-6 9 6" />
                <path d="M9 22V12h6v10" />
              </svg>
            </div>
            <h3 className="empty-state-title" style={{
              fontFamily: "DM Serif Display, serif",
              fontSize: "1.5rem",
              color: "var(--text-primary)",
              fontWeight: "400",
              margin: "0 0 12px 0"
            }}>
              {memoriesList.length === 0 
                ? `No memories in ${activeMemSpace?.name || "this MemSpace"} yet` 
                : "No memories match your search"}
            </h3>
            <p className="empty-state-body" style={{
              fontSize: "0.95rem",
              color: "var(--text-secondary)",
              maxWidth: "400px",
              lineHeight: "1.6",
              margin: "0 0 24px 0"
            }}>
              {memoriesList.length === 0
                ? "Start preserving your first moment in this MemSpace."
                : "Try adjusting your filters or search terms to see more results."}
            </p>
            <div className="empty-state-actions">
              {memoriesList.length === 0 ? (
                <button
                  type="button"
                  className="primary-button compact"
                  onClick={() => {
                    const addBtn = document.querySelector('.add-memory-button');
                    if (addBtn) addBtn.click();
                    else navigate('/dashboard');
                  }}
                >
                  <Plus size={14} strokeWidth={2} /> Add Memory
                </button>
              ) : (
                (searchTerm || mediaTypeFilter !== "all" || memoryFilter !== "all") && (
                  <button
                    className="secondary-button compact"
                    onClick={() => { setSearchTerm(""); setMediaTypeFilter("all"); setMemoryFilter("all"); }}
                  >
                    Clear All Filters
                  </button>
                )
              )}
            </div>
          </div>
        )}

      </div>
      </div>

      <DocumentImportModal isOpen={showDocumentImport} onClose={() => setShowDocumentImport(false)} memSpaceId={activeMemSpaceId} onSaved={() => { loadMemories(); loadDocuments(); }} />

      {previewDocument && (
        <Suspense fallback={null}>
          <DocumentPreviewModal
            documentId={previewDocument.id || previewDocument._id}
            memSpaceId={activeMemSpaceId}
            initialDocument={previewDocument}
            onClose={() => setPreviewDocument(null)}
            onRetrySuccess={loadDocuments}
          />
        </Suspense>
      )}

      {/* 5. AI STORY GENERATOR (LAYERED CARD) */}
      <div 
        style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          borderRadius: "20px",
          padding: "24px",
          boxShadow: "0 12px 35px rgba(0,0,0,0.04)",
          marginBottom: "30px"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span style={{ display: "flex", alignItems: "center", color: "var(--accent-primary)" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
            </svg>
          </span>
          <span className="confidence-pill" style={{ background: "var(--accent-transparent)", color: "var(--accent-primary)", padding: "4px 10px", borderRadius: "10px", fontSize: "0.72rem", fontWeight: "700" }}>Nostalgic AI Stories</span>
        </div>
        <h3 style={{ marginTop: "12px", color: "var(--text-primary)", fontSize: "1.1rem" }}>AI Story Generator</h3>
        <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "15px" }}>
          Select a memory collection to reconstruct a cohesive narrative story.
        </p>
        
        <form onSubmit={handleGenerateStory} style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <select 
            value={selectedStoryMemory} 
            onChange={(e) => setSelectedStoryMemory(e.target.value)}
            style={{
              flex: 1,
              minWidth: "min(100%, 200px)",
              padding: "10px",
              background: "var(--bg-tertiary)",
              color: "var(--text-primary)",
              border: "1px solid var(--border-color)",
              borderRadius: "6px",
              cursor: "pointer"
            }}
          >
            <option value="">Select a memory vault...</option>
            {memoriesList.filter(filterMemory).map(m => (
              <option key={m.id} value={m.id}>{m.title}</option>
            ))}
          </select>
          <button type="submit" className="primary-button" disabled={!selectedStoryMemory || isGeneratingStory}>
            {isGeneratingStory ? "Writing Story..." : "Generate Story"}
          </button>
        </form>

        {isGeneratingStory && (
          <div style={{
            marginTop: "15px",
            padding: "12px",
            background: "var(--bg-tertiary)",
            borderLeft: "3px solid var(--accent-secondary)",
            borderRadius: "4px",
            fontSize: "13px",
            color: "var(--text-primary)",
            lineHeight: "1.5"
          }}>
            Drafting narration • Weaving chronological timestamps • Enhancing sentiment highlights...
          </div>
        )}

        {generatedStory && !isGeneratingStory && (
          <div style={{
            marginTop: "15px",
            padding: "12px",
            background: "var(--bg-tertiary)",
            borderLeft: "3px solid var(--accent-primary)",
            borderRadius: "4px",
            fontSize: "13px",
            color: "var(--text-primary)",
            lineHeight: "1.5",
            whiteSpace: "pre-line"
          }}>
            {generatedStory}
          </div>
        )}
      </div>

      {/* 6. CONNECTED SOURCES (ACCORDION) */}
      <div 
        style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          borderRadius: "20px",
          boxShadow: "0 12px 35px rgba(0,0,0,0.04)",
          marginBottom: "30px",
          overflow: "hidden"
        }}
      >
        {/* Accordion Header */}
        <div
          onClick={() => setImportsExpanded(!importsExpanded)}
          style={{
            padding: "20px 24px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            cursor: "pointer",
            transition: "background 0.2s ease"
          }}
          onMouseOver={(e) => {
            e.currentTarget.style.background = "var(--bg-tertiary)";
          }}
          onMouseOut={(e) => {
            e.currentTarget.style.background = "transparent";
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "0.75rem",
              fontWeight: "700",
              letterSpacing: "1px",
              color: "var(--accent-primary)",
              background: "var(--accent-transparent)",
              padding: "4px 10px",
              borderRadius: "20px",
              fontFamily: "Manrope, sans-serif"
            }}>
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"/>
              </svg>
              CONNECTED SOURCES
            </span>
            <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.25rem", color: "var(--text-primary)", fontWeight: "400", margin: 0 }}>
              Import Sources
            </h3>
          </div>
          <div style={{
            width: "32px",
            height: "32px",
            borderRadius: "50%",
            background: "var(--bg-tertiary)",
            border: "1px solid var(--border-color)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            transition: "transform 0.3s ease",
            transform: importsExpanded ? "rotate(180deg)" : "rotate(0deg)"
          }}>
            {importsExpanded ? <ChevronUp size={18} strokeWidth={2} style={{ color: "var(--text-secondary)" }} /> : <ChevronDown size={18} strokeWidth={2} style={{ color: "var(--text-secondary)" }} />}
          </div>
        </div>

        {/* Accordion Content */}
        {importsExpanded && (
          <div style={{
            padding: "0 24px 24px",
            borderTop: "1px solid var(--border-color-subtle)",
            animation: "slideDown 0.3s ease"
          }}>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", marginBottom: "20px", marginTop: "16px" }}>
              Statistics for connected cloud services and local storage in
              <strong style={{ color: "var(--text-primary)" }}> {activeMemSpace?.name || "current MemSpace"}</strong>
            </p>

            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 280px), 1fr))",
              gap: "20px"
            }}>
              {imports.map((source) => (
                <SourceCard
                  key={source.id}
                  source={source}
                  onSync={handleSync}
                  onConnect={handleConnect}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {selectedMedia && (
        <Lightbox item={selectedMedia} onClose={() => setSelectedMedia(null)} />
      )}
    </AppLayout>
  );
}

export default MemoriesPage;
