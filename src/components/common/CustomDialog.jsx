import { useState } from "react";
import { X } from "lucide-react";

function CustomDialog({
  isOpen,
  type = "alert", // alert | confirm | prompt | select
  title,
  message,
  placeholder = "",
  defaultValue = "",
  options = [], // [{ id/value, name/label }]
  confirmText = "Confirm",
  cancelText = "Cancel",
  onConfirm,
  onClose
}) {
  const [inputValue, setInputValue] = useState(defaultValue);
  const [selectValue, setSelectValue] = useState(() => {
    return options.length > 0 ? options[0].id || options[0].value || "" : "";
  });

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (type === "prompt") {
      onConfirm(inputValue);
    } else if (type === "select") {
      onConfirm(selectValue);
    } else {
      onConfirm();
    }
  };

  return (
    <div
      className="search-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title || "Dialog"}
      onClick={onClose}
    >
      <div
        className="add-memory-modal"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: "440px",
          borderRadius: "16px",
          background: "var(--bg-card)",
          border: "1px solid var(--border-color)",
          boxShadow: "var(--shadow-lg)",
          backdropFilter: "blur(10px)",
          padding: "24px"
        }}
      >
        <div
          className="modal-header"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "16px",
            borderBottom: "1px solid var(--border-color-subtle)",
            paddingBottom: "12px"
          }}
        >
          <h3 style={{ margin: 0, fontSize: "1.25rem", color: "var(--text-primary)", fontWeight: "600" }}>
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--text-secondary)",
              cursor: "pointer",
              padding: "4px"
            }}
            aria-label="Close"
          >
            <X size={20} strokeWidth={2} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: "24px" }}>
            {message && (
              <p
                style={{
                  color: "var(--text-secondary)",
                  fontSize: "0.9rem",
                  lineHeight: "1.5",
                  marginBottom: type !== "alert" && type !== "confirm" ? "16px" : "0",
                  textAlign: "left"
                }}
              >
                {message}
              </p>
            )}

            {type === "prompt" && (
              <input
                type="text"
                placeholder={placeholder}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                autoFocus
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  background: "var(--bg-tertiary)",
                  color: "var(--text-primary)",
                  border: "1px solid var(--border-color)",
                  borderRadius: "8px",
                  fontSize: "0.9rem",
                  outline: "none"
                }}
              />
            )}

            {type === "select" && (
              <select
                value={selectValue}
                onChange={(e) => setSelectValue(e.target.value)}
                autoFocus
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  background: "var(--bg-tertiary)",
                  color: "var(--text-primary)",
                  border: "1px solid var(--border-color)",
                  borderRadius: "8px",
                  fontSize: "0.9rem",
                  outline: "none"
                }}
              >
                {options.map((opt) => (
                  <option key={opt.id || opt.value} value={opt.id || opt.value}>
                    {opt.name || opt.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div
            className="modal-actions"
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: "12px",
              borderTop: "1px solid var(--border-color-subtle)",
              paddingTop: "16px"
            }}
          >
            {type !== "alert" && (
              <button
                type="button"
                className="secondary-button compact"
                onClick={onClose}
                style={{
                  padding: "8px 16px",
                  background: "transparent",
                  color: "var(--text-secondary)",
                  border: "1px solid var(--border-color)",
                  borderRadius: "6px",
                  cursor: "pointer",
                  fontSize: "0.85rem"
                }}
              >
                {cancelText}
              </button>
            )}
            <button
              type="submit"
              className="primary-button compact"
              style={{
                padding: "8px 16px",
                background: "var(--accent-gradient)",
                color: "white",
                border: "none",
                borderRadius: "6px",
                cursor: "pointer",
                fontWeight: "600",
                fontSize: "0.85rem"
              }}
            >
              {confirmText}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default CustomDialog;
