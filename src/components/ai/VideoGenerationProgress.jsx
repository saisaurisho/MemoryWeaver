import { Check, Circle, Loader2 } from "lucide-react";

function VideoGenerationProgress({ currentStage, stages }) {
  return (
    <div style={{
      padding: "20px",
      background: "var(--bg-card)",
      border: "1px solid var(--border-color)",
      borderRadius: "16px",
      maxWidth: "400px"
    }}>
      <div style={{
        fontSize: "0.95rem",
        color: "var(--text-primary)",
        marginBottom: "16px",
        fontWeight: "500"
      }}>
        Creating your video journal...
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        {stages.map((stage, index) => {
          const isCompleted = index < currentStage;
          const isCurrent = index === currentStage;

          return (
            <div
              key={stage.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                fontSize: "0.85rem",
                color: isCompleted ? "var(--accent-primary)" : isCurrent ? "var(--text-primary)" : "var(--text-muted)"
              }}
            >
              <div style={{
                width: "18px",
                height: "18px",
                borderRadius: "50%",
                border: "2px solid",
                borderColor: isCompleted ? "var(--accent-primary)" : isCurrent ? "var(--accent-primary)" : "var(--border-color)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "10px",
                background: isCurrent ? "var(--accent-transparent)" : "transparent"
              }}>
                {isCompleted ? (
                  <Check size={10} strokeWidth={2.5} />
                ) : isCurrent ? (
                  <Loader2 size={10} strokeWidth={2} className="spin" />
                ) : (
                  <Circle size={10} strokeWidth={2} />
                )}
              </div>
              <span style={{
                fontWeight: isCurrent ? "600" : "400"
              }}>
                {stage.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default VideoGenerationProgress;