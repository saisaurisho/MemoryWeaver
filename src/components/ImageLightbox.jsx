import { useEffect, useCallback, useState } from "react";
import { X, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";

// mediaList: array of media items ({ id, url, caption, ... })
// currentIndex: index of the currently open item, or null if closed
// onClose / onNavigate: setters from parent state
// memoryId: the parent memory's _id (needed for the delete API call)
// onDeleted(mediaId): called after successful delete so parent can update its state
export default function ImageLightbox({
  mediaList,
  currentIndex,
  onClose,
  onNavigate,
  memoryId,
  onDeleted,
}) {
  const isOpen = currentIndex !== null && currentIndex !== undefined;
  const current = isOpen ? mediaList[currentIndex] : null;
  const [deleting, setDeleting] = useState(false);

  const goPrev = useCallback(() => {
    if (currentIndex > 0) onNavigate(currentIndex - 1);
  }, [currentIndex, onNavigate]);

  const goNext = useCallback(() => {
    if (currentIndex < mediaList.length - 1) onNavigate(currentIndex + 1);
  }, [currentIndex, mediaList.length, onNavigate]);

  // keyboard nav
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "ArrowRight") goNext();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose, goPrev, goNext]);

  if (!isOpen) return null;

  const handleDelete = async (e) => {
    e.stopPropagation();
    if (!window.confirm("Delete this photo? This can't be undone.")) return;

    setDeleting(true);
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`/api/memories/${memoryId}/media/${current.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || "Failed to delete media");
      }

      onDeleted?.(current.id);

      // move to next image, or close if none left
      if (mediaList.length <= 1) {
        onClose();
      } else if (currentIndex < mediaList.length - 1) {
        onNavigate(currentIndex); // list shrinks, same index now points to next item
      } else {
        onNavigate(currentIndex - 1);
      }
    } catch (err) {
      console.error(err);
      alert(err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90"
      onClick={onClose}
    >
      <button
        className="absolute top-4 right-4 text-white/80 hover:text-white"
        onClick={onClose}
        aria-label="Close"
      >
        <X size={28} />
      </button>

      <button
        className="absolute top-4 right-16 text-white/80 hover:text-red-400 disabled:opacity-40"
        onClick={handleDelete}
        disabled={deleting}
        aria-label="Delete"
      >
        <Trash2 size={24} />
      </button>

      {currentIndex > 0 && (
        <button
          className="absolute left-4 text-white/80 hover:text-white"
          onClick={(e) => { e.stopPropagation(); goPrev(); }}
          aria-label="Previous"
        >
          <ChevronLeft size={36} />
        </button>
      )}

      <img
        src={current.url}
        alt={current.caption || ""}
        className="max-h-[90vh] max-w-[90vw] object-contain rounded-md"
        onClick={(e) => e.stopPropagation()}
      />

      {currentIndex < mediaList.length - 1 && (
        <button
          className="absolute right-4 text-white/80 hover:text-white"
          onClick={(e) => { e.stopPropagation(); goNext(); }}
          aria-label="Next"
        >
          <ChevronRight size={36} />
        </button>
      )}

      {current.caption && (
        <div className="absolute bottom-6 text-white/70 text-sm text-center w-full px-4">
          {current.caption}
        </div>
      )}
    </div>
  );
}