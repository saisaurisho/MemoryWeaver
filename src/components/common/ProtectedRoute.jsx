import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { getToken } from "../../services/api";

function ProtectedRoute({ children }) {
  const location = useLocation();
  const token = getToken();
  const { user, isInitializing } = useAuth();

  // If no token exists, immediately redirect to login
  if (!token) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  // Only show checking when token exists but we haven't loaded user info yet
  if (isInitializing && !user) {
    return <div className="session-check" role="status" aria-live="polite">Checking your session…</div>;
  }

  const onboardingPending = user && user.onboardingComplete === false;

  if (onboardingPending && location.pathname !== "/onboarding") {
    return <Navigate to="/onboarding" replace />;
  }

  if (user && user.onboardingComplete && location.pathname === "/onboarding") {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

export default ProtectedRoute;
