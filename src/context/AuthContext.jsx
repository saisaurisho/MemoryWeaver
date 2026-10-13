import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from "react";
import { authAPI, getToken } from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // Synchronously initialize user from localStorage so it never starts null for authenticated users
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("mw-user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [token, setTokenState] = useState(() => getToken());
  const profileRequestRef = useRef(null);
  
  // Only initializing if token exists but no user is cached yet
  const [isInitializing, setIsInitializing] = useState(() => {
    const currentToken = getToken();
    const savedUser = localStorage.getItem("mw-user");
    return !!currentToken && !savedUser;
  });

  // Verify and refresh profile from server
  const refreshUser = useCallback(() => {
    const currentToken = getToken();
    if (!currentToken) {
      setUser(null);
      setIsInitializing(false);
      return Promise.resolve(null);
    }

    if (profileRequestRef.current?.token === currentToken) {
      return profileRequestRef.current.promise;
    }

    const request = (async () => {
      try {
        const data = await authAPI.getProfile();
        if (data && data.user) {
          setUser(data.user);
          localStorage.setItem("mw-user", JSON.stringify(data.user));
          return data.user;
        }
      } catch (err) {
        console.error("Failed to verify user profile:", err);
        // If 401 or invalid token, log out cleanly
        if (err.status === 401 || err.message?.includes("token") || err.message?.includes("authorized")) {
          authAPI.logout();
          setUser(null);
          setTokenState(null);
        }
      } finally {
        setIsInitializing(false);
      }

      return null;
    })();

    const trackedRequest = request.finally(() => {
      if (profileRequestRef.current?.promise === trackedRequest) {
        profileRequestRef.current = null;
      }
    });
    profileRequestRef.current = { token: currentToken, promise: trackedRequest };
    return trackedRequest;
  }, []);

  // Initial load verification
  useEffect(() => {
    if (getToken()) {
      refreshUser();
    } else {
      setIsInitializing(false);
    }
  }, [refreshUser]);

  // Same-tab auth changes already persist the server-returned user. Only
  // cross-tab token changes need a profile verification request.
  useEffect(() => {
    const syncAuthState = ({ verifyToken = false } = {}) => {
      const currentToken = getToken();
      setTokenState(currentToken);
      if (currentToken) {
        try {
          const saved = localStorage.getItem("mw-user");
          if (saved) setUser(JSON.parse(saved));
        } catch (err) {
          console.warn("[AuthContext] Failed to parse cached user from localStorage:", err);
        }
        if (verifyToken) {
          setIsInitializing(true);
          refreshUser();
        } else if (profileRequestRef.current?.token !== currentToken) {
          setIsInitializing(false);
        }
      } else {
        setUser(null);
        setIsInitializing(false);
      }
    };

    const handleAuthChange = () => syncAuthState();
    const handleStorageChange = (event) => {
      if (event.key === "token" || event.key === "mw-user") {
        syncAuthState({ verifyToken: event.key === "token" && !!getToken() });
      }
    };

    const handleSessionExpired = () => {
      authAPI.logout();
      setUser(null);
      setTokenState(null);
      setIsInitializing(false);
      window.dispatchEvent(new CustomEvent("mw-toast-alert", {
        detail: { message: "Your session has expired. Please sign in again.", type: "warning" }
      }));
    };

    window.addEventListener("mw-auth-changed", handleAuthChange);
    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("mw-session-expired", handleSessionExpired);

    return () => {
      window.removeEventListener("mw-auth-changed", handleAuthChange);
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("mw-session-expired", handleSessionExpired);
    };
  }, [refreshUser]);

  // Update user state and persist to localStorage
  const updateUser = useCallback((updatedFieldsOrUser) => {
    setUser((prev) => {
      const nextUser = typeof updatedFieldsOrUser === "function" 
        ? updatedFieldsOrUser(prev)
        : { ...(prev || {}), ...updatedFieldsOrUser };
      if (nextUser) {
        localStorage.setItem("mw-user", JSON.stringify(nextUser));
      } else {
        localStorage.removeItem("mw-user");
      }
      return nextUser;
    });
  }, []);

  // Logout handler
  const logout = useCallback(() => {
    authAPI.logout();
    setUser(null);
    setTokenState(null);
    setIsInitializing(false);
  }, []);

  const userName = user?.displayName || user?.name || "";
  const userEmail = user?.email || "";
  const userInitials = useMemo(() => {
    if (!userName) return "U";
    const parts = userName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "U";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }, [userName]);

  const value = useMemo(() => ({
    user,
    isAuthenticated: !!token && !!user,
    isInitializing,
    userName,
    userEmail,
    userInitials,
    updateUser,
    refreshUser,
    logout,
  }), [user, token, isInitializing, userName, userEmail, userInitials, updateUser, refreshUser, logout]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
