import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Home, Clock3, UsersRound, MapPin, ChevronDown, Pencil, Shuffle, Plus, Trash2, User, Settings, LogOut, UserRound, Briefcase, Image, Sparkles, Film } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useMemSpace } from "../../context/MemSpaceContext";
import { useToast } from "../../context/ToastContext";
import CustomDialog from "../common/CustomDialog";
import BrandLogo from "../BrandLogo";
import { preloadRoute } from "../../utils/routePreload";

function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { success } = useToast();
  const {
    memSpaces,
    activeMemSpace,
    resolvedActiveMemSpaceId,
    setActiveMemSpaceId,
    createSpace,
    deleteSpace,
    renameSpace,
    mergeSpaces,
    isLoading
  } = useMemSpace();

  const { isInitializing, userName: authUserName, userEmail: authUserEmail, userInitials: authUserInitials, logout } = useAuth();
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
    onConfirm: () => { },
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
      onConfirm: () => { },
      ...config
    });
  };

  const closeDialog = () => {
    setDialogConfig((prev) => ({ ...prev, isOpen: false }));
  };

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

  const userName = authUserName || (isInitializing ? "" : "Guest User");
  const userEmail = authUserEmail || (isInitializing ? "" : "guest@memoryweaver.com");
  const userInitials = authUserInitials || "G";

  const navigation = [
    { name: "Home", path: "/app", icon: <Home size={20} strokeWidth={2} /> },
    { name: "Memories", path: "/memories", icon: <Image size={20} strokeWidth={2} /> },
    { name: "Ask MemoryWeaver", path: "/ask-memoryweaver", icon: <Sparkles size={20} strokeWidth={2} /> },
    { name: "Journals", path: "/journals", icon: <Film size={20} strokeWidth={2} /> },
    { name: "Timeline", path: "/timeline", icon: <Clock3 size={20} strokeWidth={2} /> },
    { name: "People", path: "/people", icon: <UsersRound size={20} strokeWidth={2} /> },
    { name: "Places", path: "/places", icon: <MapPin size={20} strokeWidth={2} /> }
  ];

  const isActive = (path) => {
    if (path === "/app" && (location.pathname === "/app" || location.pathname === "/dashboard")) return true;
    if (path !== "/app" && location.pathname.startsWith(path)) return true;
    return false;
  };

  const isDefaultSpace = (id) => {
    return ["personal", "family", "friends", "work"].includes(id);
  };

  // Icon mapping for default memory spaces
  const iconMap = {
    personal: UserRound,
    family: Home,
    friends: UsersRound,
    work: Briefcase
  };

  const renderIcon = (icon) => {
    // Lucide React component - safely render it
    if (typeof icon === "function") {
      const IconComponent = icon;
      return <IconComponent size={20} strokeWidth={2} />;
    }

    // Handle React component objects (like Lucide components)
    if (icon && typeof icon === "object" && icon.$$typeof) {
      try {
        const IconComponent = icon;
        return <IconComponent size={20} strokeWidth={2} />;
      } catch (e) {
        console.warn("Failed to render icon component:", e);
      }
    }

    // Use the known icon for default MemSpaces
    if (resolvedActiveMemSpaceId && iconMap[resolvedActiveMemSpaceId]) {
      const IconComponent = iconMap[resolvedActiveMemSpaceId];
      return <IconComponent size={20} strokeWidth={2} />;
    }

    // Custom MemSpaces normally store an emoji/string icon
    if (typeof icon === "string") {
      return icon;
    }

    // Safe fallback
    return <Home size={20} strokeWidth={2} />;
  };



  return (
    <aside className="dashboard-sidebar">
      <div className="dashboard-logo-container" style={{ padding: "0 20px", flexShrink: 0, marginBottom: "8px" }}>
        <Link to="/dashboard" className="dashboard-logo dashboard-brand-logo" style={{ padding: "0" }}><BrandLogo compact /></Link>
      </div>

      {/* 1. FIXED NAVIGATION AT THE TOP */}
      <div className="dashboard-nav-container" style={{ flexShrink: 0, padding: "0 12px" }}>
        <nav className="dashboard-nav" style={{ marginTop: "0", marginBottom: "1.5rem" }}>
          <p className="dashboard-nav-label" style={{ margin: "0 12px 8px" }}>NAVIGATION</p>

          {navigation.map((item) => {
            const isAskMemoryWeaver = item.name === "Ask MemoryWeaver";
            return (
              <button
                key={item.name}
                className={`dashboard-nav-item ${isActive(item.path) ? "active" : ""} ${isAskMemoryWeaver ? "ask-memoryweaver-item" : ""}`}
                onClick={() => navigate(item.path)}
                aria-label={item.name}
                aria-current={isActive(item.path) ? "page" : undefined}
                style={isAskMemoryWeaver ? {
                  background: "linear-gradient(135deg, rgba(124, 58, 237, 0.12), rgba(139, 92, 246, 0.08))",
                  border: "1px solid rgba(124, 58, 237, 0.2)",
                  boxShadow: "0 2px 8px rgba(124, 58, 237, 0.1)",
                  position: "relative",
                  overflow: "hidden"
                } : undefined}
                onMouseEnter={(e) => {
                  preloadRoute(item.path);
                  if (isAskMemoryWeaver) {
                    e.currentTarget.style.background = "linear-gradient(135deg, rgba(124, 58, 237, 0.18), rgba(139, 92, 246, 0.12))";
                    e.currentTarget.style.borderColor = "rgba(124, 58, 237, 0.35)";
                    e.currentTarget.style.boxShadow = "0 4px 16px rgba(124, 58, 237, 0.2)";
                    e.currentTarget.style.transform = "translateX(3px)";
                  }
                }}
                onFocus={() => preloadRoute(item.path)}
                onMouseLeave={(e) => {
                  if (isAskMemoryWeaver && !isActive(item.path)) {
                    e.currentTarget.style.background = "linear-gradient(135deg, rgba(124, 58, 237, 0.12), rgba(139, 92, 246, 0.08))";
                    e.currentTarget.style.borderColor = "rgba(124, 58, 237, 0.2)";
                    e.currentTarget.style.boxShadow = "0 2px 8px rgba(124, 58, 237, 0.1)";
                    e.currentTarget.style.transform = "translateX(0)";
                  }
                }}
              >
                {isAskMemoryWeaver ? (
                  <span style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.03), transparent)",
                    transform: "translateX(-100%)",
                    transition: "transform 0.6s ease"
                  }} className="ask-shimmer-effect" />
                ) : null}
                <span className="dashboard-nav-icon" style={isAskMemoryWeaver ? {
                  color: "var(--accent-primary)",
                  position: "relative",
                  zIndex: 1
                } : undefined}>
                  {isAskMemoryWeaver ? (
                    <span style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: "28px",
                      height: "28px",
                      borderRadius: "8px",
                      background: "linear-gradient(135deg, rgba(124, 58, 237, 0.2), rgba(139, 92, 246, 0.15))",
                      border: "1px solid rgba(124, 58, 237, 0.3)"
                    }}>
                      {item.icon}
                    </span>
                  ) : item.icon}
                </span>
                <span className="nav-item-text" style={isAskMemoryWeaver ? {
                  fontWeight: "700",
                  color: "var(--accent-primary)",
                  position: "relative",
                  zIndex: 1
                } : undefined}>{item.name}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* 2. MEMSPACES TITLE LABEL */}
      <div className="memspace-header-container" style={{ flexShrink: 0, marginBottom: "0.5rem", padding: "0 12px" }}>
        <p className="dashboard-nav-label" style={{ margin: "0 12px 8px" }}>MEMSPACE</p>
      </div>

      {/* 4. MEMSPACES CONTENT AREA */}
      <div className="memspace-section" style={{ marginBottom: "1rem", flexShrink: 0, overflow: "visible" }}>

        <div style={{ position: "relative" }}>
          {/* Active MemSpace Pill Card */}
          <div
            className="memspace-pill-card"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "12px 16px",
              background: "var(--bg-card)",
              border: "1px solid var(--border-color)",
              borderRadius: "14px",
              cursor: isLoading ? "default" : "pointer",
              margin: "0 18px 0 30px",
              transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
              boxShadow: isDropdownOpen ? "0 4px 12px rgba(124, 58, 237, 0.15)" : "none",
              opacity: isLoading ? 0.7 : 1
            }}
            onClick={() => {
              if (!isLoading) setIsDropdownOpen(prev => !prev);
            }}
            aria-expanded={isDropdownOpen}
            aria-haspopup="true"
            aria-label={`Current MemSpace: ${isLoading ? "Loading..." : (activeMemSpace?.name || "Select Space")}`}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <div style={{
                width: "32px",
                height: "32px",
                borderRadius: "8px",
                background: "var(--accent-transparent)",
                border: "1px solid var(--accent-border)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1rem"
              }}>
                {renderIcon(activeMemSpace?.icon)}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <span style={{ fontSize: "0.9rem", fontWeight: "700", textTransform: "capitalize", color: "var(--text-primary)", lineHeight: "1.2" }}>
                  {isLoading ? "Loading..." : (activeMemSpace?.name || "Select Space")}
                </span>
                <span style={{ fontSize: "0.7rem", fontWeight: "500", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  {isLoading ? "Loading" : "Active Space"}
                </span>
              </div>
            </div>
            <span style={{ display: "flex", alignItems: "center", color: "var(--text-secondary)", transition: "transform 0.2s cubic-bezier(0.4, 0, 0.2, 1)", transform: isDropdownOpen ? "rotate(180deg)" : "rotate(0deg)" }}>
              <ChevronDown size={18} strokeWidth={2} />
            </span>
          </div>

          {/* Dropdown Menu */}
          {isDropdownOpen && !isLoading && (
            <div
              className="memspace-dropdown-menu"
              style={{
                position: "absolute",
                top: "calc(100% + 8px)",
                left: "30px",
                right: "18px",
                background: "var(--bg-card)",
                border: "1px solid var(--border-color)",
                borderRadius: "16px",
                boxShadow: "0 12px 35px rgba(0, 0, 0, 0.15), 0 4px 12px rgba(0,0,0,0.1)",
                padding: "8px",
                zIndex: 150,
                display: "flex",
                flexDirection: "column",
                gap: "4px"
              }}
            >
              <div style={{ fontSize: "0.7rem", fontWeight: "700", color: "var(--text-muted)", padding: "8px 10px 4px", letterSpacing: "0.5px" }}>SWITCH SPACE</div>

              {memSpaces.map((space) => {
                const spaceId = space.id || space._id;
                if (spaceId === resolvedActiveMemSpaceId) return null;
                return (
                  <button
                    key={space.id || space._id}
                    onClick={() => {
                      setActiveMemSpaceId(space.id || space._id);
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
                    aria-label={`Switch to ${space.name} MemSpace`}
                  >
                    <span>
                      {typeof space.icon === "function" ? (
                        (() => {
                          const IconComponent = space.icon;
                          return <IconComponent size={18} strokeWidth={2} />;
                        })()
                      ) : typeof space.icon === "string" ? (
                        space.icon
                      ) : space.icon && typeof space.icon === "object" && space.icon.$$typeof ? (
                        (() => {
                          try {
                            const IconComponent = space.icon;
                            return <IconComponent size={18} strokeWidth={2} />;
                          } catch {
                            return "📁";
                          }
                        })()
                      ) : (
                        "📁"
                      )}
                    </span>
                    <span>{space.name}</span>
                  </button>
                );
              })}

              <div style={{ height: "1px", background: "var(--border-color-subtle)", margin: "4px 0" }} />

              <button
                onClick={() => {
                  setIsDropdownOpen(false);
                  if (!activeMemSpace) return;
                  showDialog({
                    type: "prompt",
                    title: "Rename Memory Space",
                    message: `Enter new name for "${activeMemSpace.name}":`,
                    defaultValue: activeMemSpace.name,
                    confirmText: "Rename",
                    onConfirm: (newName) => {
                      if (newName && newName.trim()) {
                        renameSpace(resolvedActiveMemSpaceId, newName.trim());
                        success("Memory Space renamed successfully");
                      }
                    }
                  });
                }}
                disabled={!activeMemSpace}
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
                  cursor: activeMemSpace ? "pointer" : "not-allowed",
                  textAlign: "left",
                  width: "100%",
                  opacity: activeMemSpace ? 1 : 0.5
                }}
                onMouseEnter={(e) => {
                  if (activeMemSpace) e.currentTarget.style.background = "var(--bg-card)";
                }}
                onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                aria-label="Rename current MemSpace"
              >
                <span style={{ display: "flex", alignItems: "center" }}>
                  <Pencil size={13} strokeWidth={2.5} />
                </span>
                Rename Space
              </button>

              <button
                onClick={() => {
                  setIsDropdownOpen(false);
                  if (!activeMemSpace) return;
                  const targetSpaces = memSpaces.filter(s => s.id !== resolvedActiveMemSpaceId && s._id !== resolvedActiveMemSpaceId);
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
                            const count = mergeSpaces(resolvedActiveMemSpaceId, targetSpace.id);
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
                disabled={!activeMemSpace}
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
                  cursor: activeMemSpace ? "pointer" : "not-allowed",
                  textAlign: "left",
                  width: "100%",
                  opacity: activeMemSpace ? 1 : 0.5
                }}
                onMouseEnter={(e) => {
                  if (activeMemSpace) e.currentTarget.style.background = "var(--bg-card)";
                }}
                onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                aria-label="Combine current MemSpace with another"
              >
                <span style={{ display: "flex", alignItems: "center" }}>
                  <Shuffle size={13} strokeWidth={2.5} />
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
                        success("Memory Space created successfully");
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
                aria-label="Create new MemSpace"
              >
                <span style={{ display: "flex", alignItems: "center" }}>
                  <Plus size={13} strokeWidth={2.5} />
                </span>
                Create Space
              </button>

              {!isDefaultSpace(resolvedActiveMemSpaceId) && (
                <button
                  onClick={() => {
                    setIsDropdownOpen(false);
                    showDialog({
                      type: "confirm",
                      title: "Delete Memory Space",
                      message: `Are you sure you want to delete "${activeMemSpace.name}"? This action is destructive and cannot be undone. All memories in this space will be permanently deleted.`,
                      confirmText: "Delete Space",
                      cancelText: "Cancel",
                      onConfirm: () => {
                        deleteSpace(resolvedActiveMemSpaceId);
                        success("Memory Space deleted successfully");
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
                    color: "#ef4444",
                    fontSize: "0.8rem",
                    cursor: "pointer",
                    textAlign: "left",
                    width: "100%"
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "rgba(239, 68, 68, 0.1)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "transparent";
                  }}
                  aria-label={`Delete ${activeMemSpace.name} MemSpace`}
                >
                  <span style={{ display: "flex", alignItems: "center" }}>
                    <Trash2 size={13} strokeWidth={2.5} />
                  </span>
                  Delete Space
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 4. PROFILE MENU POPUP AND FLAT TRIGGER STUCK TO THE BOTTOM */}
      <div className="dashboard-sidebar-bottom" style={{ position: "relative" }}>

        {/* Profile Popover Menu */}
        {isProfileMenuOpen && (
          <div
            style={{
              position: "absolute",
              bottom: "100%",
              left: "12px",
              right: "12px",
              background: "var(--bg-tertiary)",
              border: "1px solid var(--border-color)",
              borderRadius: "16px",
              boxShadow: "0 -4px 24px rgba(0, 0, 0, 0.10), 0 8px 24px rgba(0,0,0,0.08)",
              padding: "8px",
              zIndex: 200,
              display: "flex",
              flexDirection: "column",
              gap: "2px",
              marginBottom: "4px"
            }}
          >
            {/* User details header */}
            <div style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 12px 10px" }}>
              <div className="sidebar-profile-avatar" style={{ width: "32px", height: "32px", fontSize: "12px", borderRadius: "8px" }}>
                {userInitials}
              </div>
              <div style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
                <span style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-primary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {userName}
                </span>
                <span style={{ fontSize: "10px", color: "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {userEmail}
                </span>
              </div>
            </div>

            <div style={{ height: "1px", background: "var(--border-color-subtle)", margin: "2px 0" }} />

            <button
              onClick={() => { setIsProfileMenuOpen(false); navigate("/profile"); }}
              style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 12px", background: "transparent", border: "none", borderRadius: "8px", color: "var(--text-primary)", fontSize: "12px", cursor: "pointer", textAlign: "left", transition: "background 0.15s ease", width: "100%" }}
              onMouseEnter={(e) => e.currentTarget.style.background = "var(--bg-card)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
              aria-label="Go to Profile"
            >
              <User size={14} strokeWidth={2.5} />
              Profile
            </button>

            <button
              onClick={() => { setIsProfileMenuOpen(false); navigate("/settings"); }}
              style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 12px", background: "transparent", border: "none", borderRadius: "8px", color: "var(--text-primary)", fontSize: "12px", cursor: "pointer", textAlign: "left", transition: "background 0.15s ease", width: "100%" }}
              onMouseEnter={(e) => e.currentTarget.style.background = "var(--bg-card)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
              aria-label="Go to Settings"
            >
              <Settings size={14} strokeWidth={2.5} />
              Settings
            </button>

            <div style={{ height: "1px", background: "var(--border-color-subtle)", margin: "2px 0" }} />

            <button
              onClick={() => { setIsProfileMenuOpen(false); logout(); navigate("/login"); }}
              style={{ display: "flex", alignItems: "center", gap: "10px", padding: "8px 12px", background: "transparent", border: "none", borderRadius: "8px", color: "#ef4444", fontSize: "12px", cursor: "pointer", textAlign: "left", transition: "background 0.15s ease", width: "100%" }}
              onMouseEnter={(e) => e.currentTarget.style.background = "var(--bg-card)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
              aria-label="Log out"
            >
              <LogOut size={14} strokeWidth={2.5} />
              Log out
            </button>
          </div>
        )}

        {/* Profile Trigger Row */}
        <div
          onClick={() => setIsProfileMenuOpen(prev => !prev)}
          className={`sidebar-profile-trigger ${isProfileMenuOpen ? "is-open" : ""}`}
          role="button"
          tabIndex={0}
          aria-expanded={isProfileMenuOpen}
          aria-label="User menu"
          aria-haspopup="true"
          onKeyDown={(e) => e.key === "Enter" && setIsProfileMenuOpen(prev => !prev)}
        >
          <div className="sidebar-profile-avatar">{userInitials}</div>
          <div className="sidebar-profile-info">
            <span className="sidebar-profile-name">{userName}</span>
            <span className="sidebar-profile-email">{userEmail}</span>
          </div>
          <span className={`sidebar-profile-chevron ${isProfileMenuOpen ? "open" : ""}`}>
            <ChevronDown size={15} strokeWidth={2.5} />
          </span>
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
