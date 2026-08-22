import { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import AppLayout from "../components/layout/AppLayout";
import MemoryCard from "../components/memory/MemoryCard";
import Lightbox from "../components/common/Lightbox";
import Toast from "../components/common/Toast";
import { useMemSpace } from "../context/MemSpaceContext";
import { getMockAnswer } from "../data/askData";
import { memoriesAPI, peopleAPI, placesAPI } from "../services/api";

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
  const initialQuery = searchParams.get("q") || "";

  // Standard Memories States
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedYear, setSelectedYear] = useState("All");
  const [selectedLocation, setSelectedLocation] = useState("All");
  const [layout, setLayout] = useState("grid"); // grid | list
  const [sortOrder, setSortOrder] = useState("newest"); // newest | oldest
  const [viewFilter, setViewFilter] = useState("all"); // all | favorites | archived
  const [isMultiSelectActive, setIsMultiSelectActive] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [toast, setToast] = useState(null);

  // AI Assistant States
  const [inputQuery, setInputQuery] = useState(initialQuery);
  const [response, setResponse] = useState(initialQuery ? getMockAnswer(initialQuery) : null);
  const [isThinking, setIsThinking] = useState(false);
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

  const loadMemories = useCallback(async () => {
    await Promise.resolve();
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
      const normalized = data.map((m) => ({
        ...m,
        id: m._id,
        favorite: m.isFavorite || false,
        archived: m.isArchived || false
      }));
      setMemoriesList(normalized);
    } catch (err) {
      console.error("Failed to load memories", err);
      setMemoriesError(err.message || "Failed to load memories");
      setMemoriesList([]);
    } finally {
      setIsLoadingMemories(false);
    }
  }, [activeMemSpaceId]);

  const loadPeopleAndPlaces = useCallback(async () => {
    await Promise.resolve();
    if (!activeMemSpaceId) {
      Promise.resolve().then(() => {
        setPeople([]);
        setPlaces([]);
      });
      return;
    }

    try {
      const ppl = await peopleAPI.list(activeMemSpaceId);
      const plc = await placesAPI.list(activeMemSpaceId);
      setPeople(ppl.map((p) => ({ ...p, id: p.key })));
      setPlaces(plc.map((p) => ({ ...p, id: p.key })));
    } catch (err) {
      console.error("Failed to load people and places", err);
      setPeople([]);
      setPlaces([]);
    }
  }, [activeMemSpaceId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadMemories();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadPeopleAndPlaces();
  }, [activeMemSpaceId, loadMemories, loadPeopleAndPlaces]);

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

  // FIXED: AddMemoryModal already saves the memory to MongoDB itself via
  // POST /api/memories/upload (see AddMemoryModal.jsx handleSubmit). It then
  // calls onAdd(savedMemory) purely to let this page refresh its list —
  // NOT as a request to create another memory.
  //
  // The previous version of this function called `memoriesAPI.create(newMem)`
  // here, which hits POST /api/memories (the plain JSON-only create route)
  // and inserted a SECOND document for the same album, with the same title/
  // description but no media files attached. That's what caused every
  // imported album to appear twice in the UI and twice in MongoDB.
  //
  // The fix: just reload the list from the server. Do not create anything.
  const handleAddMemory = async () => {
    await loadMemories();
  };

  const handleFavoriteToggle = async (id) => {
    const found = memoriesList.find((m) => m.id === id);
    if (!found) return;
    try {
      await memoriesAPI.update(id, { isFavorite: !found.favorite });
      await loadMemories();
    } catch (err) {
      console.error("Failed to toggle favorite", err);
    }
  };

  const handleArchiveToggle = async (id) => {
    const found = memoriesList.find((m) => m.id === id);
    if (!found) return;
    try {
      await memoriesAPI.update(id, { isArchived: !found.archived });
      await loadMemories();
    } catch (err) {
      console.error("Failed to toggle archive", err);
    }
  };

  const handleSelectToggle = (id) => {
    setSelectedIds((prev) => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleBulkDelete = async () => {
    try {
      for (const id of selectedIds) {
        await memoriesAPI.delete(id);
      }
      await loadMemories();
      setSelectedIds([]);
      setIsMultiSelectActive(false);
    } catch (err) {
      console.error("Failed to bulk delete", err);
    }
  };

  const handleBulkArchive = async () => {
    try {
      for (const id of selectedIds) {
        await memoriesAPI.update(id, { isArchived: true });
      }
      await loadMemories();
      setSelectedIds([]);
      setIsMultiSelectActive(false);
    } catch (err) {
      console.error("Failed to bulk archive", err);
    }
  };

  const handleShare = () => {
    setToast({ message: "Share links generated for chosen memory assets!", type: "success" });
  };

  const handleMoveMemories = async (targetSpaceId) => {
    if (!targetSpaceId) return;
    try {
      for (const id of selectedIds) {
        await memoriesAPI.update(id, { memSpaceId: targetSpaceId });
      }
      await loadMemories();
      setSelectedIds([]);
      setIsMultiSelectActive(false);
    } catch (err) {
      console.error("Failed to move memories", err);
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
    setIsThinking(true);
    setResponse(null);

    setTimeout(() => {
      setResponse(getMockAnswer(queryText));
      setIsThinking(false);
    }, 3500);
  }, []);

  const handleAskSubmit = (e) => {
    e.preventDefault();
    handleAsk(inputQuery);
  };

  // Standard Filtering pipeline
  const filteredMemories = memoriesList
    .filter((m) => {
      const matchesSpace = filterMemory(m);

      const matchesSearch =
        m.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        m.location.toLowerCase().includes(searchTerm.toLowerCase()) ||
        m.description.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesYear =
        selectedYear === "All" || m.dateFormatted.includes(selectedYear);

      const matchesLocation =
        selectedLocation === "All" || m.location.includes(selectedLocation);

      const matchesFilter =
        viewFilter === "all" ? !m.archived :
        viewFilter === "favorites" ? m.favorite && !m.archived :
        viewFilter === "archived" ? m.archived : true;

      return matchesSpace && matchesSearch && matchesYear && matchesLocation && matchesFilter;
    })
    .sort((a, b) => {
      const dateA = a.startDate || a.dateFormatted;
      const dateB = b.startDate || b.dateFormatted;
      if (sortOrder === "newest") {
        return dateB.localeCompare(dateA);
      } else {
        return dateA.localeCompare(dateB);
      }
    });

  return (
    <AppLayout
      title="Memory Vaults"
      subtitle="UNIFIED SEARCH, FILTERS & AI COGNITIVE LOGS"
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
            COGNITIVE RAG ENGINE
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
          marginBottom: "15px"
        }}>
          <span style={{ display: "flex", alignItems: "center", color: "var(--text-muted)", marginLeft: "8px" }}>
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
              border: "none",
              background: "transparent",
              outline: "none",
              color: "var(--text-primary)",
              fontSize: "0.95rem"
            }}
          />
          <button type="submit" className="primary-button" disabled={isThinking}>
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
              <span style={{ fontSize: "10px", fontWeight: "700", color: "var(--text-muted)", letterSpacing: "1px" }}>COGNITIVE RECONSTRUCTION FOR</span>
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
                <span style={{ display: "block", fontSize: "10px", color: "var(--text-muted)", fontWeight: "600", letterSpacing: "0.5px", marginBottom: "4px" }}>RECONSTRUCTED DATE</span>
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
                <span style={{ display: "block", fontSize: "11px", color: "var(--text-muted)", fontWeight: "700", letterSpacing: "0.5px", marginBottom: "8px" }}>PEOPLE IN EVIDENCE</span>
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
                <span style={{ display: "block", fontSize: "11px", color: "var(--text-muted)", fontWeight: "700", letterSpacing: "0.5px", marginBottom: "8px" }}>PROVENANCE SOURCES</span>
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
                <span style={{ display: "block", fontSize: "11px", color: "var(--text-muted)", fontWeight: "700", letterSpacing: "0.5px", marginBottom: "10px" }}>RETRIEVED MEDIA EVIDENCE</span>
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

      {/* 3. STANDARD FILTERS & ACTIONS (LAYERED CARD) */}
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
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div style={{ display: "flex", gap: "1rem", width: "100%" }}>
            <div className="search-input-group" style={{ flexGrow: 1 }}>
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

            <div style={{ display: "flex", gap: "0.5rem" }}>
              <button 
                className={`secondary-button compact ${layout === "grid" ? "active" : ""}`}
                onClick={() => setLayout("grid")}
                style={{ background: layout === "grid" ? "var(--accent-transparent)" : "none", border: "1px solid var(--border-color)" }}
              >
                Grid
              </button>
              <button 
                className={`secondary-button compact ${layout === "list" ? "active" : ""}`}
                onClick={() => setLayout("list")}
                style={{ background: layout === "list" ? "var(--accent-transparent)" : "none", border: "1px solid var(--border-color)" }}
              >
                List
              </button>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem" }}>
            <div className="filter-dropdowns" style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="filter-select"
              >
                <option value="All">All Years</option>
                <option value="2026">2026</option>
                <option value="2025">2025</option>
              </select>

              <select
                value={selectedLocation}
                onChange={(e) => setSelectedLocation(e.target.value)}
                className="filter-select"
              >
                <option value="All">All Locations</option>
                <option value="Goa">Goa</option>
                <option value="Hyderabad">Hyderabad</option>
                <option value="Warangal">Warangal</option>
                <option value="Vizag">Vizag</option>
              </select>

              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                className="filter-select"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
              </select>

              <select
                value={viewFilter}
                onChange={(e) => setViewFilter(e.target.value)}
                className="filter-select"
              >
                <option value="all">Active Memories</option>
                <option value="favorites">Favorites</option>
                <option value="archived">Archived</option>
              </select>
            </div>

            <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
              {isMultiSelectActive ? (
                <>
                  <select 
                    onChange={(e) => {
                      handleMoveMemories(e.target.value);
                      e.target.value = "";
                    }}
                    style={{
                      padding: "6px",
                      background: "var(--bg-tertiary)",
                      color: "var(--text-primary)",
                      border: "1px solid var(--border-color)",
                      borderRadius: "4px",
                      fontSize: "12px",
                      cursor: "pointer"
                    }}
                  >
                    <option value="">Move selected to...</option>
                    <option value="personal">Personal Space</option>
                    <option value="family">Family Space</option>
                    <option value="friends">Friend Crew</option>
                    <option value="work">Office Portal</option>
                  </select>
                  <button className="secondary-button compact" onClick={() => { setIsMultiSelectActive(false); setSelectedIds([]); }}>
                    Cancel
                  </button>
                  <button className="primary-button compact" onClick={handleBulkArchive} disabled={selectedIds.length === 0}>
                    Archive ({selectedIds.length})
                  </button>
                  <button className="primary-button compact" onClick={handleBulkDelete} disabled={selectedIds.length === 0} style={{ background: "#ef4444" }}>
                    Delete ({selectedIds.length})
                  </button>
                </>
              ) : (
                <>
                  <button className="secondary-button compact" onClick={() => setIsMultiSelectActive(true)}>
                    Select Multiple
                  </button>
                  <button className="primary-button compact" onClick={handleShare}>
                    Share Catalog
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 4. RESULTS SECTION */}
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
        <div className="results-meta-header" style={{ marginBottom: "1.5rem" }}>
          <span style={{ color: "var(--text-secondary)" }}>
            {isLoadingMemories ? (
              "Loading memories..."
            ) : memoriesError ? (
              <span style={{ color: "#ef4444" }}>Error: {memoriesError}</span>
            ) : (
              `Showing <strong>${filteredMemories.length}</strong> reconstructed memories`
            )}
          </span>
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
        ) : filteredMemories.length > 0 ? (
          <div 
            className="memories-container"
            style={{
              display: "grid",
              gridTemplateColumns: layout === "grid" ? "repeat(auto-fill, minmax(280px, 1fr))" : "1fr",
              gap: "1.5rem"
            }}
          >
            {filteredMemories.map((mem) => (
              <MemoryCard 
                key={mem.id} 
                memory={mem} 
                layout={layout}
                isMultiSelectActive={isMultiSelectActive}
                isSelected={selectedIds.includes(mem.id)}
                onSelectToggle={handleSelectToggle}
                onFavoriteToggle={handleFavoriteToggle}
                onArchiveToggle={handleArchiveToggle}
              />
            ))}
          </div>
        ) : (
          <div className="empty-state-container">
            <div className="empty-state-icon-ring">
              <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <path d="m3 9 9-6 9 6" />
                <path d="M9 22V12h6v10" />
              </svg>
            </div>
            <h3 className="empty-state-title">
              {memoriesList.length === 0 
                ? `No memories in ${activeMemSpace?.name || "this MemSpace"} yet` 
                : "No memories match your search"}
            </h3>
            <p className="empty-state-body">
              {memoriesList.length === 0
                ? "Start preserving your first moment in this MemSpace."
                : "Try adjusting your filters, search terms, or clearing the current selection to see more results."}
            </p>
            <div className="empty-state-actions">
              {memoriesList.length === 0 ? (
                <button className="primary-button compact" onClick={() => document.querySelector('.add-memory-button')?.click()}>
                  <Plus size={14} strokeWidth={2} /> Add Memory
                </button>
              ) : (
                (searchTerm || selectedYear !== "All" || selectedLocation !== "All" || viewFilter !== "all") && (
                  <button
                    className="secondary-button compact"
                    onClick={() => { setSearchTerm(""); setSelectedYear("All"); setSelectedLocation("All"); setViewFilter("all"); }}
                  >
                    Clear All Filters
                  </button>
                )
              )}
            </div>
          </div>
        )}

      </div>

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
        
        <form onSubmit={handleGenerateStory} style={{ display: "flex", gap: "10px" }}>
          <select 
            value={selectedStoryMemory} 
            onChange={(e) => setSelectedStoryMemory(e.target.value)}
            style={{
              flex: 1,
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

      {selectedMedia && (
        <Lightbox item={selectedMedia} onClose={() => setSelectedMedia(null)} />
      )}
      <Toast message={toast?.message} type={toast?.type} onClose={() => setToast(null)} />
    </AppLayout>
  );
}

export default MemoriesPage;
