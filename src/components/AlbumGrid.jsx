import { useState } from "react";
import ImageLightbox from "./ImageLightbox";

function AlbumGrid({ memory }) {
  const [mediaList, setMediaList] = useState(
    memory.timeline.flatMap((t) => t.media || [])
  );
  const [activeIndex, setActiveIndex] = useState(null);

  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        {mediaList.map((item, idx) => (
          <img
            key={item.id}
            src={item.url}
            alt={item.caption}
            className="w-full h-40 object-cover rounded-md cursor-pointer hover:opacity-90"
            onClick={() => setActiveIndex(idx)}
          />
        ))}
      </div>

      <ImageLightbox
        mediaList={mediaList}
        currentIndex={activeIndex}
        onClose={() => setActiveIndex(null)}
        onNavigate={setActiveIndex}
        memoryId={memory._id}
        onDeleted={(mediaId) => {
          setMediaList((prev) => prev.filter((m) => m.id !== mediaId));
        }}
      />
    </>
  );
}

export default AlbumGrid;