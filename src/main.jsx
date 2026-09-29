import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { GoogleOAuthProvider } from "@react-oauth/google";

import App from "./App.jsx";
import "./styles/global.css";

import { applyTheme } from "./utils/theme.js";

// Load persisted theme and accent color on startup
const savedTheme = localStorage.getItem("mw-theme") || "memory";
const savedAccent = localStorage.getItem("mw-accent") || "default";

// Apply theme immediately to prevent flash
applyTheme(savedTheme, savedAccent);

// Also apply theme again after DOM is ready to ensure it sticks
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    applyTheme(savedTheme, savedAccent);
  });
} else {
  // DOM is already ready
  applyTheme(savedTheme, savedAccent);
}

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || "720236882950-o27s2siimnpaa7jnb890aoifc9v2glja.apps.googleusercontent.com";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <GoogleOAuthProvider clientId={googleClientId}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </GoogleOAuthProvider>
  </StrictMode>
);