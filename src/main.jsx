import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App.jsx";
import "./styles/global.css";

// Load persisted theme and accent color on startup
const savedTheme = localStorage.getItem("mw-theme") || "dark";
const savedAccent = localStorage.getItem("mw-accent") || "amethyst";
document.documentElement.setAttribute("data-theme", savedTheme);
document.documentElement.setAttribute("data-accent", savedAccent);

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);