import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Sparkles, Image, UsersRound, MapPin, X } from "lucide-react";
import { MOCK_MEMORIES, MOCK_PEOPLE, MOCK_PLACES } from "../../services/mockData";

function SearchModal({ isOpen, onClose }) {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  if (!isOpen) return null;

  const filteredMemories = query.trim()
    ? MOCK_MEMORIES.filter(m =>
        m.title.toLowerCase().includes(query.toLowerCase()) ||
        m.location.toLowerCase().includes(query.toLowerCase()) ||
        m.description.toLowerCase().includes(query.toLowerCase())
      )
    : [];

  const filteredPeople = query.trim()
    ? MOCK_PEOPLE.filter(p =>
        p.name.toLowerCase().includes(query.toLowerCase()) ||
        p.relation.toLowerCase().includes(query.toLowerCase())
      )
    : [];

  const filteredPlaces = query.trim()
    ? MOCK_PLACES.filter(p =>
        p.name.toLowerCase().includes(query.toLowerCase()) ||
        p.region.toLowerCase().includes(query.toLowerCase())
      )
    : [];

  const handleSelect = (path) => {
    onClose();
    navigate(path);
  };

  const handleAskSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    onClose();
    navigate(`/ask?q=${encodeURIComponent(query)}`);
  };

  return (
    <div className="search-modal-backdrop" onClick={onClose}>
      <div className="search-modal-container" onClick={(e) => e.stopPropagation()}>
        <form onSubmit={handleAskSubmit} className="search-modal-input-wrapper">
          <span className="search-icon"><Search size={18} strokeWidth={2} /></span>
          <input
            type="text"
            placeholder="Search memories, places, people, or ask a question..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
          {query && (
            <button type="button" className="clear-query" onClick={() => setQuery("")}>
              <X size={16} strokeWidth={2} />
            </button>
          )}
        </form>

        <div className="search-modal-results">
          {query.trim() && (
            <div className="search-ask-prompt" onClick={handleAskSubmit}>
              <span className="ask-sparkle"><Sparkles size={16} strokeWidth={2} /></span>
              <div>
                <strong>Ask AI Memory Assistant:</strong>
                <p>"{query}"</p>
              </div>
              <span className="arrow-key">Press Enter ↵</span>
            </div>
          )}

          {!query.trim() && (
            <div className="search-quick-links">
              <p className="search-label">QUICK SUGGESTIONS</p>
              <div className="suggestion-tags">
                <button onClick={() => setQuery("Goa Beach Trip")}>Goa Beach Trip</button>
                <button onClick={() => setQuery("Happiest moment")}>Happiest moment</button>
                <button onClick={() => setQuery("Arjun")}>Arjun Mehta</button>
                <button onClick={() => setQuery("Hyderabad")}>Hyderabad</button>
              </div>
            </div>
          )}

          {filteredMemories.length > 0 && (
            <div className="search-section">
              <p className="search-label">MEMORIES</p>
              {filteredMemories.map(m => (
                <div key={m.id} className="search-item" onClick={() => handleSelect(`/memories/${m.id}`)}>
                      <span className="item-icon"><Image size={16} strokeWidth={2} /></span>
                  <div>
                    <strong>{m.title}</strong>
                    <span>{m.dateFormatted} • {m.location}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {filteredPeople.length > 0 && (
            <div className="search-section">
              <p className="search-label">PEOPLE</p>
              {filteredPeople.map(p => (
                <div key={p.id} className="search-item" onClick={() => handleSelect(`/people/${p.id}`)}>
                  <UsersRound size={20} strokeWidth={2} style={{ flexShrink: 0 }} />
                  <div>
                    <strong>{p.name}</strong>
                    <span>{p.relation} • {p.sharedMemoriesCount} shared memories</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {filteredPlaces.length > 0 && (
            <div className="search-section">
              <p className="search-label">PLACES</p>
              {filteredPlaces.map(p => (
                <div key={p.id} className="search-item" onClick={() => handleSelect(`/places/${p.id}`)}>
                  <span className="item-icon"><MapPin size={16} strokeWidth={2} /></span>
                  <div>
                    <strong>{p.name}</strong>
                    <span>{p.region} • {p.memoriesCount} memories</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default SearchModal;
