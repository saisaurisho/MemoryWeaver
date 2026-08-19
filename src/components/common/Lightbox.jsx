import { useState, useEffect, useCallback } from "react";
import { X, Trash2, ChevronLeft, ChevronRight } from "lucide-react";

function Lightbox({ item, memoryId, onClose, onDeleted, onPrev, onNext, hasPrev, hasNext, isOwner }) {
  const [deleting, setDeleting] = useState(false);

  const goPrev = useCallback(() => {
    if (hasPrev) onPrev?.();
  }, [hasPrev, onPrev]);

  const goNext = useCallback(() => {
    if (hasNext) onNext?.();
  }, [hasNext, onNext]);

  useEffect(() => {
    if (!item) return;
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "ArrowRight") goNext();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [item, onClose, goPrev, goNext]);

  if (!item) return null;

  const handleDelete = async () => {
    const confirmed = window.confirm("Delete this photo? This can't be undone.");
    if (!confirmed) return;

    setDeleting(true);
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`/api/memories/${memoryId}/media/${item.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || "Failed to delete media");
      }

      onDeleted?.(item.id);
    } catch (err) {
      console.error(err);
      alert(err.message);
      setDeleting(false);
    }
  };

  return (
    <div className="lightbox-backdrop" onClick={onClose}>
      <div className="lightbox-container-full" onClick={(e) => e.stopPropagation()}>
        <button className="lightbox-close" onClick={onClose} aria-label="Close Lightbox">
          <X size={18} strokeWidth={2} />
        </button>

        {hasPrev && (
          <button className="lightbox-nav lightbox-nav-prev" onClick={goPrev} aria-label="Previous Image">
            <ChevronLeft size={28} strokeWidth={2} />
          </button>
        )}

        <div className="lightbox-media-wrapper-full">
          <img src={item.url} alt={item.caption || "Memory detail"} className="lightbox-image-full" />

          {isOwner && (
            <button
              className="lightbox-delete-icon"
              onClick={handleDelete}
              disabled={deleting}
              aria-label="Delete Image"
            >
              <Trash2 size={18} strokeWidth={2} />
            </button>
          )}
        </div>

        {hasNext && (
          <button className="lightbox-nav lightbox-nav-next" onClick={goNext} aria-label="Next Image">
            <ChevronRight size={28} strokeWidth={2} />
          </button>
        )}
      </div>
    </div>
  );
}

export default Lightbox;