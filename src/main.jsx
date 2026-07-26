import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App.jsx";
import "./styles/global.css";

import { applyTheme } from "./utils/theme.js";

// Load persisted theme and accent color on startup
const savedTheme = localStorage.getItem("mw-theme") || "memory";
const savedAccent = localStorage.getItem("mw-accent") || "amethyst";
applyTheme(savedTheme, savedAccent);

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);