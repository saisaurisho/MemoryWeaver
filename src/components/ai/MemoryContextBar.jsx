import { useState } from "react";
import { Plus, X, Sparkles, ChevronDown, RefreshCw } from "lucide-react";

function MemoryContextBar({ 
  selectedMemories = [], 
  onAddMemories, 
  onRemoveMemory,
  onClearContext,
  searchScope = "auto",
  onSearchScopeChange,
  currentUserId
}) {
  const [showScopeDropdown, setShowScopeDropdown] = useState(false);

  const scopeOptions = [
    { id: "auto", label: "Current MemSpace + Shared", description: "Includes shared memories from friends" },
    { id: "memspace", label: "Current MemSpace Only", description: "Only memories in this MemSpace" },
    { id: "my", label: "My Memories", description: "All memories you created" },
    { id: "shared", label: "Shared With Me", description: "Memories shared by friends" },
    { id: "all", label: "All Accessible", description: "All memories you can access" }
  ];

  const currentScope = scopeOptions.find(s => s.id === searchScope) || scopeOptions[0];

  // Calculate ownership breakdown
  const calculateOwnership = () => {
    const yours = selectedMemories.filter(m => m.userId === currentUserId || m.isOwner).length;
    const shared = selectedMemories.length - yours;
    return { yours, shared };
  };

  const ownership = calculateOwnership();

  return (
    <div style={{
      padding: "12px 24px",
      background: "var(--bg-card)",
      borderTop: "1px solid var(--border-color)",
      borderBottom: "1px solid var(--border-color-subtle)",
      display: "flex",
      alignItems: "center",
      gap: "12px",
      flexWrap: "wrap"
    }}>
      {/* Context Label */}
      <div style={{
        display: "flex",
        alignItems: "center",
        gap: "6px",
        fontSize: "0.85rem",
        color: "var(--text-secondary)",
        fontWeight: "500"
      }}>
        <Sparkles size={14} strokeWidth={2} style={{ color: "var(--accent-primary)" }} />
        <span>Memory context:</span>
      </div>

      {/* Selected Memory Chips */}
      {selectedMemories.length > 0 ? (
        <>
          <div style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            flex: 1,
            minWidth: 0,
            overflowX: "auto",
            scrollbarWidth: "none"
          }}>
            {selectedMemories.slice(0, 5).map((memory) => {
              const isOwner = memory.userId === currentUserId || memory.isOwner;
              return (
                <div
                  key={memory.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "6px 10px",
                    background: isOwner ? "var(--accent-transparent)" : "rgba(255, 183, 178, 0.1)",
                    border: isOwner ? "1px solid var(--accent-border)" : "1px solid rgba(255, 183, 178, 0.3)",
                    borderRadius: "20px",
                    fontSize: "0.8rem",
                    color: isOwner ? "var(--accent-primary)" : "#ff6b6b",
                    fontWeight: "500",
                    whiteSpace: "nowrap",
                    maxWidth: "150px",
                    overflow: "hidden",
                    textOverflow: "ellipsis"
                  }}
                >
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                    {memory.title}
                  </span>
                  <button
                    onClick={() => onRemoveMemory?.(memory.id)}
                    style={{
                      background: "none",
                      border: "none",
                      color: isOwner ? "var(--accent-primary)" : "#ff6b6b",
                      cursor: "pointer",
                      padding: "2px",
                      display: "flex",
                      alignItems: "center"
                    }}
                    aria-label={`Remove ${memory.title} from context`}
                  >
                    <X size={12} strokeWidth={2} />
                  </button>
                </div>
              );
            })}
            
            {selectedMemories.length > 5 && (
              <div style={{
                padding: "6px 10px",
                background: "var(--bg-tertiary)",
                border: "1px solid var(--border-color)",
                borderRadius: "20px",
                fontSize: "0.8rem",
                color: "var(--text-muted)",
                fontWeight: "500"
              }}>
                +{selectedMemories.length - 5} more
              </div>
            )}
          </div>

          {/* Ownership breakdown */}
          <div style={{
            fontSize: "0.8rem",
            color: "var(--text-muted)",
            fontWeight: "500",
            display: "flex",
            alignItems: "center",
            gap: "8px"
          }}>
            <span>{selectedMemories.length} {selectedMemories.length === 1 ? 'memory' : 'memories'} selected</span>
            {ownership.yours > 0 && <span>({ownership.yours} yours)</span>}
            {ownership.shared > 0 && <span>({ownership.shared} shared)</span>}
          </div>

          {/* Clear Context Button */}
          <button
            onClick={onClearContext}
            style={{
              padding: "6px 12px",
              background: "var(--bg-tertiary)",
              border: "1px solid var(--border-color)",
              borderRadius: "8px",
              fontSize: "0.8rem",
              color: "var(--text-secondary)",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "4px"
            }}
            aria-label="Clear memory context"
          >
            <RefreshCw size={12} strokeWidth={2} />
            Clear
          </button>
        </>
      ) : (
        <div style={{
          fontSize: "0.85rem",
          color: "var(--text-muted)",
          fontStyle: "italic"
        }}>
          MemoryWeaver will automatically retrieve relevant memories
        </div>
      )}

      {/* Search Scope Dropdown */}
      <div style={{ position: "relative" }}>
        <button
          onClick={() => setShowScopeDropdown(!showScopeDropdown)}
          style={{
            padding: "6px 12px",
            background: "var(--bg-tertiary)",
            border: "1px solid var(--border-color)",
            borderRadius: "8px",
            fontSize: "0.8rem",
            color: "var(--text-secondary)",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "6px"
          }}
          aria-label="Change search scope"
          aria-expanded={showScopeDropdown}
        >
          <span>Searching: {currentScope.label}</span>
          <ChevronDown size={12} strokeWidth={2} />
        </button>

        {showScopeDropdown && (
          <>
            <div 
              style={{
                position: "fixed",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                zIndex: 998
              }}
              onClick={() => setShowScopeDropdown(false)}
            />
            <div style={{
              position: "absolute",
              top: "100%",
              right: 0,
              marginTop: "4px",
              background: "var(--bg-card)",
              border: "1px solid var(--border-color)",
              borderRadius: "8px",
              boxShadow: "var(--shadow-lg)",
              padding: "8px",
              zIndex: 999,
              minWidth: "220px"
            }}>
              {scopeOptions.map((option) => (
                <button
                  key={option.id}
                  onClick={() => {
                    onSearchScopeChange?.(option.id);
                    setShowScopeDropdown(false);
                  }}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    background: searchScope === option.id ? "var(--accent-transparent)" : "transparent",
                    border: searchScope === option.id ? "1px solid var(--accent-border)" : "none",
                    borderRadius: "6px",
                    fontSize: "0.85rem",
                    color: "var(--text-primary)",
                    cursor: "pointer",
                    textAlign: "left",
                    transition: "all 0.2s ease",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-start",
                    gap: "2px"
                  }}
                >
                  <span style={{ fontWeight: "500" }}>{option.label}</span>
                  <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{option.description}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Add Memories Button */}
      <button
        onClick={onAddMemories}
        style={{
          padding: "8px 16px",
          background: "var(--accent-gradient)",
          color: "#ffffff",
          border: "none",
          borderRadius: "10px",
          fontSize: "0.85rem",
          fontWeight: "600",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          gap: "6px",
          transition: "all 0.2s ease"
        }}
        aria-label="Add memories to context"
      >
        <Plus size={16} strokeWidth={2} />
        Add memories
      </button>
    </div>
  );
}

export default MemoryContextBar;