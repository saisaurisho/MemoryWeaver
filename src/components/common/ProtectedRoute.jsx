import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { authAPI, getToken } from "../../services/api";

function ProtectedRoute({ children }) {
  const location = useLocation();
  const token = getToken();
  const [sessionState, setSessionState] = useState(token ? "checking" : "unauthenticated");

  useEffect(() => {
    let active = true;

    if (!token) {
      return () => { active = false; };
    }

    authAPI.getProfile()
      .then(() => active && setSessionState("authenticated"))
      .catch(() => {
        authAPI.logout();
        if (active) setSessionState("unauthenticated");
      });

    return () => { active = false; };
  }, [token]);

  if (sessionState === "checking") {
    return <div className="session-check" role="status" aria-live="polite">Checking your session…</div>;
  }

  if (sessionState !== "authenticated") {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return children;
}

export default ProtectedRoute;
