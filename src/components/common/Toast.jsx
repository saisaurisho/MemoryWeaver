import { useEffect } from "react";
import { CheckCircle2, AlertTriangle, Info, X } from "lucide-react";

function Toast({ message, type = "info", onClose, duration = 3000 }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => {
      onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [message, duration, onClose]);

  if (!message) return null;

  return (
    <div className={`toast-notification toast-${type}`}>
      <span className="toast-icon">
        {type === "success" ? <CheckCircle2 size={18} strokeWidth={2} /> : type === "warning" ? <AlertTriangle size={18} strokeWidth={2} /> : <Info size={18} strokeWidth={2} />}
      </span>
      <span className="toast-message">{message}</span>
      <button className="toast-close" onClick={onClose} aria-label="Close toast">
        <X size={16} strokeWidth={2} />
      </button>
    </div>
  );
}

export default Toast;
