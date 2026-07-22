import { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout";
import Lightbox from "../components/common/Lightbox";
import { SAMPLE_QUESTIONS, getMockAnswer } from "../data/askData";

function AskMemoriesPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const initialQuery = searchParams.get("q") || "";

  const [inputQuery, setInputQuery] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [response, setResponse] = useState(initialQuery ? getMockAnswer(initialQuery) : null);
  const [isThinking, setIsThinking] = useState(false);
  const [selectedMedia, setSelectedMedia] = useState(null);

  useEffect(() => {
    if (initialQuery) {
      handleAsk(initialQuery);
    }
  }, [initialQuery]);

  const handleAsk = (queryText) => {
    if (!queryText.trim()) return;
    setActiveQuery(queryText);
    setIsThinking(true);
    setResponse(null);

    setTimeout(() => {
      setResponse(getMockAnswer(queryText));
      setIsThinking(false);
    }, 900);
  };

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
          <span className="sample-label">Sample Questions:</span>
          <div className="sample-chips">
            {SAMPLE_QUESTIONS.map((q, idx) => (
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

      {/* THINKING STATE */}
      {isThinking && (
        <div className="rag-thinking-state">
          <div className="thinking-spinner">◈</div>
          <h3>Reconstructing Memory Evidence...</h3>
          <p>Analyzing Google Photos EXIF • Correlating Instagram Timestamps • Parsing OCR</p>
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
