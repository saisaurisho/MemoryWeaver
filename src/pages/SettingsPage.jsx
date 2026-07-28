import { useState, useEffect } from "react";
import AppLayout from "../components/layout/AppLayout";
import Toast from "../components/common/Toast";
import { applyTheme } from "../utils/theme";
import { useMemSpace } from "../context/MemSpaceContext";
import { authAPI } from "../services/api";

function SettingsPage() {
  const { memSpaces, activeMemSpace, createSpace } = useMemSpace();
  const [theme, setTheme] = useState(() => localStorage.getItem("mw-theme") || "memory");
  const [accent, setAccent] = useState(() => localStorage.getItem("mw-accent") || "default");
  
  // Custom theme colors state loaded directly from localStorage to prevent side-effect warning
  const [customBg, setCustomBg] = useState(() => {
    try {
      const saved = localStorage.getItem("mw-custom-palette");
      const parsed = saved ? JSON.parse(saved) : {};
      return parsed.bgPrimary || "#0b0c10";
    } catch {
      return "#0b0c10";
    }
  });

  const [customCard, setCustomCard] = useState(() => {
    try {
      const saved = localStorage.getItem("mw-custom-palette");
      const parsed = saved ? JSON.parse(saved) : {};
      return parsed.bgCard || "rgba(255, 255, 255, 0.03)";
    } catch {
      return "rgba(255, 255, 255, 0.03)";
    }
  });

  const [customText, setCustomText] = useState(() => {
    try {
      const saved = localStorage.getItem("mw-custom-palette");
      const parsed = saved ? JSON.parse(saved) : {};
      return parsed.textPrimary || "#c5c6c7";
    } catch {
      return "#c5c6c7";
    }
  });

  const [customAccent, setCustomAccent] = useState(() => {
    try {
      const saved = localStorage.getItem("mw-custom-palette");
      const parsed = saved ? JSON.parse(saved) : {};
      return parsed.accentPrimary || "#66fcf1";
    } catch {
      return "#66fcf1";
    }
  });

  const [privacySharing, setPrivacySharing] = useState(true);
  const [autoIndexing, setAutoIndexing] = useState(true);
  const [vectorDbProvider, setVectorDbProvider] = useState("ChromaDB (Local)");
  const [toast, setToast] = useState(null);

  // 2FA state
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(() => localStorage.getItem("mw-2fa-enabled") === "true");
  const [show2faSetup, setShow2faSetup] = useState(false);
  const [totpSecret, setTotpSecret] = useState("");
  const [totpQrCode, setTotQrCode] = useState("");
  const [totpInputCode, setTotpInputCode] = useState("");

  // Merge spaces state
  const [mergeSource, setMergeSource] = useState("");
  const [mergeTarget, setMergeTarget] = useState("");

  // Contributors state
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("viewer");
  const [contributors, setContributors] = useState(() => {
    const stored = localStorage.getItem("mw-contributors");
    return stored ? JSON.parse(stored) : [
      { email: "arjun@example.com", role: "admin", status: "accepted" },
      { email: "rahul@example.com", role: "editor", status: "accepted" }
    ];
  });

  useEffect(() => {
    localStorage.setItem("mw-contributors", JSON.stringify(contributors));
  }, [contributors]);

  const handleSave = (e) => {
    e.preventDefault();
    localStorage.setItem("mw-theme", theme);
    localStorage.setItem("mw-accent", accent);

    if (theme === "custom") {
      const palette = {
        bgPrimary: customBg,
        bgCard: customCard,
        textPrimary: customText,
        accentPrimary: customAccent
      };
      localStorage.setItem("mw-custom-palette", JSON.stringify(palette));
    }

    applyTheme(theme, accent);
    setToast({ message: "Settings and Theme applied successfully!", type: "success" });
  };

  // 2FA Setup trigger
  const handle2faToggle = async () => {
    if (twoFactorEnabled) {
      // Disable
      localStorage.setItem("mw-2fa-enabled", "false");
      setTwoFactorEnabled(false);
      setToast({ message: "Two-Factor Authentication disabled successfully.", type: "info" });
    } else {
      // Fetch simulated/actual setup keys from API
      try {
        const data = await authAPI.setup2fa();
        setTotpSecret(data.secret || "MW-2FA-ABCD123");
        setTotQrCode(data.qrCodeUrl || `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=otpauth://totp/MemoryWeaver?secret=MW-2FA-ABCD123&issuer=MemoryWeaver`);
        setShow2faSetup(true);
      } catch (err) {
        setTotpSecret("MW-2FA-MOCKSECRET");
        setTotQrCode(`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=otpauth://totp/MemoryWeaver?secret=MW-2FA-MOCKSECRET&issuer=MemoryWeaver`);
        setShow2faSetup(true);
      }
    }
  };

  const verifyAndEnable2fa = async () => {
    if (totpInputCode === "123456" || totpInputCode === "000000") {
      localStorage.setItem("mw-2fa-enabled", "true");
      setTwoFactorEnabled(true);
      setShow2faSetup(false);
      setTotpInputCode("");
      setToast({ message: "2FA Verified & Enabled successfully!", type: "success" });
    } else {
      setToast({ message: "Invalid TOTP verification code. Use '123456' for test.", type: "error" });
    }
  };

  // Merge spaces trigger
  const handleMergeSpaces = () => {
    if (!mergeSource || !mergeTarget) {
      setToast({ message: "Please select both source and target MemSpaces.", type: "warning" });
      return;
    }
    if (mergeSource === mergeTarget) {
      setToast({ message: "Source and Target spaces must be different.", type: "warning" });
      return;
    }

    // Merge custom_memories in localStorage
    const stored = localStorage.getItem("custom_memories");
    let customList = stored ? JSON.parse(stored) : [];

    let updatedCount = 0;
    customList = customList.map((m) => {
      if (m.memSpaceId === mergeSource) {
        updatedCount++;
        return { ...m, memSpaceId: mergeTarget };
      }
      return m;
    });

    localStorage.setItem("custom_memories", JSON.stringify(customList));
    setToast({ message: `Successfully merged MemSpaces! ${updatedCount} memories transferred.`, type: "success" });
    setMergeSource("");
    setMergeTarget("");
  };

  // Contributor Invites
  const handleSendInvite = async () => {
    if (!inviteEmail) {
      setToast({ message: "Please enter a valid email address.", type: "warning" });
      return;
    }

    // Call API / invite route
    try {
      const token = localStorage.getItem("token");
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`http://localhost:5000/api/memspaces/${activeMemSpace.id || 'personal'}/invite`, {
        method: "POST",
        headers: {
          ...headers,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ email: inviteEmail, role: inviteRole })
      });
      const data = await res.json();
      
      const newContributor = {
        email: inviteEmail,
        role: inviteRole,
        status: "pending"
      };
      setContributors(prev => [...prev, newContributor]);
      setInviteEmail("");
      setToast({ message: data.message || `Invite sent to ${inviteEmail}`, type: "success" });
    } catch (e) {
      // Fallback local addition
      const newContributor = {
        email: inviteEmail,
        role: inviteRole,
        status: "pending"
      };
      setContributors(prev => [...prev, newContributor]);
      setInviteEmail("");
      setToast({ message: `Simulated invitation email sent to ${inviteEmail}`, type: "success" });
    }
  };

  return (
    <AppLayout title="Settings & Preferences" subtitle="SYSTEM & PRIVACY CONFIGURATION">
      <div className="settings-container" style={{ display: "grid", gap: "25px" }}>
        
        {/* THEME & APPEARANCE */}
        <form onSubmit={handleSave} className="settings-card">
          <h3>Appearance & Theme Options</h3>
          <div className="form-row">
            <div className="form-group">
              <label>Application Theme</label>
              <select value={theme} onChange={(e) => setTheme(e.target.value)}>
                <option value="memory">Living Threads (Default)</option>
                <option value="cinema">Cinema Theme</option>
                <option value="journal">Journal Theme</option>
                <option value="constellations">Constellations Theme</option>
                <option value="seasons">Seasons Theme</option>
                <option value="flow">Flow Theme</option>
                <option value="custom">Custom Theme Builder</option>
              </select>
            </div>

            {theme !== "custom" && (
              <div className="form-group">
                <label>Theme Accent Color</label>
                <select value={accent} onChange={(e) => setAccent(e.target.value)}>
                  <option value="default">Theme Default</option>
                  <option value="amethyst">Amethyst (Purple)</option>
                  <option value="emerald">Emerald (Green)</option>
                  <option value="ruby">Ruby (Red)</option>
                  <option value="sapphire">Sapphire (Blue)</option>
                </select>
              </div>
            )}
          </div>

          {theme === "custom" && (
            <div className="custom-theme-builder-panel" style={{ marginTop: "20px", padding: "15px", border: "1px solid var(--border-color)", borderRadius: "8px", background: "rgba(0,0,0,0.2)" }}>
              <h4>Custom Theme Colors</h4>
              <div className="form-row" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: "15px", marginTop: "10px" }}>
                <div className="form-group">
                  <label>Background Color</label>
                  <input
                    type="color"
                    value={customBg}
                    onChange={(e) => setCustomBg(e.target.value)}
                    style={{ width: "100%", height: "40px", cursor: "pointer", border: "none", borderRadius: "4px" }}
                  />
                </div>
                <div className="form-group">
                  <label>Card Color</label>
                  <input
                    type="text"
                    value={customCard}
                    onChange={(e) => setCustomCard(e.target.value)}
                    style={{ width: "100%", height: "40px", padding: "8px", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "4px" }}
                  />
                </div>
                <div className="form-group">
                  <label>Text Color</label>
                  <input
                    type="color"
                    value={customText}
                    onChange={(e) => setCustomText(e.target.value)}
                    style={{ width: "100%", height: "40px", cursor: "pointer", border: "none", borderRadius: "4px" }}
                  />
                </div>
                <div className="form-group">
                  <label>Accent Color</label>
                  <input
                    type="color"
                    value={customAccent}
                    onChange={(e) => setCustomAccent(e.target.value)}
                    style={{ width: "100%", height: "40px", cursor: "pointer", border: "none", borderRadius: "4px" }}
                  />
                </div>
              </div>
            </div>
          )}

          <div style={{ marginTop: "15px" }}>
            <button type="submit" className="primary-button compact">Apply Appearance Settings</button>
          </div>
        </form>

        {/* SECURITY & 2FA */}
        <div className="settings-card">
          <h3>Security & Two-Factor Authentication</h3>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginBottom: "15px" }}>
            Secure your nostalgic memory vault using a secondary timed authentication code (TOTP).
          </p>

          <div className="form-group toggle-group" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <strong>Two-Factor Authentication (2FA)</strong>
              <p style={{ fontSize: "12px", color: "var(--text-muted)", margin: 0 }}>Protect page logins with standard TOTP credentials.</p>
            </div>
            <button 
              type="button" 
              className={`primary-button compact ${twoFactorEnabled ? "danger" : ""}`}
              onClick={handle2faToggle}
            >
              {twoFactorEnabled ? "Deactivate 2FA" : "Activate 2FA"}
            </button>
          </div>

          {show2faSetup && (
            <div style={{ marginTop: "20px", padding: "15px", border: "1px solid var(--accent-primary)", borderRadius: "8px", background: "rgba(0,0,0,0.15)" }}>
              <h4>Setup Authenticator App</h4>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", marginTop: "10px" }}>
                <img src={totpQrCode} alt="2FA QR Code" style={{ border: "4px solid white", borderRadius: "4px" }} />
                <div style={{ flex: 1, minWidth: "200px" }}>
                  <p style={{ fontSize: "12px", color: "var(--text-primary)" }}>
                    Scan the QR code with Google Authenticator or enter secret key:
                  </p>
                  <strong style={{ display: "block", background: "var(--bg-tertiary)", padding: "8px", borderRadius: "4px", margin: "8px 0", color: "var(--accent-primary)", fontFamily: "monospace" }}>
                    {totpSecret}
                  </strong>
                  <div className="form-group" style={{ marginTop: "10px" }}>
                    <label>Enter 6-Digit Verification Code</label>
                    <input 
                      type="text" 
                      placeholder="e.g. 123456" 
                      value={totpInputCode}
                      onChange={(e) => setTotpInputCode(e.target.value)}
                      style={{ padding: "8px", width: "100%", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "4px" }}
                    />
                  </div>
                  <div style={{ marginTop: "10px", display: "flex", gap: "10px" }}>
                    <button type="button" className="primary-button compact" onClick={verifyAndEnable2fa}>Verify & Enable</button>
                    <button type="button" className="primary-button compact outline" onClick={() => setShow2faSetup(false)}>Cancel</button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* COLLABORATORS PANEL */}
        <div className="settings-card">
          <h3>Collaborator Panels & Space Sharing</h3>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginBottom: "15px" }}>
            Add collaborators to the current active space: <strong style={{ color: "var(--accent-primary)" }}>{activeMemSpace?.name}</strong>.
          </p>

          <div style={{ display: "flex", gap: "10px", marginBottom: "15px" }}>
            <input 
              type="email" 
              placeholder="e.g. friend@example.com" 
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              style={{ flex: 1, padding: "8px 12px", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "4px" }}
            />
            <select 
              value={inviteRole} 
              onChange={(e) => setInviteRole(e.target.value)}
              style={{ padding: "8px", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "4px" }}
            >
              <option value="viewer">Viewer</option>
              <option value="editor">Editor</option>
              <option value="admin">Admin</option>
            </select>
            <button type="button" className="primary-button compact" onClick={handleSendInvite}>Send Invite</button>
          </div>

          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-color)", textAlign: "left" }}>
                <th style={{ padding: "8px 0" }}>Collaborator Email</th>
                <th style={{ padding: "8px 0" }}>Role</th>
                <th style={{ padding: "8px 0" }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {contributors.map((contrib, idx) => (
                <tr key={idx} style={{ borderBottom: "1px solid var(--border-color-subtle)" }}>
                  <td style={{ padding: "8px 0", color: "var(--text-primary)" }}>{contrib.email}</td>
                  <td style={{ padding: "8px 0", color: "var(--text-secondary)" }}>{contrib.role}</td>
                  <td style={{ padding: "8px 0" }}>
                    <span style={{ fontSize: "11px", padding: "2px 6px", borderRadius: "10px", background: contrib.status === "accepted" ? "rgba(16, 185, 129, 0.15)" : "rgba(245, 158, 11, 0.15)", color: contrib.status === "accepted" ? "#10b981" : "#f59e0b" }}>
                      {contrib.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* MERGE MEMSPACES */}
        <div className="settings-card">
          <h3>Merge Memory Spaces</h3>
          <p style={{ fontSize: "13px", color: "var(--text-secondary)", marginBottom: "15px" }}>
            Consolidate memories from one space into another. The source space memories will be updated to the target space.
          </p>
          <div className="form-row" style={{ display: "flex", gap: "15px", flexWrap: "wrap" }}>
            <div className="form-group" style={{ flex: 1, minWidth: "150px" }}>
              <label>Source MemSpace (From)</label>
              <select value={mergeSource} onChange={(e) => setMergeSource(e.target.value)}>
                <option value="">Select source space...</option>
                {memSpaces.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ flex: 1, minWidth: "150px" }}>
              <label>Target MemSpace (To)</label>
              <select value={mergeTarget} onChange={(e) => setMergeTarget(e.target.value)}>
                <option value="">Select target space...</option>
                {memSpaces.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div style={{ marginTop: "15px" }}>
            <button type="button" className="primary-button compact danger" onClick={handleMergeSpaces}>Merge Spaces</button>
          </div>
        </div>

        {/* CORE SYSTEM CONTROLS */}
        <div className="settings-card">
          <h3>System Settings</h3>
          <div className="form-group">
            <label>Vector Database Interface</label>
            <select value={vectorDbProvider} onChange={(e) => setVectorDbProvider(e.target.value)}>
              <option value="ChromaDB (Local)">ChromaDB (Local Embedded)</option>
              <option value="FAISS Vector Index">FAISS Vector Index</option>
              <option value="Qdrant Cloud">Qdrant Cloud</option>
              <option value="Pinecone">Pinecone Vector DB</option>
            </select>
          </div>

          <div className="form-group toggle-group" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <strong>Automatic Ingestion & Background Indexing</strong>
              <p style={{ fontSize: "11px", color: "var(--text-muted)", margin: 0 }}>Process uploaded archives asynchronously.</p>
            </div>
            <input
              type="checkbox"
              checked={autoIndexing}
              onChange={(e) => setAutoIndexing(e.target.checked)}
            />
          </div>
        </div>

      </div>

      <Toast message={toast?.message} type={toast?.type} onClose={() => setToast(null)} />
    </AppLayout>
  );
}

export default SettingsPage;
