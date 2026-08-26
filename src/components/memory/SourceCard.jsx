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
    <div style={{
      padding: "20px",
      background: "var(--bg-card)",
      border: "1px solid var(--border-color)",
      borderRadius: "16px",
      display: "flex",
      flexDirection: "column",
      gap: "16px",
      transition: "border-color 0.2s ease, box-shadow 0.2s ease",
      minHeight: "280px"
    }}
    onMouseOver={(e) => {
      e.currentTarget.style.borderColor = "var(--accent-border)";
      e.currentTarget.style.boxShadow = "0 4px 12px rgba(0,0,0,0.1)";
    }}
    onMouseOut={(e) => {
      e.currentTarget.style.borderColor = "var(--border-color)";
      e.currentTarget.style.boxShadow = "none";
    }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
        <div style={{
          width: "44px",
          height: "44px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: "8px",
          background: "var(--accent-transparent)",
          color: "var(--accent-primary)"
        }}>
          {source.icon}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <h3 style={{ fontSize: "1.1rem", fontWeight: "600", color: "var(--text-primary)", margin: 0, lineHeight: "1.3" }}>
            {source.name}
          </h3>
          <span style={{
            fontSize: "0.75rem",
            color: "var(--accent-primary)",
            fontWeight: "600",
            textTransform: "uppercase",
            letterSpacing: "0.5px"
          }}>
            {source.category}
          </span>
        </div>
        <span style={{
          fontSize: "0.75rem",
          fontWeight: "600",
          padding: "4px 10px",
          borderRadius: "20px",
          background: source.badgeColor === "green" ? "rgba(16, 185, 129, 0.1)" : "var(--bg-tertiary)",
          color: source.badgeColor === "green" ? "#10b981" : "var(--text-muted)",
          border: source.badgeColor === "green" ? "1px solid rgba(16, 185, 129, 0.2)" : "1px solid var(--border-color)"
        }}>
          {isSyncing ? "Syncing..." : source.status}
        </span>
      </div>

      <p style={{ fontSize: "0.9rem", color: "var(--text-secondary)", lineHeight: "1.4", margin: 0, flex: 1 }}>
        {source.description}
      </p>

      {isSyncing && (
        <div>
          <div style={{
            width: "100%",
            height: "8px",
            background: "var(--bg-tertiary)",
            borderRadius: "20px",
            overflow: "hidden",
            border: "1px solid var(--border-color)",
            marginTop: "8px"
          }}>
            <div style={{
              width: `${progress}%`,
              height: "100%",
              background: "var(--accent-gradient)",
              borderRadius: "20px",
              transition: "width 0.3s ease"
            }} />
          </div>
          <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)", marginTop: "4px", display: "block" }}>
            Processing archive... {progress}%
          </span>
        </div>
      )}

      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
        padding: "12px",
        background: "var(--bg-tertiary)",
        borderRadius: "8px",
        border: "1px solid var(--border-color)"
      }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Account / Path</span>
          <strong style={{ fontSize: "0.9rem", fontWeight: "600", color: "var(--text-primary)" }}>
            {source.connectedAccount}
          </strong>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Items Synced</span>
          <strong style={{ fontSize: "0.9rem", fontWeight: "600", color: "var(--text-primary)" }}>
            {source.itemsSynced} items ({source.size})
          </strong>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Last Sync</span>
          <strong style={{ fontSize: "0.9rem", fontWeight: "600", color: "var(--text-primary)" }}>
            {source.lastSynced}
          </strong>
        </div>
      </div>

      <div style={{ display: "flex", gap: "8px", marginTop: "auto" }}>
        {source.status === "Connected" ? (
          <>
            <button
              onClick={handleSyncClick}
              disabled={isSyncing}
              style={{
                flex: 1,
                padding: "10px 16px",
                background: "var(--accent-transparent)",
                color: "var(--accent-primary)",
                border: "1px solid var(--accent-border)",
                borderRadius: "8px",
                fontSize: "0.9rem",
                fontWeight: "600",
                cursor: isSyncing ? "not-allowed" : "pointer",
                transition: "all 0.2s ease"
              }}
              onMouseOver={(e) => {
                if (!isSyncing) e.currentTarget.style.background = "var(--accent-border)";
              }}
              onMouseOut={(e) => {
                if (!isSyncing) e.currentTarget.style.background = "var(--accent-transparent)";
              }}
            >
              {isSyncing ? "Syncing..." : "Sync Now"}
            </button>
            <button
              style={{
                flex: 1,
                padding: "10px 16px",
                background: "transparent",
                color: "var(--text-primary)",
                border: "1px solid var(--border-color)",
                borderRadius: "8px",
                fontSize: "0.9rem",
                fontWeight: "600",
                cursor: "pointer",
                transition: "all 0.2s ease"
              }}
              onMouseOver={(e) => {
                e.currentTarget.style.background = "var(--bg-tertiary)";
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.background = "transparent";
              }}
            >
              Manage Connection
            </button>
          </>
        ) : (
          <button
            onClick={() => onConnect(source.name)}
            style={{
              width: "100%",
              padding: "10px 16px",
              background: "var(--accent-gradient)",
              color: "#ffffff",
              border: "none",
              borderRadius: "8px",
              fontSize: "0.9rem",
              fontWeight: "600",
              cursor: "pointer",
              transition: "all 0.2s ease"
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.background = "var(--accent-gradient-hover)";
              e.currentTarget.style.boxShadow = "0 4px 12px rgba(124, 58, 237, 0.3)";
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.background = "var(--accent-gradient)";
              e.currentTarget.style.boxShadow = "none";
            }}
          >
            Connect {source.name}
          </button>
        )}
      </div>
    </div>
  );
}

export default SourceCard;
