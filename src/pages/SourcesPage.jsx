import { useState } from "react";
import AppLayout from "../components/layout/AppLayout";
import SourceCard from "../components/memory/SourceCard";
import Toast from "../components/common/Toast";
import { MOCK_SOURCES } from "../data/sourcesData";


function SourcesPage() {
  const [sources, setSources] = useState(MOCK_SOURCES);
  const [toast, setToast] = useState(null);
  const [activeModalSource, setActiveModalSource] = useState(null);

  const handleSync = (sourceName) => {
    setToast({
      message: `${sourceName} synchronized successfully! Memory graph updated.`,
      type: "success"
    });
  };

  const handleConnectTrigger = (sourceName) => {
    setActiveModalSource(sourceName);
  };

  const handleConfirmConnect = () => {
    if (!activeModalSource) return;
    setSources((prev) =>
      prev.map((s) =>
        s.name === activeModalSource
          ? {
              ...s,
              status: "Connected",
              connectedAccount: "Connected user account",
              itemsSynced: 42,
              lastSynced: "Just now",
              badgeColor: "success"
            }
          : s
      )
    );
    setToast({
      message: `${activeModalSource} connected successfully! Data ingestion queue started.`,
      type: "success"
    });
    setActiveModalSource(null);
  };

  return (
    <AppLayout title="Memory Sources & Connectors" subtitle="INGESTION & CONNECTOR LAYER">
      <div className="sources-intro-box">
        <div className="intro-text">
          <span className="sparkle-badge">✦ Modular Ingestion Architecture</span>
          <h2>Bring your memories together safely</h2>
          <p>
            Connect Google Photos, Instagram, Snapchat exports, local phone folders, and chat archives. Data processing occurs asynchronously with user consent and revocable permissions.
          </p>
        </div>
      </div>

      <div className="sources-grid">
        {sources.map((source) => (
          <SourceCard
            key={source.id}
            source={source}
            onSync={handleSync}
            onConnect={handleConnectTrigger}
          />
        ))}
      </div>

      {/* CONNECT MOCK MODAL */}
      {activeModalSource && (
        <div className="search-modal-backdrop" onClick={() => setActiveModalSource(null)}>
          <div className="add-memory-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Connect {activeModalSource}</h2>
              <button className="toast-close" onClick={() => setActiveModalSource(null)}>
                ✕
              </button>
            </div>

            <div className="connect-modal-body">
              <p>
                MemoryWeaver will request read access to ingest exported metadata, timestamps, and media assets.
              </p>
              <div className="permission-checklist">
                <div>✓ Read photos & videos metadata</div>
                <div>✓ Extract timestamp & EXIF geolocation</div>
                <div>✓ Voluntary access (Revocable anytime)</div>
              </div>
            </div>

            <div className="modal-actions">
              <button className="secondary-button" onClick={() => setActiveModalSource(null)}>
                Cancel
              </button>
              <button className="primary-button" onClick={handleConfirmConnect}>
                Authorize & Connect
              </button>
            </div>
          </div>
        </div>
      )}

      <Toast message={toast?.message} type={toast?.type} onClose={() => setToast(null)} />
    </AppLayout>
  );
}

export default SourcesPage;
