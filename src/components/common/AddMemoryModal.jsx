import { useState } from "react";

function AddMemoryModal({ isOpen, onClose, onAdd }) {
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");
  const [source, setSource] = useState("Google Photos");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setIsSubmitting(true);
    setTimeout(() => {
      onAdd({
        id: `custom-memory-${Date.now()}`,
        title,
        location: location || "Custom Location",
        dateFormatted: date || "Recently Added",
        description: description || "Manually created memory space collection.",
        coverImage: "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?q=80&w=800&auto=format&fit=crop",
        mediaCount: 12,
        peopleCount: 3,
        sources: [{ name: source, count: 12 }]
      });
      setIsSubmitting(false);
      onClose();
    }, 800);
  };

  return (
    <div className="search-modal-backdrop" onClick={onClose}>
      <div className="add-memory-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Create New Memory</h2>
          <button className="toast-close" onClick={onClose}>✕</button>
        </div>

        <form onSubmit={handleSubmit} className="add-memory-form">
          <div className="form-group">
            <label>Memory Title *</label>
            <input
              type="text"
              placeholder="e.g. Goa Trip 2026, Birthday Bash"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Location</label>
              <input
                type="text"
                placeholder="e.g. Goa, India"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Date / Timeframe</label>
              <input
                type="text"
                placeholder="e.g. July 12–16, 2026"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label>Description / Story Notes</label>
            <textarea
              rows="3"
              placeholder="Add details about this memory..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            ></textarea>
          </div>

          <div className="form-group">
            <label>Primary Connector Source</label>
            <select value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="Google Photos">Google Photos</option>
              <option value="Instagram Archive">Instagram Archive</option>
              <option value="Snapchat Export">Snapchat Export</option>
              <option value="Local Phone Upload">Local Phone Upload</option>
            </select>
          </div>

          <div className="modal-actions">
            <button type="button" className="secondary-button" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary-button" disabled={isSubmitting}>
              {isSubmitting ? "Weaving Memory..." : "Create Memory"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default AddMemoryModal;
