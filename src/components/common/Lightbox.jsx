import { useState } from "react";
import { X } from "lucide-react";

function Lightbox({ item, onClose }) {
  const [showMetadata, setShowMetadata] = useState(true);

  if (!item) return null;

  return (
    <div className="lightbox-backdrop" onClick={onClose}>
      <div className="lightbox-container" onClick={(e) => e.stopPropagation()}>
        <button className="lightbox-close" onClick={onClose} aria-label="Close Lightbox">
          <X size={18} strokeWidth={2} />
        </button>

        <div className="lightbox-media-wrapper">
          <img src={item.url} alt={item.caption || "Memory detail"} className="lightbox-image" />
        </div>

        <div className={`lightbox-sidebar ${showMetadata ? "open" : ""}`}>
          <div className="lightbox-header">
            <h3>{item.caption || "Memory Detail"}</h3>
            <button className="metadata-toggle" onClick={() => setShowMetadata(!showMetadata)}>
              {showMetadata ? "Hide Details" : "Show Details"}
            </button>
          </div>

          {showMetadata && (
            <div className="lightbox-meta-content">
              <div className="meta-row">
                <span className="meta-label">Timestamp</span>
                <span className="meta-value">{item.timestamp || "July 13, 2026 18:45"}</span>
              </div>
              <div className="meta-row">
                <span className="meta-label">Platform Source</span>
                <span className="meta-value badge">{item.source || "Google Photos"}</span>
              </div>
              <div className="meta-row">
                <span className="meta-label">Camera EXIF</span>
                <span className="meta-value">{item.exif || "Sony A7 III • 35mm • f/2.8"}</span>
              </div>
              <div className="meta-row">
                <span className="meta-label">Associated Event</span>
                <span className="meta-value">Goa Beach Trip 2026</span>
              </div>
              <div className="meta-row">
                <span className="meta-label">Multimodal Tags</span>
                <div className="meta-tags">
                  <span className="tag">Beach</span>
                  <span className="tag">Sunset</span>
                  <span className="tag">Friends</span>
                  <span className="tag">High Resolution</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default Lightbox;
