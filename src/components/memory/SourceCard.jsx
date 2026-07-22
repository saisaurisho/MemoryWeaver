import { useState } from "react";

function SourceCard({ source, onSync, onConnect }) {
  const [isSyncing, setIsSyncing] = useState(false);
  const [progress, setProgress] = useState(0);

  const handleSyncClick = () => {
    setIsSyncing(true);
    setProgress(15);
    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          setIsSyncing(false);
          if (onSync) onSync(source.name);
          return 100;
        }
        return prev + 25;
      });
    }, 400);
  };

  return (
    <div className="source-card">
      <div className="source-header">
        <div className="source-icon-box">{source.icon}</div>
        <div className="source-title-meta">
          <h3>{source.name}</h3>
          <span className="category-label">{source.category}</span>
        </div>
        <span className={`status-pill ${source.badgeColor}`}>
          {isSyncing ? "Syncing..." : source.status}
        </span>
      </div>

      <p className="source-desc">{source.description}</p>

      {isSyncing && (
        <div className="sync-progress-bar-wrapper">
          <div className="sync-progress-bar" style={{ width: `${progress}%` }}></div>
          <span className="progress-text">Processing archive... {progress}%</span>
        </div>
      )}

      <div className="source-stats-row">
        <div>
          <span>Account / Path</span>
          <strong>{source.connectedAccount}</strong>
        </div>
        <div>
          <span>Items Synced</span>
          <strong>{source.itemsSynced} items ({source.size})</strong>
        </div>
        <div>
          <span>Last Sync</span>
          <strong>{source.lastSynced}</strong>
        </div>
      </div>

      <div className="source-actions">
        {source.status === "Connected" ? (
          <>
            <button className="primary-button compact" onClick={handleSyncClick} disabled={isSyncing}>
              {isSyncing ? "Syncing..." : "Sync Now"}
            </button>
            <button className="secondary-button compact">Manage Connection</button>
          </>
        ) : (
          <button className="primary-button compact" onClick={() => onConnect(source.name)}>
            Connect {source.name}
          </button>
        )}
      </div>
    </div>
  );
}

export default SourceCard;
