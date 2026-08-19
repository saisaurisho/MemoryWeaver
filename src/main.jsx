import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { GoogleOAuthProvider } from "@react-oauth/google";

import App from "./App.jsx";
import "./styles/global.css";

import { applyTheme } from "./utils/theme.js";

// Preload heavy background assets to avoid white flash
import bg1 from "./assets/Beau-Background.png";
import bg2 from "./assets/Features-background.png";
import bg3 from "./assets/Forgot-Password-Background.png";
import bg4 from "./assets/Login-Page-Background.png";
import bg5 from "./assets/Signup-Page-Background.png";
import bg6 from "./assets/about-background.png";
import bg7 from "./assets/footer-background.png";
import bg8 from "./assets/hero-background.png";
import bg9 from "./assets/how-it-works-background.png";

const preloadImages = [bg1, bg2, bg3, bg4, bg5, bg6, bg7, bg8, bg9];
preloadImages.forEach((src) => {
  const img = new Image();
  img.src = src;
});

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

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </GoogleOAuthProvider>
  </StrictMode>
);