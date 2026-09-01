import { Routes, Route } from "react-router-dom";
import { useEffect } from "react";

import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import SignupPage from "./pages/SignupPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import DashboardPage from "./pages/DashboardPage";
import MemoriesPage from "./pages/MemoriesPage";
import MemoryDetailPage from "./pages/MemoryDetailPage";
import TimelinePage from "./pages/TimelinePage";
import PeoplePage from "./pages/PeoplePage";
import PersonDetailPage from "./pages/PersonDetailPage";
import PublicRoute from "./components/PublicRoute"
import PlacesPage from "./pages/PlacesPage";
import PlaceDetailPage from "./pages/PlaceDetailPage";
import AskMemoryWeaverPage from "./pages/AskMemoryWeaverPage";
import SettingsPage from "./pages/SettingsPage";
import ProfilePage from "./pages/ProfilePage";
import NotificationsPage from "./pages/NotificationsPage";
import OnboardingPage from "./pages/OnboardingPage";

import { AuthProvider } from "./context/AuthContext";
import { MemSpaceProvider } from "./context/MemSpaceContext";
import { ToastProvider } from "./context/ToastContext";
import ProtectedRoute from "./components/common/ProtectedRoute";
import { applyTheme } from "./utils/theme";
import ToastContainer from "./components/common/ToastContainer";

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
          <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
          <Route path="/signup" element={<PublicRoute> <SignupPage /> </PublicRoute>} />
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
        <ToastContainer />
        </MemSpaceProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
