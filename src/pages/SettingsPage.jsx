import { useState, useEffect } from "react";
import AppLayout from "../components/layout/AppLayout";
import Toast from "../components/common/Toast";


function SettingsPage() {
  const [theme, setTheme] = useState(() => localStorage.getItem("mw-theme") || "dark");
  const [accent, setAccent] = useState(() => localStorage.getItem("mw-accent") || "amethyst");
  const [privacySharing, setPrivacySharing] = useState(true);
  const [autoIndexing, setAutoIndexing] = useState(true);
  const [vectorDbProvider, setVectorDbProvider] = useState("ChromaDB (Local)");
  const [toast, setToast] = useState(null);

  const handleSave = (e) => {
    e.preventDefault();
    localStorage.setItem("mw-theme", theme);
    localStorage.setItem("mw-accent", accent);
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("data-accent", accent);
    setToast({ message: "Settings saved successfully!", type: "success" });
  };

  return (
    <AppLayout title="Settings & Preferences" subtitle="SYSTEM & PRIVACY CONFIGURATION">
      <div className="settings-container">
        <form onSubmit={handleSave}>
          {/* PROFILE SECTION */}
          <div className="settings-card">
            <h3>Profile & Workspace</h3>
            <div className="form-group">
              <label>Workspace Name</label>
              <input type="text" defaultValue="Personal Memory Space" />
            </div>
            <div className="form-group">
              <label>Account Email</label>
              <input type="email" defaultValue="user.memoryweaver@gmail.com" disabled />
            </div>
          </div>

          {/* THEME & APPEARANCE */}
          <div className="settings-card">
            <h3>Appearance & Theme Options</h3>
            <div className="form-row">
              <div className="form-group">
                <label>Application Theme</label>
                <select value={theme} onChange={(e) => setTheme(e.target.value)}>
                  <option value="dark">Dark Mode (Default)</option>
                  <option value="light">Light Mode</option>
                </select>
              </div>

              <div className="form-group">
                <label>Theme Accent Color</label>
                <select value={accent} onChange={(e) => setAccent(e.target.value)}>
                  <option value="amethyst">Amethyst (Purple)</option>
                  <option value="emerald">Emerald (Green)</option>
                  <option value="ruby">Ruby (Red)</option>
                  <option value="sapphire">Sapphire (Blue)</option>
                </select>
              </div>
            </div>
          </div>

          {/* AI & VECTOR DB PROVIDER */}
          <div className="settings-card">
            <h3>AI & Retrieval Architecture</h3>
            <div className="form-group">
              <label>Vector Database Interface</label>
              <select value={vectorDbProvider} onChange={(e) => setVectorDbProvider(e.target.value)}>
                <option value="ChromaDB (Local)">ChromaDB (Local Embedded)</option>
                <option value="FAISS Vector Index">FAISS Vector Index</option>
                <option value="Qdrant Cloud">Qdrant Cloud</option>
                <option value="Pinecone">Pinecone Vector DB</option>
              </select>
              <span className="field-hint">Modular interface abstraction layer for vector search.</span>
            </div>

            <div className="form-group toggle-group">
              <div>
                <strong>Automatic Ingestion & Background Indexing</strong>
                <p>Process uploaded archives asynchronously in background queue.</p>
              </div>
              <input
                type="checkbox"
                checked={autoIndexing}
                onChange={(e) => setAutoIndexing(e.target.checked)}
              />
            </div>
          </div>

          {/* PRIVACY & SHARING */}
          <div className="settings-card">
            <h3>Privacy & Shared Memory Spaces</h3>
            <div className="form-group toggle-group">
              <div>
                <strong>Collaborative Permission Controls</strong>
                <p>Require explicit confirmation before joining friend memory spaces.</p>
              </div>
              <input
                type="checkbox"
                checked={privacySharing}
                onChange={(e) => setPrivacySharing(e.target.checked)}
              />
            </div>
          </div>

          {/* STORAGE STATS */}
          <div className="settings-card">
            <h3>Storage Breakdown</h3>
            <div className="storage-progress">
              <div className="bar-fill" style={{ width: "35%" }}></div>
            </div>
            <p className="storage-text">7.2 GB used of 20 GB free local memory vault</p>
          </div>

          <div className="settings-actions">
            <button type="submit" className="primary-button">
              Save Settings
            </button>
          </div>
        </form>
      </div>

      <Toast message={toast?.message} type={toast?.type} onClose={() => setToast(null)} />
    </AppLayout>
  );
}

export default SettingsPage;
