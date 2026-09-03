import { useState } from "react";
import { FileUp, HardDrive, AlertCircle, Loader2 } from "lucide-react";
import { isGoogleDriveAvailable } from "../../utils/documents";

function DocumentSourcePicker({ onLocal, onDrive, disabled = false }) {
  const [isOpeningDrive, setIsOpeningDrive] = useState(false);
  const [driveError, setDriveError] = useState("");
  const [driveFiles, setDriveFiles] = useState(null);
  const driveAvailable = isGoogleDriveAvailable();

  const openDrivePicker = async () => {
    setIsOpeningDrive(true);
    setDriveError("");
    try {
      await loadGoogleIdentityScript();
      const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: "https://www.googleapis.com/auth/drive.readonly",
        callback: async (tokenResponse) => {
          try {
            if (tokenResponse.error) throw new Error("Google Drive authorization was not granted.");
            const files = await listDriveFiles(tokenResponse.access_token);
            setDriveFiles({ token: tokenResponse.access_token, files });
          } catch (error) {
            setDriveError(error.message || "Unable to list Google Drive documents.");
          } finally {
            setIsOpeningDrive(false);
          }
        },
      });
      tokenClient.requestAccessToken({ prompt: "consent" });
    } catch (error) {
      setDriveError(error.message || "Unable to open Google Drive.");
      setIsOpeningDrive(false);
    }
  };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "12px" }}>
      <button type="button" className="secondary-button" disabled={disabled} onClick={onLocal} style={{ minHeight: "72px", display: "flex", alignItems: "center", justifyContent: "center", gap: "10px" }}>
        <FileUp size={20} /> Upload from device
      </button>
      <button type="button" className="secondary-button" disabled={disabled || !driveAvailable || isOpeningDrive} onClick={openDrivePicker} style={{ minHeight: "72px", display: "flex", alignItems: "center", justifyContent: "center", gap: "10px", opacity: driveAvailable ? 1 : 0.6 }}>
        {isOpeningDrive ? <Loader2 size={20} className="spin" /> : <HardDrive size={20} />} {isOpeningDrive ? "Opening Google Drive..." : "Import from Google Drive"}
      </button>
      {!driveAvailable && <div style={{ gridColumn: "1 / -1", display: "flex", gap: "7px", alignItems: "center", color: "var(--text-muted)", fontSize: "12px" }}><AlertCircle size={14} /> Google Drive import needs `VITE_GOOGLE_CLIENT_ID`.</div>}
      {driveError && <div style={{ gridColumn: "1 / -1", display: "flex", gap: "7px", alignItems: "center", color: "#b42318", fontSize: "12px" }}><AlertCircle size={14} /> {driveError}</div>}
      {driveFiles && <div style={{ gridColumn: "1 / -1", padding: "12px", background: "var(--bg-tertiary)", borderRadius: "12px", maxHeight: "260px", overflowY: "auto" }}><strong style={{ display: "block", marginBottom: "8px", color: "var(--text-primary)", fontSize: "13px" }}>Choose a document from Google Drive</strong>{driveFiles.files.length === 0 ? <span style={{ color: "var(--text-muted)", fontSize: "12px" }}>No supported documents found.</span> : driveFiles.files.map((file) => <button key={file.id} type="button" className="text-button" style={{ display: "flex", width: "100%", justifyContent: "space-between", padding: "8px 0", textAlign: "left" }} onClick={async () => { setIsOpeningDrive(true); setDriveError(""); try { onDrive(await getDriveDownload(driveFiles.token, file)); setDriveFiles(null); } catch (error) { setDriveError(error.message || "Unable to import this Drive document."); } finally { setIsOpeningDrive(false); } }}><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{file.name}</span><span style={{ color: "var(--text-muted)", marginLeft: "10px", flexShrink: 0 }}>{file.mimeType.startsWith("application/vnd.google-apps") ? "Google file" : "Document"}</span></button>)}</div>}
    </div>
  );
}

const DRIVE_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
  "text/csv",
  "application/vnd.google-apps.document",
  "application/vnd.google-apps.spreadsheet",
  "application/vnd.google-apps.presentation",
].join(",");

const loadGoogleIdentityScript = () => new Promise((resolve, reject) => {
  if (window.google?.accounts?.oauth2) { resolve(); return; }
  let settled = false;
  const fail = () => { if (!settled) { settled = true; reject(new Error("Google Drive services could not be loaded.")); } };
  const script = document.createElement("script");
  script.src = "https://accounts.google.com/gsi/client";
  script.async = true;
  script.onload = () => { settled = true; resolve(); };
  script.onerror = fail;
  document.head.appendChild(script);
});

const listDriveFiles = async (token) => {
  const query = DRIVE_MIME_TYPES.split(",").map((mimeType) => `mimeType = '${mimeType}'`).join(" or ");
  const url = `https://www.googleapis.com/drive/v3/files?pageSize=100&orderBy=modifiedTime%20desc&fields=files(id,name,mimeType,size,modifiedTime)&q=${encodeURIComponent(`trashed = false and (${query})`)}`;
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error("Google Drive could not list your documents.");
  return (await response.json()).files || [];
};

const getDriveDownload = async (token, file) => {
  const exports = {
    "application/vnd.google-apps.document": ["application/pdf", ".pdf"],
    "application/vnd.google-apps.spreadsheet": ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".xlsx"],
    "application/vnd.google-apps.presentation": ["application/vnd.openxmlformats-officedocument.presentationml.presentation", ".pptx"],
  };
  const exportConfig = exports[file.mimeType];
  const endpoint = exportConfig ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent(exportConfig[0])}` : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`;
  const response = await fetch(endpoint, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error("Google Drive could not download that document.");
  const blob = await response.blob();
  const extension = exportConfig?.[1] || (file.name.match(/\.[^.]+$/)?.[0] || "");
  const name = exportConfig && !file.name.toLowerCase().endsWith(extension) ? `${file.name}${extension}` : file.name;
  return { file: new File([blob], name, { type: exportConfig?.[0] || file.mimeType }), source: "google_drive", externalFileId: file.id };
};

export default DocumentSourcePicker;
