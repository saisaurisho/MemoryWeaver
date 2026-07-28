import { useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout";
import TimelineEvent from "../components/memory/TimelineEvent";
import Lightbox from "../components/common/Lightbox";
import { MOCK_MEMORIES } from "../data/memoriesData";
import { MOCK_PEOPLE } from "../data/peopleData";

function MemoryDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [selectedMedia, setSelectedMedia] = useState(null);
  const [activeTab, setActiveTab] = useState("timeline");

  const memory = MOCK_MEMORIES.find((m) => m.id === id) || MOCK_MEMORIES[0];
  const taggedPeople = MOCK_PEOPLE.filter((p) => memory.peopleIds?.includes(p.id));

  // Flatten all media for the gallery tab
  const allMedia = memory.timeline
    ? memory.timeline.flatMap((t) => t.media || [])
    : [];

  return (
    <AppLayout title={memory.title} subtitle="RECONSTRUCTED MEMORY DETAIL">
      {/* HERO BANNER */}
      <div className="memory-detail-hero">
        <img src={memory.coverImage} alt={memory.title} className="hero-bg-img" />
        <div className="hero-overlay"></div>

        <div className="hero-content-inner">
          <Link to="/memories" className="back-link" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12"></line>
              <polyline points="12 19 5 12 12 5"></polyline>
            </svg>
            Back to Memories
          </Link>

          <div className="hero-meta-row">
            <span className="hero-badge">📍 {memory.location}</span>
            <span className="hero-badge">📅 {memory.dateFormatted}</span>
            <span className="hero-badge">📸 {memory.mediaCount} Media Assets</span>
          </div>

          <h1 className="memory-hero-title">{memory.title}</h1>
          <p className="memory-hero-subtitle">{memory.subtitle}</p>
          <p className="memory-hero-desc">{memory.description}</p>
        </div>
      </div>

      {/* AI SUMMARY CARD */}
      <div className="ai-summary-card">
        <div className="summary-header">
          <span className="sparkle-icon">✦</span>
          <h3>AI Event Reconstruction Summary</h3>
          <span className="confidence-pill">98% Grounded Evidence</span>
        </div>
        <p className="summary-text">{memory.aiSummary}</p>

        <div className="provenance-row">
          <span>Data Sources Connected:</span>
          {memory.sources?.map((s, idx) => (
            <span key={idx} className="source-tag-pill">
              {s.name} ({s.count} items)
            </span>
          ))}
        </div>
      </div>

      {/* TABS NAVIGATION */}
      <div className="detail-tabs">
        <button
          className={`tab-btn ${activeTab === "timeline" ? "active" : ""}`}
          onClick={() => setActiveTab("timeline")}
        >
          ⏱ Visual Timeline ({memory.timeline?.length || 0} Days)
        </button>
        <button
          className={`tab-btn ${activeTab === "gallery" ? "active" : ""}`}
          onClick={() => setActiveTab("gallery")}
        >
          🖼 All Media ({allMedia.length})
        </button>
        <button
          className={`tab-btn ${activeTab === "people" ? "active" : ""}`}
          onClick={() => setActiveTab("people")}
        >
          👥 People Tagged ({taggedPeople.length})
        </button>
      </div>

      {/* TAB CONTENT: TIMELINE */}
      {activeTab === "timeline" && (
        <div className="timeline-view-container">
          {memory.timeline?.map((event, idx) => (
            <TimelineEvent
              key={idx}
              event={event}
              onMediaClick={(media) => setSelectedMedia(media)}
            />
          ))}
        </div>
      )}

      {/* TAB CONTENT: GALLERY */}
      {activeTab === "gallery" && (
        <div className="media-gallery-grid">
          {allMedia.map((item) => (
            <div
              key={item.id}
              className="gallery-item"
              onClick={() => setSelectedMedia(item)}
            >
              <img src={item.url} alt={item.caption} loading="lazy" />
              <div className="gallery-hover-info">
                <p>{item.caption}</p>
                <span>{item.source} • {item.timestamp}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB CONTENT: PEOPLE */}
      {activeTab === "people" && (
        <div className="people-grid-container">
          {taggedPeople.map((person) => (
            <div
              key={person.id}
              className="person-card compact"
              onClick={() => navigate(`/people/${person.id}`)}
            >
              <img src={person.avatar} alt={person.name} className="mini-avatar-large" />
              <div>
                <h4>{person.name}</h4>
                <p>{person.relation}</p>
              </div>
              <span className="arrow-btn">→</span>
            </div>
          ))}
        </div>
      )}

      {/* LIGHTBOX FOR MEDIA VIEWING */}
      {selectedMedia && (
        <Lightbox
          item={selectedMedia}
          onClose={() => setSelectedMedia(null)}
        />
      )}
    </AppLayout>
  );
}

export default MemoryDetailPage;
