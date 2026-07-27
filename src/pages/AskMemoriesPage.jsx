import { useState, useEffect, useCallback } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout";
import Lightbox from "../components/common/Lightbox";
import { getMockAnswer } from "../data/askData";
import { useMemSpace } from "../context/MemSpaceContext";
import { MOCK_PEOPLE } from "../data/peopleData";
import { MOCK_PLACES } from "../data/placesData";
import { MOCK_MEMORIES } from "../data/memoriesData";

function AskMemoriesPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { activeMemSpace, filterMemory } = useMemSpace();
  const initialQuery = searchParams.get("q") || "";

  const [inputQuery, setInputQuery] = useState(initialQuery);
  const [response, setResponse] = useState(initialQuery ? getMockAnswer(initialQuery) : null);
  const [isThinking, setIsThinking] = useState(false);
  const [selectedMedia, setSelectedMedia] = useState(null);
  const [dynamicChips, setDynamicChips] = useState([]);
  const [selectedStoryMemory, setSelectedStoryMemory] = useState("");
  const [generatedStory, setGeneratedStory] = useState("");
  const [isGeneratingStory, setIsGeneratingStory] = useState(false);

  const loadingMessages = [
    "Gathering Memories...",
    "Finding Connections...",
    "Understanding Relationships...",
    "Writing Your Story...",
    "Generating Video..."
  ];

  const [messageIndex, setMessageIndex] = useState(0);

  useEffect(() => {
    if (!isThinking && !isGeneratingStory) return;
    setMessageIndex(0);
    const interval = setInterval(() => {
      setMessageIndex((prev) => (prev + 1) % loadingMessages.length);
    }, 700);
    return () => clearInterval(interval);
  }, [isThinking, isGeneratingStory, loadingMessages.length]);

  const getInitialMemories = () => {
    const stored = localStorage.getItem("custom_memories");
    const customList = stored ? JSON.parse(stored) : [];
    return [...customList, ...MOCK_MEMORIES];
  };

  const handleGenerateStory = (e) => {
    e.preventDefault();
    if (!selectedStoryMemory) return;
    setIsGeneratingStory(true);
    setGeneratedStory("");
    
    setTimeout(() => {
      const memories = getInitialMemories();
      const selectedObj = memories.find(m => m.id === selectedStoryMemory);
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

  useEffect(() => {
    const memoriesInSpace = getInitialMemories().filter(filterMemory);
    const newChips = [];

    if (memoriesInSpace.length > 0) {
      const recent = memoriesInSpace[0];
      newChips.push(`What did we do during ${recent.title}?`);
    }

    const spacePeople = MOCK_PEOPLE.filter(p => 
      p.sharedMemories.some(id => memoriesInSpace.some(m => m.id === id))
    );
    if (spacePeople.length > 0) {
      newChips.push(`Find memories with ${spacePeople[0].name}`);
    }

    const spacePlaces = MOCK_PLACES.filter(p => 
      p.memoryIds.some(id => memoriesInSpace.some(m => m.id === id))
    );
    if (spacePlaces.length > 0) {
      newChips.push(`Show moments from ${spacePlaces[0].name}`);
    }

    const allTags = Array.from(new Set(memoriesInSpace.flatMap(m => m.tags || [])));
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

    setDynamicChips(newChips);
  }, [activeMemSpace, filterMemory]);

  useEffect(() => {
    if (initialQuery) {
      handleAsk(initialQuery);
    }
  }, [initialQuery, handleAsk]);

  const handleSubmit = (e) => {
    e.preventDefault();
    handleAsk(inputQuery);
  };

  return (
    <AppLayout title="Ask Your Memories" subtitle="NATURAL LANGUAGE MEMORY RETRIEVAL">
      {/* ASK QUERY INPUT HERO */}
      <div className="ask-hero-container">
        <div className="ask-hero-header">
          <span className="sparkle-badge">✦ Multimodal RAG Engine</span>
          <h2>Search your personal history with natural questions</h2>
          <p>MemoryWeaver analyzes timestamps, photos, EXIF data, chats, and locations to reconstruct answers.</p>
        </div>

        <form onSubmit={handleSubmit} className="ask-input-box">
          <span className="ask-input-icon">⌕</span>
          <input
            type="text"
            placeholder="Ask anything... e.g. 'What did we do on the second day in Goa?'"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
          />
          <button type="submit" className="primary-button" disabled={isThinking}>
            {isThinking ? "Searching Memory Graph..." : "Ask Memory"}
          </button>
        </form>

        {/* SUGGESTION CHIPS */}
        <div className="sample-questions-row">
          <span className="sample-label">Contextual Suggestions:</span>
          <div className="sample-chips">
            {dynamicChips.map((q, idx) => (
              <button
                key={idx}
                className="chip-button"
                onClick={() => {
                  setInputQuery(q);
                  handleAsk(q);
                }}
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* AI STORY GENERATOR */}
      <div className="settings-card" style={{ maxWidth: "800px", margin: "0 auto 30px auto", border: "1px solid var(--border-color)", padding: "20px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span style={{ fontSize: "24px" }}>✍️</span>
          <span className="confidence-pill" style={{ background: "var(--accent-transparent)", color: "var(--accent-primary)" }}>Nostalgic AI Stories</span>
        </div>
        <h3 style={{ marginTop: "12px", color: "var(--text-primary)" }}>AI Story Generator</h3>
        <p style={{ fontSize: "12px", color: "var(--text-secondary)", marginBottom: "15px" }}>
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
              borderRadius: "6px"
            }}
          >
            <option value="">Select a memory vault...</option>
            {getInitialMemories().filter(filterMemory).map(m => (
              <option key={m.id} value={m.id}>{m.title}</option>
            ))}
          </select>
          <button type="submit" className="primary-button" disabled={!selectedStoryMemory || isGeneratingStory}>
            {isGeneratingStory ? "Writing Story..." : "Generate Story"}
          </button>
        </form>

        {generatedStory && (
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

      {/* THINKING STATE */}
      {isThinking && (
        <div className="rag-thinking-state" style={{ padding: "30px", borderRadius: "18px", border: "1px solid var(--border-color)", background: "var(--bg-card)", display: "flex", flexDirection: "column", alignItems: "center", gap: "12px", maxWidth: "800px", margin: "0 auto 30px auto", textAlign: "center" }}>
          <div className="thinking-spinner" style={{ fontSize: "2rem", color: "var(--accent-primary)", animation: "float-core 2s ease-in-out infinite" }}>◈</div>
          <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.25rem", color: "var(--text-primary)" }}>{loadingMessages[messageIndex]}</h3>
          <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>Analyzing Google Photos EXIF • Correlating Instagram Timestamps • Parsing OCR</p>
        </div>
      )}

      {/* GENERATING STORY STATE */}
      {isGeneratingStory && (
        <div className="rag-thinking-state" style={{ padding: "30px", borderRadius: "18px", border: "1px solid var(--border-color)", background: "var(--bg-card)", display: "flex", flexDirection: "column", alignItems: "center", gap: "12px", maxWidth: "800px", margin: "0 auto 30px auto", textAlign: "center" }}>
          <div className="thinking-spinner" style={{ fontSize: "2rem", color: "var(--accent-secondary)", animation: "float-core 2s ease-in-out infinite" }}>✦</div>
          <h3 style={{ fontFamily: "DM Serif Display, serif", fontSize: "1.25rem", color: "var(--text-primary)" }}>{loadingMessages[messageIndex]}</h3>
          <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>Drafting narration • Weaving chronological timestamps • Enhancing sentiment highlights</p>
        </div>
      )}

      {/* RAG RESPONSE DISPLAY */}
      {response && !isThinking && (
        <div className="rag-response-container">
          <div className="response-header">
            <div className="query-meta">
              <span className="query-label">ANSWER FOR</span>
              <h3>"{response.question}"</h3>
            </div>
            <span className="confidence-badge">✦ {response.confidence}</span>
          </div>

          <div className="response-body">
            <p className="answer-text">{response.answer}</p>

            <div className="evidence-metadata-row">
              <div className="meta-item">
                <span>RECONSTRUCTED DATE</span>
                <strong>📅 {response.date}</strong>
              </div>
              <div className="meta-item">
                <span>LOCATION</span>
                <strong>📍 {response.location}</strong>
              </div>
              <div className="meta-item">
                <span>MATCHED COLLECTION</span>
                <button
                  className="link-btn"
                  onClick={() => navigate(`/memories/${response.memoryId}`)}
                >
                  {response.memoryTitle} →
                </button>
              </div>
            </div>

            {/* PEOPLE IN EVIDENCE */}
            {response.people && (
              <div className="evidence-people-section">
                <span>PEOPLE ASSOCIATED IN EVIDENCE</span>
                <div className="people-pills">
                  {response.people.map((name, i) => (
                    <span key={i} className="person-pill">
                      👤 {name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* PROVENANCE SOURCES */}
            {response.sourcesUsed && (
              <div className="provenance-section">
                <span>PROVENANCE / EVIDENCE SOURCES</span>
                <div className="source-badges">
                  {response.sourcesUsed.map((src, i) => (
                    <span key={i} className="provenance-pill">
                      ✓ {src}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* EVIDENCE MEDIA GALLERY */}
            {response.evidenceMedia && response.evidenceMedia.length > 0 && (
              <div className="evidence-media-section">
                <span>RETRIEVED MULTIMODAL MEDIA EVIDENCE</span>
                <div className="evidence-gallery">
                  {response.evidenceMedia.map((media, i) => (
                    <div
                      key={i}
                      className="evidence-card"
                      onClick={() => setSelectedMedia({ ...media, timestamp: response.date })}
                    >
                      <img src={media.url} alt={media.caption} />
                      <div className="evidence-caption-box">
                        <strong>{media.caption}</strong>
                        <span>Source: {media.source}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {selectedMedia && (
        <Lightbox item={selectedMedia} onClose={() => setSelectedMedia(null)} />
      )}
    </AppLayout>
  );
}

export default AskMemoriesPage;
