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
applyTheme(savedTheme, savedAccent);

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </GoogleOAuthProvider>
  </StrictMode>
);