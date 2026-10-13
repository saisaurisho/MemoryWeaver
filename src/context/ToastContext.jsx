import { createContext, useContext, useState, useCallback, useEffect } from "react";

const ToastContext = createContext(null);

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
};

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = "info") => {
    const id = Date.now();
    const toast = { id, message, type };

    setToasts(prev => {
      // Keep only the 2 most recent toasts
      const filtered = prev.filter(t => Date.now() - t.timestamp < 3000);
      return [...filtered, { ...toast, timestamp: Date.now() }];
    });

    // Auto-dismiss after 3.5 seconds
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3500);
  }, []);

  // Listen for global toast events (e.g. session expired, network alerts)
  useEffect(() => {
    const handleToastEvent = (e) => {
      if (e.detail?.message) {
        addToast(e.detail.message, e.detail.type || "info");
      }
    };
    window.addEventListener("mw-toast-alert", handleToastEvent);
    return () => window.removeEventListener("mw-toast-alert", handleToastEvent);
  }, [addToast]);

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const success = useCallback((message) => addToast(message, "success"), [addToast]);
  const error = useCallback((message) => addToast(message, "error"), [addToast]);
  const info = useCallback((message) => addToast(message, "info"), [addToast]);
  const warning = useCallback((message) => addToast(message, "warning"), [addToast]);

  return (
    <ToastContext.Provider value={{ toasts, addToast, removeToast, success, error, info, warning }}>
      {children}
    </ToastContext.Provider>
  );
};
