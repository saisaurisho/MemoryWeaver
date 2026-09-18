import { Routes, Route } from "react-router-dom";
import { useEffect, lazy, Suspense } from "react";

// Lazy-loaded route components for fast startup & code splitting
const LandingPage = lazy(() => import("./pages/LandingPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const SignupPage = lazy(() => import("./pages/SignupPage"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const MemoriesPage = lazy(() => import("./pages/MemoriesPage"));
const MemoryDetailPage = lazy(() => import("./pages/MemoryDetailPage"));
const TimelinePage = lazy(() => import("./pages/TimelinePage"));
const PeoplePage = lazy(() => import("./pages/PeoplePage"));
const PersonDetailPage = lazy(() => import("./pages/PersonDetailPage"));
const PlacesPage = lazy(() => import("./pages/PlacesPage"));
const PlaceDetailPage = lazy(() => import("./pages/PlaceDetailPage"));
const AskMemoryWeaverPage = lazy(() => import("./pages/AskMemoryWeaverPage"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const NotificationsPage = lazy(() => import("./pages/NotificationsPage"));
const OnboardingPage = lazy(() => import("./pages/OnboardingPage"));

import PublicRoute from "./components/PublicRoute";
import { AuthProvider } from "./context/AuthContext";
import { MemSpaceProvider } from "./context/MemSpaceContext";
import { ToastProvider } from "./context/ToastContext";
import ProtectedRoute from "./components/common/ProtectedRoute";
import { applyTheme } from "./utils/theme";
import ToastContainer from "./components/common/ToastContainer";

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

function App() {
  // Ensure theme is applied on component mount (handles refresh case)
  useEffect(() => {
    const savedTheme = localStorage.getItem("mw-theme") || "memory";
    const savedAccent = localStorage.getItem("mw-accent") || "default";
    applyTheme(savedTheme, savedAccent);
  }, []);

  return (
    <ToastProvider>
      <AuthProvider>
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
  );
}

export default App;
