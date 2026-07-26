import { useState } from "react";
import { useMemSpace } from "../../context/MemSpaceContext";

function AddMemoryModal({ isOpen, onClose, onAdd }) {
  const { memSpaces, activeMemSpaceId } = useMemSpace();
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");
  const [source, setSource] = useState("Local Phone Upload");
  const [memSpaceId, setMemSpaceId] = useState(activeMemSpaceId || "personal");
  const [album, setAlbum] = useState("");
  const [event, setEvent] = useState("");
  const [tags, setTags] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Dynamic People & Contributor Emails list table state
  const [peopleList, setPeopleList] = useState([{ name: "", email: "" }]);

  if (!isOpen) return null;

  const addPersonRow = () => {
    setPeopleList([...peopleList, { name: "", email: "" }]);
  };

  const removePersonRow = (index) => {
    setPeopleList(peopleList.filter((_, idx) => idx !== index));
  };

  const updatePersonRow = (index, field, value) => {
    setPeopleList(
      peopleList.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setIsSubmitting(true);

    const resolvedNames = peopleList.map(p => p.name.trim()).filter(Boolean);
    const resolvedEmails = peopleList.map(p => p.email.trim()).filter(Boolean);
    const emailString = resolvedEmails.join(", ");

    setTimeout(() => {
      onAdd({
        id: `custom-memory-${Date.now()}`,
        title,
        location: location || "Custom Location",
        dateFormatted: date || "Recently Added",
        description: description || "Manually created memory space collection.",
        coverImage: coverImage || "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?q=80&w=800&auto=format&fit=crop",
        mediaCount: 1,
        peopleCount: resolvedNames.length,
        sources: [{ name: source, count: 1 }],
        memSpaceId: memSpaceId,
        album: album || "Unsorted",
        event: event || "General",
        tags: tags ? tags.split(",").map(t => t.trim()) : [],
        peopleIds: resolvedNames,
        favorite: false,
        archived: false
      });
      
      // Also save to custom memories localStorage
      const stored = localStorage.getItem("custom_memories");
      const list = stored ? JSON.parse(stored) : [];
      list.push({
        id: `custom-memory-${Date.now()}`,
        title,
        location: location || "Custom Location",
        dateFormatted: date || "Recently Added",
        description: description || "Manually created memory space collection.",
        coverImage: coverImage || "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?q=80&w=800&auto=format&fit=crop",
        mediaCount: 1,
        peopleCount: resolvedNames.length,
        sources: [{ name: source, count: 1 }],
        memSpaceId: memSpaceId,
        album: album || "Unsorted",
        event: event || "General",
        tags: tags ? tags.split(",").map(t => t.trim()) : [],
        peopleIds: resolvedNames,
        favorite: false,
        archived: false
      });
      localStorage.setItem("custom_memories", JSON.stringify(list));

      if (emailString) {
        console.info(`Triggered email invites requesting access for: ${emailString}`);
        // Notify backend / simulated action
        try {
          fetch("http://localhost:5000/api/notifications", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${localStorage.getItem("token")}`
            },
            body: JSON.stringify({
              message: `Requested shared memory media access from contributors: ${emailString}`,
              type: "info"
            })
          });
        } catch (err) {
          // ignore API error during testing
        }
      }

      setIsSubmitting(false);
      onClose();
      // Reset form fields
      setTitle("");
      setLocation("");
      setDate("");
      setDescription("");
      setAlbum("");
      setEvent("");
      setTags("");
      setCoverImage("");
      setPeopleList([{ name: "", email: "" }]);
    }, 800);
  };

  return (
    <div className="search-modal-backdrop" onClick={onClose}>
      <div className="add-memory-modal" onClick={(e) => e.stopPropagation()} style={{ maxHeight: "90vh", overflowY: "auto", width: "100%", maxWidth: "600px", borderRadius: "12px", background: "var(--bg-secondary)", border: "1px solid var(--border-color)", boxShadow: "0 10px 30px rgba(0,0,0,0.5)" }}>
        <div className="modal-header" style={{ padding: "20px", borderBottom: "1px solid var(--border-color)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ margin: 0, fontSize: "20px", color: "var(--text-primary)" }}>Create New Memory</h2>
          <button className="toast-close" onClick={onClose} style={{ background: "transparent", border: "none", color: "var(--text-secondary)", fontSize: "20px", cursor: "pointer" }}>✕</button>
        </div>

        <form onSubmit={handleSubmit} className="add-memory-form" style={{ padding: "20px" }}>
          <div className="form-group" style={{ marginBottom: "15px" }}>
            <label style={{ display: "block", marginBottom: "6px", fontWeight: "600", fontSize: "14px", color: "var(--text-primary)" }}>Memory Title *</label>
            <input
              type="text"
              placeholder="e.g. Goa Trip 2026, Birthday Bash"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              style={{ width: "100%", padding: "10px", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "6px" }}
            />
          </div>

          <div className="form-row" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "15px", marginBottom: "15px" }}>
            <div className="form-group">
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "600", fontSize: "14px", color: "var(--text-primary)" }}>Location</label>
              <input
                type="text"
                placeholder="e.g. Goa, India"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                style={{ width: "100%", padding: "10px", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "6px" }}
              />
            </div>
            <div className="form-group">
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "600", fontSize: "14px", color: "var(--text-primary)" }}>Date / Timeframe</label>
              <input
                type="text"
                placeholder="e.g. July 12–16, 2026"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                style={{ width: "100%", padding: "10px", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "6px" }}
              />
            </div>
          </div>

          <div className="form-row" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "15px", marginBottom: "15px" }}>
            <div className="form-group">
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "600", fontSize: "14px", color: "var(--text-primary)" }}>MemSpace Designation *</label>
              <select value={memSpaceId} onChange={(e) => setMemSpaceId(e.target.value)} style={{ width: "100%", padding: "10px", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "6px" }}>
                {memSpaces.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.icon} {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "600", fontSize: "14px", color: "var(--text-primary)" }}>Primary Connector Source</label>
              <select value={source} onChange={(e) => setSource(e.target.value)} style={{ width: "100%", padding: "10px", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "6px" }}>
                <option value="Local Phone Upload">Device Photos</option>
                <option value="Google Photos">Google Photos</option>
                <option value="Google Takeout ZIP">Google Takeout ZIP</option>
              </select>
            </div>
          </div>

          <div className="form-row" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "15px", marginBottom: "15px" }}>
            <div className="form-group">
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "600", fontSize: "14px", color: "var(--text-primary)" }}>Album Association</label>
              <input
                type="text"
                placeholder="e.g. Summer Vacations"
                value={album}
                onChange={(e) => setAlbum(e.target.value)}
                style={{ width: "100%", padding: "10px", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "6px" }}
              />
            </div>
            <div className="form-group">
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "600", fontSize: "14px", color: "var(--text-primary)" }}>Event Name</label>
              <input
                type="text"
                placeholder="e.g. College Reunion"
                value={event}
                onChange={(e) => setEvent(e.target.value)}
                style={{ width: "100%", padding: "10px", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "6px" }}
              />
            </div>
          </div>

          {/* DYNAMIC PEOPLE AND CONTRIBUTORS ENTRY TABLE */}
          <div className="form-group" style={{ marginBottom: "20px" }}>
            <label style={{ display: "block", marginBottom: "6px", fontWeight: "600", fontSize: "14px", color: "var(--text-primary)" }}>Tagged People & Contributors</label>
            <p style={{ fontSize: "11px", color: "var(--text-secondary)", marginBottom: "10px" }}>
              Add names to tag them in this memory, and optionally specify their emails to request shared photos access.
            </p>
            <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid var(--border-color)", borderRadius: "6px", overflow: "hidden", marginBottom: "10px" }}>
              <thead>
                <tr style={{ background: "rgba(255, 255, 255, 0.03)", borderBottom: "1px solid var(--border-color)", textAlign: "left", fontSize: "11px", color: "var(--text-secondary)" }}>
                  <th style={{ padding: "8px" }}>Friend Name</th>
                  <th style={{ padding: "8px" }}>Email (Optional)</th>
                  <th style={{ padding: "8px", width: "50px", textAlign: "center" }}>✕</th>
                </tr>
              </thead>
              <tbody>
                {peopleList.map((person, index) => (
                  <tr key={index} style={{ borderBottom: "1px solid var(--border-color-subtle)" }}>
                    <td style={{ padding: "6px" }}>
                      <input 
                        type="text" 
                        placeholder="e.g. Rahul Verma"
                        value={person.name} 
                        onChange={(e) => updatePersonRow(index, "name", e.target.value)}
                        style={{ width: "100%", padding: "6px", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "4px", fontSize: "12px" }}
                        required
                      />
                    </td>
                    <td style={{ padding: "6px" }}>
                      <input 
                        type="email" 
                        placeholder="e.g. rahul@example.com"
                        value={person.email} 
                        onChange={(e) => updatePersonRow(index, "email", e.target.value)}
                        style={{ width: "100%", padding: "6px", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "4px", fontSize: "12px" }}
                      />
                    </td>
                    <td style={{ padding: "6px", textAlign: "center" }}>
                      <button 
                        type="button" 
                        onClick={() => removePersonRow(index)}
                        style={{ background: "transparent", border: "none", color: "#ef4444", cursor: "pointer", fontSize: "14px" }}
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button 
              type="button" 
              onClick={addPersonRow}
              style={{ padding: "6px 12px", fontSize: "11px", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "4px", cursor: "pointer" }}
            >
              + Tag Another Person
            </button>
          </div>

          <div className="form-row" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "15px", marginBottom: "15px" }}>
            <div className="form-group">
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "600", fontSize: "14px", color: "var(--text-primary)" }}>General Tags (comma separated)</label>
              <input
                type="text"
                placeholder="e.g. beach, bonfire, music"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                style={{ width: "100%", padding: "10px", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "6px" }}
              />
            </div>
            <div className="form-group">
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "600", fontSize: "14px", color: "var(--text-primary)" }}>Cover Image URL (Optional)</label>
              <input
                type="text"
                placeholder="https://images.unsplash.com/..."
                value={coverImage}
                onChange={(e) => setCoverImage(e.target.value)}
                style={{ width: "100%", padding: "10px", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "6px" }}
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: "20px" }}>
            <label style={{ display: "block", marginBottom: "6px", fontWeight: "600", fontSize: "14px", color: "var(--text-primary)" }}>Description / Story Notes</label>
            <textarea
              rows="2"
              placeholder="Add details about this memory..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              style={{ width: "100%", padding: "10px", background: "var(--bg-tertiary)", color: "var(--text-primary)", border: "1px solid var(--border-color)", borderRadius: "6px", resize: "vertical" }}
            ></textarea>
          </div>

          <div className="modal-actions" style={{ display: "flex", justifyContent: "flex-end", gap: "10px", borderTop: "1px solid var(--border-color)", paddingTop: "15px" }}>
            <button type="button" className="secondary-button" onClick={onClose} style={{ padding: "10px 20px", background: "transparent", color: "var(--text-secondary)", border: "1px solid var(--border-color)", borderRadius: "6px", cursor: "pointer" }}>
              Cancel
            </button>
            <button type="submit" className="primary-button" disabled={isSubmitting} style={{ padding: "10px 20px", background: "var(--accent-gradient)", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", fontWeight: "bold" }}>
              {isSubmitting ? "Weaving Memory..." : "Create Memory"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default AddMemoryModal;
