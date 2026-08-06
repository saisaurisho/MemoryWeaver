import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { authAPI, getToken } from "../../services/api";

function ProtectedRoute({ children }) {
  const location = useLocation();
  const token = getToken();
  const [sessionState, setSessionState] = useState(token ? "checking" : "unauthenticated");
  const [user, setUser] = useState(null);

  useEffect(() => {
    let active = true;

    if (!token) {
      return () => { active = false; };
    }

    authAPI.getProfile()
      .then((data) => {
        if (active) {
          setUser(data?.user || null);
          setSessionState("authenticated");
        }
      })
      .catch(() => {
        authAPI.logout();
        if (active) setSessionState("unauthenticated");
      });

    return () => { active = false; };
  }, [token, location.pathname]);

  if (sessionState === "checking") {
    return <div className="session-check" role="status" aria-live="polite">Checking your session…</div>;
  }

  if (sessionState !== "authenticated") {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  const onboardingPending = user && !user.onboardingComplete;

  if (onboardingPending && location.pathname !== "/onboarding") {
    return <Navigate to="/onboarding" replace />;
  }

  if (user && user.onboardingComplete && location.pathname === "/onboarding") {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

export default ProtectedRoute;
