import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useMemSpace } from "../../context/MemSpaceContext";
import { authAPI } from "../../services/api";
import CustomDialog from "../common/CustomDialog";

function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { 
    memSpaces, 
    activeMemSpace,
    activeMemSpaceId, 
    setActiveMemSpaceId, 
    createSpace, 
    deleteSpace,
    renameSpace,
    mergeSpaces
  } = useMemSpace();

  const [isCreatingSpace, setIsCreatingSpace] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState("");
  const [user, setUser] = useState(null);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const [dialogConfig, setDialogConfig] = useState({
    isOpen: false,
    type: "alert",
    title: "",
    message: "",
    placeholder: "",
    defaultValue: "",
    options: [],
    confirmText: "Confirm",
    cancelText: "Cancel",
    onConfirm: () => {},
  });

  const showDialog = (config) => {
    setDialogConfig({
      isOpen: true,
      confirmText: "Confirm",
      cancelText: "Cancel",
      type: "alert",
      title: "",
      message: "",
      placeholder: "",
      defaultValue: "",
      options: [],
      onConfirm: () => {},
      ...config
    });
  };

  const closeDialog = () => {
    setDialogConfig((prev) => ({ ...prev, isOpen: false }));
  };

  useEffect(() => {
    async function fetchUser() {
      try {
        const data = await authAPI.getProfile();
        if (data && data.user) {
          setUser(data.user);
        }
      } catch (err) {
        console.error("Error loading user profile in sidebar:", err);
      }
    }
    fetchUser();
  }, []);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (isProfileMenuOpen && !e.target.closest(".dashboard-sidebar-bottom")) {
        setIsProfileMenuOpen(false);
      }
      if (isDropdownOpen && !e.target.closest(".memspace-pill-card") && !e.target.closest(".memspace-dropdown-menu")) {
        setIsDropdownOpen(false);
      }
    };
    window.addEventListener("click", handleOutsideClick);
    return () => window.removeEventListener("click", handleOutsideClick);
  }, [isProfileMenuOpen, isDropdownOpen]);

  const userName = user?.name || "Guest User";
  const userEmail = user?.email || "guest@memoryweaver.com";
  const userInitials = user?.name
    ? user.name.split(" ").map(n => n[0]).join("").toUpperCase().substring(0, 2)
    : "G";

  const navigation = [
    { name: "Home", path: "/app", icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block" }}>
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
        <polyline points="9 22 9 12 15 12 15 22"></polyline>
      </svg>
    )},
    { name: "Memories", path: "/memories", icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block" }}>
        <rect x="3" y="3" width="7" height="9"></rect>
        <rect x="14" y="3" width="7" height="5"></rect>
        <rect x="14" y="12" width="7" height="9"></rect>
        <rect x="3" y="16" width="7" height="5"></rect>
      </svg>
    )},
    { name: "Timeline", path: "/timeline", icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block" }}>
        <circle cx="12" cy="12" r="10"></circle>
        <polyline points="12 6 12 12 16 14"></polyline>
      </svg>
    )},
    { name: "People", path: "/people", icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block" }}>
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
        <circle cx="9" cy="7" r="4"></circle>
        <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
        <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
      </svg>
    )},
    { name: "Places", path: "/places", icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block" }}>
        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
        <circle cx="12" cy="10" r="3"></circle>
      </svg>
    )},
    { name: "Sources", path: "/sources", icon: (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block" }}>
        <ellipse cx="12" cy="5" rx="9" ry="3"></ellipse>
        <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path>
        <path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3"></path>
      </svg>
    )}
  ];

  const isActive = (path) => {
    if (path === "/app" && (location.pathname === "/app" || location.pathname === "/dashboard")) return true;
    if (path !== "/app" && location.pathname.startsWith(path)) return true;
    return false;
  };

  const handleCreateSpaceSubmit = (e) => {
    e.preventDefault();
    if (!newSpaceName.trim()) return;
    createSpace(newSpaceName);
    setNewSpaceName("");
    setIsCreatingSpace(false);
  };

  const isDefaultSpace = (id) => {
    return ["personal", "family", "friends", "work"].includes(id);
  };

  return (
    <aside className="dashboard-sidebar" style={{ display: "flex", flexDirection: "column", height: "100vh", position: "relative", overflow: "hidden", padding: "30px 0 0 0" }}>
      <div style={{ padding: "0 18px", flexShrink: 0 }}>
        <Link to="/dashboard" className="dashboard-logo" style={{ marginBottom: "1.5rem", padding: "0 12px" }}>
          <span className="dashboard-logo-icon" style={{ display: "flex", alignItems: "center" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2L2 12l10 10 10-10z"></path>
              <path d="M12 6l-6 6 6 6 6-6z" opacity="0.5"></path>
            </svg>
          </span>
          MemoryWeaver
        </Link>
      </div>

      {/* 1. FIXED NAVIGATION AT THE TOP */}
      <div className="dashboard-nav-container" style={{ flexShrink: 0, padding: "0 18px" }}>
        <nav className="dashboard-nav" style={{ marginTop: "0", marginBottom: "1.5rem" }}>
          <p className="dashboard-nav-label" style={{ margin: "0 12px 8px" }}>NAVIGATION</p>

          {navigation.map((item) => (
            <button
              key={item.name}
              className={`dashboard-nav-item ${isActive(item.path) ? "active" : ""}`}
              onClick={() => navigate(item.path)}
            >
              <span className="dashboard-nav-icon">{item.icon}</span>
              <span className="nav-item-text">{item.name}</span>
            </button>
          ))}
        </nav>
      </div>

      {/* 2. FIXED MEMSPACES TITLE LABEL */}
      <div className="memspace-header-container" style={{ flexShrink: 0, marginBottom: "0.5rem", padding: "0 18px" }}>
        <p className="dashboard-nav-label" style={{ margin: "0 12px 8px" }}>MEMSPACE</p>
      </div>

      {/* 3. SCROLLABLE MEMSPACES CONTENT AREA */}
      <div className="memspace-section" style={{ marginBottom: "1.5rem", flexGrow: 1, position: "relative", overflow: "visible" }}>
        {/* Active MemSpace Pill Card */}
        <div 
          className="memspace-pill-card"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "10px 14px",
            background: "var(--bg-card)",
            border: "1px solid var(--border-color)",
            borderRadius: "14px",
            cursor: "pointer",
            margin: "0 18px 0 30px",
            transition: "all 0.2s"
          }}
          onClick={() => setIsDropdownOpen(prev => !prev)}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "1.1rem" }}>{activeMemSpace?.icon || "📁"}</span>
            <span style={{ fontSize: "0.85rem", fontWeight: "600", textTransform: "capitalize", color: "var(--text-primary)" }}>{activeMemSpace?.name}</span>
          </div>
          <span style={{ display: "flex", alignItems: "center", color: "var(--text-muted)", transition: "transform 0.2s", transform: isDropdownOpen ? "rotate(180deg)" : "rotate(0deg)" }}>
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          </span>
        </div>

        {/* Dropdown Menu */}
        {isDropdownOpen && (
          <div 
            className="memspace-dropdown-menu"
            style={{
              position: "absolute",
              bottom: "48px",
              left: "30px",
              right: "18px",
              background: "var(--bg-tertiary)",
              border: "1px solid var(--border-color)",
              borderRadius: "12px",
              boxShadow: "0 10px 25px rgba(0, 0, 0, 0.2)",
              padding: "6px",
              zIndex: 150,
              display: "flex",
              flexDirection: "column",
              gap: "2px"
            }}
          >
            <div style={{ fontSize: "0.68rem", fontWeight: "600", color: "var(--text-muted)", padding: "4px 8px", letterSpacing: "0.5px" }}>SWITCH SPACE</div>
            
            {memSpaces.map((space) => {
              if (space.id === activeMemSpaceId) return null;
              return (
                <button
                  key={space.id}
                  onClick={() => {
                    setActiveMemSpaceId(space.id);
                    setIsDropdownOpen(false);
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "6px 8px",
                    background: "transparent",
                    border: "none",
                    borderRadius: "6px",
                    color: "var(--text-secondary)",
                    fontSize: "0.8rem",
                    cursor: "pointer",
                    textAlign: "left",
                    textTransform: "capitalize",
                    width: "100%"
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = "var(--bg-card)"}
                  onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                >
                  <span>{space.icon}</span>
                  <span>{space.name}</span>
                </button>
              );
            })}

            <div style={{ height: "1px", background: "var(--border-color-subtle)", margin: "4px 0" }} />

            <button
              onClick={() => {
                setIsDropdownOpen(false);
                showDialog({
                  type: "prompt",
                  title: "Rename Memory Space",
                  message: `Enter new name for "${activeMemSpace.name}":`,
                  defaultValue: activeMemSpace.name,
                  confirmText: "Rename",
                  onConfirm: (newName) => {
                    if (newName && newName.trim()) {
                      renameSpace(activeMemSpaceId, newName.trim());
                    }
                  }
                });
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "6px 8px",
                background: "transparent",
                border: "none",
                borderRadius: "6px",
                color: "var(--text-secondary)",
                fontSize: "0.8rem",
                cursor: "pointer",
                textAlign: "left",
                width: "100%"
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = "var(--bg-card)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
            >
              <span style={{ display: "flex", alignItems: "center" }}>
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                </svg>
              </span>
              Rename Space
            </button>

            <button
              onClick={() => {
                setIsDropdownOpen(false);
                const targetSpaces = memSpaces.filter(s => s.id !== activeMemSpaceId);
                if (targetSpaces.length === 0) {
                  showDialog({
                    type: "alert",
                    title: "Combine Space",
                    message: "No other spaces available to combine with.",
                    confirmText: "OK"
                  });
                  return;
                }
                showDialog({
                  type: "select",
                  title: "Combine Memory Spaces",
                  message: `Select a space to combine "${activeMemSpace.name}" into. All memories will be transferred, and the current space will be deleted if it is custom:`,
                  options: targetSpaces.map(s => ({ id: s.id, name: s.name })),
                  confirmText: "Next",
                  onConfirm: (targetSpaceId) => {
                    const targetSpace = targetSpaces.find(s => s.id === targetSpaceId);
                    if (targetSpace) {
                      showDialog({
                        type: "confirm",
                        title: "Confirm Combine",
                        message: `Are you sure you want to combine all memories from "${activeMemSpace.name}" into "${targetSpace.name}"? This operation cannot be undone.`,
                        confirmText: "Combine Spaces",
                        onConfirm: () => {
                          const count = mergeSpaces(activeMemSpaceId, targetSpace.id);
                          showDialog({
                            type: "alert",
                            title: "Success",
                            message: `Successfully combined spaces. ${count} memories transferred to "${targetSpace.name}".`,
                            confirmText: "OK"
                          });
                        }
                      });
                    }
                  }
                });
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "6px 8px",
                background: "transparent",
                border: "none",
                borderRadius: "6px",
                color: "var(--text-secondary)",
                fontSize: "0.8rem",
                cursor: "pointer",
                textAlign: "left",
                width: "100%"
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = "var(--bg-card)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
            >
              <span style={{ display: "flex", alignItems: "center" }}>
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
                </svg>
              </span>
              Combine Space
            </button>

            <button
              onClick={() => {
                setIsDropdownOpen(false);
                showDialog({
                  type: "prompt",
                  title: "Create Memory Space",
                  message: "Enter name for the new Memory Space:",
                  placeholder: "e.g. Family Trip 2026",
                  confirmText: "Create",
                  onConfirm: (name) => {
                    if (name && name.trim()) {
                      createSpace(name.trim());
                    }
                  }
                });
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "6px 8px",
                background: "transparent",
                border: "none",
                borderRadius: "6px",
                color: "var(--accent-primary)",
                fontSize: "0.8rem",
                cursor: "pointer",
                textAlign: "left",
                width: "100%"
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = "var(--bg-card)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
            >
              <span style={{ display: "flex", alignItems: "center" }}>
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19"></line>
                  <line x1="5" y1="12" x2="19" y2="12"></line>
                </svg>
              </span>
              Create Space
            </button>

            {!isDefaultSpace(activeMemSpaceId) && (
              <button
                onClick={() => {
                  setIsDropdownOpen(false);
                  showDialog({
                    type: "confirm",
                    title: "Delete Memory Space",
                    message: `Are you sure you want to delete the space "${activeMemSpace.name}"? This cannot be undone and will delete all custom settings for this space.`,
                    confirmText: "Delete Space",
                    cancelText: "Cancel",
                    onConfirm: () => {
                      deleteSpace(activeMemSpaceId);
                    }
                  });
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "6px 8px",
                  background: "transparent",
                  border: "none",
                  borderRadius: "6px",
                  color: "var(--emotion-color)",
                  fontSize: "0.8rem",
                  cursor: "pointer",
                  textAlign: "left",
                  width: "100%"
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = "var(--bg-card)"}
                onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
              >
                <span style={{ display: "flex", alignItems: "center" }}>
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    <line x1="10" y1="11" x2="10" y2="17"></line>
                    <line x1="14" y1="11" x2="14" y2="17"></line>
                  </svg>
                </span>
                Delete Space
              </button>
            )}
          </div>
        )}
      </div>

      {/* 4. PROFILE MENU POPUP AND FLAT TRIGGER STUCK TO THE BOTTOM */}
      <div className="dashboard-sidebar-bottom" style={{ borderTop: "1px solid var(--border-color-subtle)", padding: "0", display: "flex", flexDirection: "column", gap: "0", marginTop: "auto", position: "relative", flexShrink: 0 }}>
        
        {/* Profile Popover Menu like ChatGPT */}
        {isProfileMenuOpen && (
          <div 
            style={{
              position: "absolute",
              bottom: "65px",
              left: "12px",
              right: "12px",
              background: "var(--bg-tertiary)",
              border: "1px solid var(--border-color)",
              borderRadius: "16px",
              boxShadow: "0 10px 30px rgba(0, 0, 0, 0.25)",
              padding: "8px",
              zIndex: 200,
              display: "flex",
              flexDirection: "column",
              gap: "4px"
            }}
          >
            {/* User details header */}
            <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 12px" }}>
              <div style={{
                width: "28px",
                height: "28px",
                borderRadius: "50%",
                background: "var(--accent-gradient)",
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: "700",
                fontSize: "12px",
                flexShrink: 0
              }}>
                {userInitials}
              </div>
              <div style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
                <span style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-primary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {userName}
                </span>
                <span style={{ fontSize: "10px", color: "var(--text-secondary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {userEmail}
                </span>
              </div>
            </div>

            <div style={{ height: "1px", background: "var(--border-color-subtle)", margin: "4px 0" }} />

            {/* Profile option */}
            <button
              onClick={() => {
                setIsProfileMenuOpen(false);
                navigate("/profile");
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "8px 12px",
                background: "transparent",
                border: "none",
                borderRadius: "8px",
                color: "var(--text-primary)",
                fontSize: "12px",
                cursor: "pointer",
                textAlign: "left",
                transition: "background 0.15s ease"
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = "var(--bg-card)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
            >
              <span style={{ display: "flex", alignItems: "center" }}>
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                  <circle cx="12" cy="7" r="4"></circle>
                </svg>
              </span>
              Profile
            </button>

            {/* Settings option */}
            <button
              onClick={() => {
                setIsProfileMenuOpen(false);
                navigate("/settings");
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "8px 12px",
                background: "transparent",
                border: "none",
                borderRadius: "8px",
                color: "var(--text-primary)",
                fontSize: "12px",
                cursor: "pointer",
                textAlign: "left",
                transition: "background 0.15s ease"
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = "var(--bg-card)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
            >
              <span style={{ display: "flex", alignItems: "center" }}>
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3"></circle>
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
                </svg>
              </span>
              Settings
            </button>

            <div style={{ height: "1px", background: "var(--border-color-subtle)", margin: "4px 0" }} />

            {/* Log out option */}
            <button
              onClick={() => {
                setIsProfileMenuOpen(false);
                authAPI.logout();
                navigate("/login");
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "8px 12px",
                background: "transparent",
                border: "none",
                borderRadius: "8px",
                color: "var(--emotion-color)",
                fontSize: "12px",
                cursor: "pointer",
                textAlign: "left",
                transition: "background 0.15s ease"
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = "var(--bg-card)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
            >
              <span style={{ display: "flex", alignItems: "center" }}>
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                  <polyline points="16 17 21 12 16 7"></polyline>
                  <line x1="21" y1="12" x2="9" y2="12"></line>
                </svg>
              </span>
              Log out
            </button>
          </div>
        )}

        {/* Profile Pill Trigger Button stuck to the bottom */}
        <div 
          onClick={() => setIsProfileMenuOpen(prev => !prev)}
          className={`dashboard-nav-item ${isProfileMenuOpen || location.pathname === "/profile" ? "active" : ""}`}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            padding: "14px 18px",
            borderRadius: "0",
            cursor: "pointer",
            width: "100%",
            height: "auto",
            border: "none",
            borderTop: "1px solid var(--border-color-subtle)",
            background: isProfileMenuOpen || location.pathname === "/profile" ? "var(--accent-transparent)" : "transparent"
          }}
        >
          <div style={{
            width: "32px",
            height: "32px",
            borderRadius: "50%",
            background: "var(--accent-gradient)",
            color: "#ffffff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: "700",
            fontSize: "13px",
            flexShrink: 0
          }}>
            {userInitials}
          </div>
          <div style={{ display: "flex", flexDirection: "column", overflow: "hidden", flexGrow: 1, textAlign: "left" }}>
            <span style={{ fontSize: "13px", fontWeight: "600", color: "var(--text-primary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", lineHeight: "1.2" }}>
              {userName}
            </span>
            <span style={{ fontSize: "11px", color: "var(--text-secondary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", lineHeight: "1.2" }}>
              {userEmail}
            </span>
          </div>
        </div>
      </div>
      <CustomDialog
        isOpen={dialogConfig.isOpen}
        type={dialogConfig.type}
        title={dialogConfig.title}
        message={dialogConfig.message}
        placeholder={dialogConfig.placeholder}
        defaultValue={dialogConfig.defaultValue}
        options={dialogConfig.options}
        confirmText={dialogConfig.confirmText}
        cancelText={dialogConfig.cancelText}
        onConfirm={(val) => {
          dialogConfig.onConfirm(val);
          closeDialog();
        }}
        onClose={closeDialog}
      />
    </aside>
  );
}

export default Sidebar;
