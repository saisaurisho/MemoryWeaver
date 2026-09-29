import { useToast } from "../../context/ToastContext";
import { CheckCircle, XCircle, Info, AlertTriangle, X } from "lucide-react";

function ToastContainer() {
  const { toasts, removeToast } = useToast();

  const getIcon = (type) => {
    switch (type) {
      case "success":
        return <CheckCircle size={18} strokeWidth={2} />;
      case "error":
        return <XCircle size={18} strokeWidth={2} />;
      case "warning":
        return <AlertTriangle size={18} strokeWidth={2} />;
      case "info":
      default:
        return <Info size={18} strokeWidth={2} />;
    }
  };

  const getIconColor = (type) => {
    switch (type) {
      case "success":
        return "#10b981";
      case "error":
        return "#ef4444";
      case "warning":
        return "#f59e0b";
      case "info":
      default:
        return "var(--accent-primary)";
    }
  };

  const getBorderColor = (type) => {
    switch (type) {
      case "success":
        return "rgba(16, 185, 129, 0.3)";
      case "error":
        return "rgba(239, 68, 68, 0.3)";
      case "warning":
        return "rgba(245, 158, 11, 0.3)";
      case "info":
      default:
        return "rgba(124, 58, 237, 0.3)";
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        bottom: "24px",
        right: "24px",
        zIndex: 10000,
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        pointerEvents: "none"
      }}
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`toast-notification-item toast-${toast.type}`}
          style={{
            pointerEvents: "auto",
            background: "var(--bg-card)",
            backdropFilter: "blur(12px)",
            border: `1px solid ${getBorderColor(toast.type)}`,
            borderRadius: "12px",
            padding: "12px 16px",
            boxShadow: "0 8px 24px rgba(0, 0, 0, 0.18), 0 0 0 1px var(--accent-border)",
            display: "flex",
            alignItems: "center",
            gap: "12px",
            minWidth: "300px",
            maxWidth: "360px",
            animation: "toastSlideIn 0.3s ease",
            transition: "all 0.3s ease",
            color: "var(--text-primary)"
          }}
        >
          <div style={{
            width: "24px",
            height: "24px",
            borderRadius: "50%",
            background: "var(--bg-tertiary)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0
          }}>
            <span style={{ color: getIconColor(toast.type) }}>
              {getIcon(toast.type)}
            </span>
          </div>
          
          <span style={{
            flex: 1,
            fontSize: "0.9rem",
            color: "var(--text-primary)",
            fontWeight: "500",
            lineHeight: "1.4"
          }}>
            {toast.message}
          </span>

          <button
            onClick={() => removeToast(toast.id)}
            style={{
              background: "none",
              border: "none",
              color: "var(--text-muted)",
              cursor: "pointer",
              padding: "4px",
              borderRadius: "6px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              transition: "all 0.2s ease"
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.background = "var(--bg-tertiary)";
              e.currentTarget.style.color = "var(--text-primary)";
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.background = "transparent";
              e.currentTarget.style.color = "var(--text-muted)";
            }}
          >
            <X size={14} strokeWidth={2} />
          </button>
        </div>
      ))}
    </div>
  );
}

export default ToastContainer;
