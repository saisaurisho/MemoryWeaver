import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { Link } from "react-router-dom";

function AboutPage() {
  return (
    <div className="landing-page">
      <Navbar />

      <main className="about-page-main">
        <section className="hero compact-hero">
          <div className="hero-content">
            <p className="hero-label">ACADEMIC RESEARCH & SYSTEM ARCHITECTURE</p>
            <h1>
              About MemoryWeaver
              <span> Reconstructing Personal History</span>
            </h1>
            <p className="hero-description">
              MemoryWeaver is an SDC-II project built to solve personal memory fragmentation across Google Photos, Instagram, Snapchat, device galleries, and chat exports.
            </p>
          </div>
        </section>

        <section className="about-section">
          <div className="about-container">
            <div className="about-content">
              <p className="section-label">THE PROBLEM</p>
              <h2>Memories are fragmented across platforms</h2>
              <p className="about-description">
                Our digital footprints exist in silos. Photos live in cloud backup, videos on phone drives, receipts and tickets in screenshots or PDFs, and stories in chat exports. When trying to remember an event like a Goa trip, searching keywords on a single photo app fails to capture the complete story.
              </p>

              <p className="section-label" style={{ marginTop: "40px" }}>THE SOLUTION</p>
              <h2>Multimodal Memory Retrieval & Event Reconstruction</h2>
              <p className="about-description">
                MemoryWeaver ingests multimodal data, extracts EXIF metadata, OCR text, facial features, and timestamp proximity to automatically group scattered assets into coherent Memory Collections.
              </p>

              <div className="architecture-box">
                <h3>System Architecture Pipeline</h3>
                <div className="pipeline-steps">
                  <div className="pipe-step">
                    <strong>1. Connectors</strong>
                    <span>Google Photos, Instagram Archive, Snapchat & Local DCIM</span>
                  </div>
                  <div className="pipe-arrow">→</div>
                  <div className="pipe-step">
                    <strong>2. Processing & OCR</strong>
                    <span>EXIF extraction, facial association & caption analysis</span>
                  </div>
                  <div className="pipe-arrow">→</div>
                  <div className="pipe-step">
                    <strong>3. Vector Storage</strong>
                    <span>Multimodal embeddings stored for Semantic Search</span>
                  </div>
                  <div className="pipe-arrow">→</div>
                  <div className="pipe-step">
                    <strong>4. RAG Engine</strong>
                    <span>Temporal ordering & grounded LLM memory answers</span>
                  </div>
                </div>
              </div>

              <div className="about-actions" style={{ marginTop: "40px" }}>
                <Link to="/app" className="primary-button">
                  Launch Memory Space
                </Link>
                <Link to="/" className="secondary-button">
                  Back to Home
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

export default AboutPage;
