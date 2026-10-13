import { Routes, Route } from "react-router-dom";
import { useEffect, lazy, Suspense } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { loadPrimaryRoute, preloadLikelyAuthenticatedRoutes, preloadRoute } from "./utils/routePreload";

// Keep the unauthenticated entry points and less common pages split out.
const LandingPage = lazy(() => import("./pages/LandingPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const SignupPage = lazy(() => import("./pages/SignupPage"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const DashboardPage = lazy(() => loadPrimaryRoute("dashboard"));
const MemoriesPage = lazy(() => loadPrimaryRoute("memories"));
const MemoryDetailPage = lazy(() => import("./pages/MemoryDetailPage"));
const TimelinePage = lazy(() => import("./pages/TimelinePage"));
const PeoplePage = lazy(() => loadPrimaryRoute("people"));
const PersonDetailPage = lazy(() => import("./pages/PersonDetailPage"));
const PlacesPage = lazy(() => import("./pages/PlacesPage"));
const PlaceDetailPage = lazy(() => import("./pages/PlaceDetailPage"));
const AskMemoryWeaverPage = lazy(() => loadPrimaryRoute("ask"));
const JournalsPage = lazy(() => import("./pages/JournalsPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const NotificationsPage = lazy(() => import("./pages/NotificationsPage"));
const OnboardingPage = lazy(() => import("./pages/OnboardingPage"));

import PublicRoute from "./components/PublicRoute";
import { MemSpaceProvider } from "./context/MemSpaceContext";
import { ToastProvider } from "./context/ToastContext";
import ProtectedRoute from "./components/common/ProtectedRoute";
import { applyTheme } from "./utils/theme";
import ToastContainer from "./components/common/ToastContainer";

import { Component } from "react";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Uncaught UI Error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ display: "flex", height: "100vh", alignItems: "center", justifyContent: "center", background: "#F7F2EA", color: "#27244F", fontFamily: "sans-serif", padding: "24px" }}>
          <div style={{ maxWidth: "480px", textAlign: "center", background: "white", padding: "32px", borderRadius: "16px", boxShadow: "0 10px 30px rgba(0,0,0,0.08)" }}>
            <h2 style={{ fontSize: "22px", marginBottom: "12px", color: "#7C3AED" }}>Something went wrong</h2>
            <p style={{ fontSize: "14px", color: "#626487", marginBottom: "20px" }}>{this.state.error?.message || "An unexpected error occurred."}</p>
            <button
              onClick={() => { window.location.href = "/"; }}
              style={{ background: "#7C3AED", color: "white", border: "none", padding: "10px 20px", borderRadius: "8px", fontWeight: "600", cursor: "pointer" }}
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function PageFallbackLoader() {
  return (
    <div className="session-check" role="status" aria-live="polite">
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "14px" }}>
        <div
          style={{
            width: "32px",
            height: "32px",
            border: "3px solid rgba(83, 96, 136, 0.2)",
            borderTopColor: "var(--accent-purple, #536088)",
            borderRadius: "50%",
            animation: "spin 0.8s linear infinite",
          }}
        />
        <span style={{ fontSize: "14px", opacity: 0.85, fontWeight: 500 }}>Loading…</span>
      </div>
    </div>
  );
}

function AuthenticatedRoutePrefetcher() {
  const { isAuthenticated, isInitializing } = useAuth();

  useEffect(() => {
    if (!isAuthenticated || isInitializing) return undefined;

    // Warm the destination used immediately after sign-in. Defer the three
    // likely next destinations until the browser has spare time.
    preloadRoute("/dashboard");

    let idleHandle;
    let timeoutHandle;
    let cancelled = false;
    const prefetchLikelyRoutes = () => {
      if (!cancelled) preloadLikelyAuthenticatedRoutes();
    };

    if (typeof window.requestIdleCallback === "function") {
      idleHandle = window.requestIdleCallback(prefetchLikelyRoutes, { timeout: 1500 });
    } else {
      timeoutHandle = window.setTimeout(prefetchLikelyRoutes, 300);
    }

    return () => {
      cancelled = true;
      if (idleHandle !== undefined && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleHandle);
      }
      if (timeoutHandle !== undefined) window.clearTimeout(timeoutHandle);
    };
  }, [isAuthenticated, isInitializing]);

  return null;
}

function App() {
  // Ensure theme is applied on component mount (handles refresh case)
  useEffect(() => {
    const savedTheme = localStorage.getItem("mw-theme") || "memory";
    const savedAccent = localStorage.getItem("mw-accent") || "default";
    applyTheme(savedTheme, savedAccent);
  }, []);

  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <AuthenticatedRoutePrefetcher />
          <MemSpaceProvider>
            <Suspense fallback={<PageFallbackLoader />}>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
                <Route path="/signup" element={<PublicRoute><SignupPage /></PublicRoute>} />
                <Route path="/forgot-password" element={<PublicRoute><ForgotPasswordPage /></PublicRoute>} />

                {/* Protected Application Routes */}
                <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
                <Route path="/app" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
                <Route path="/memories" element={<ProtectedRoute><MemoriesPage /></ProtectedRoute>} />
                <Route path="/memories/:id" element={<ProtectedRoute><MemoryDetailPage /></ProtectedRoute>} />
                <Route path="/timeline" element={<ProtectedRoute><TimelinePage /></ProtectedRoute>} />
                <Route path="/people" element={<ProtectedRoute><PeoplePage /></ProtectedRoute>} />
                <Route path="/people/:userId" element={<ProtectedRoute><PersonDetailPage /></ProtectedRoute>} />
                <Route path="/places" element={<ProtectedRoute><PlacesPage /></ProtectedRoute>} />
                <Route path="/places/:id" element={<ProtectedRoute><PlaceDetailPage /></ProtectedRoute>} />
                <Route path="/ask-memoryweaver" element={<ProtectedRoute><AskMemoryWeaverPage /></ProtectedRoute>} />
                <Route path="/journals" element={<ProtectedRoute><JournalsPage /></ProtectedRoute>} />
                <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
                <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
                <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
                <Route path="/onboarding" element={<ProtectedRoute><OnboardingPage /></ProtectedRoute>} />
              </Routes>
            </Suspense>
            <ToastContainer />
          </MemSpaceProvider>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default App;
