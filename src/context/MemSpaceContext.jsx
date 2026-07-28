import { createContext, useContext, useState, useEffect } from "react";
import { DEFAULT_MEM_SPACES } from "../data/memSpacesData";

const MemSpaceContext = createContext();

export function MemSpaceProvider({ children }) {
  const [memSpaces, setMemSpaces] = useState(() => {
    const stored = localStorage.getItem("user_mem_spaces");
    return stored ? JSON.parse(stored) : DEFAULT_MEM_SPACES;
  });

  const [activeMemSpaceId, setActiveMemSpaceId] = useState(() => {
    const stored = localStorage.getItem("active_mem_space_id");
    return stored || "personal";
  });

  useEffect(() => {
    localStorage.setItem("user_mem_spaces", JSON.stringify(memSpaces));
  }, [memSpaces]);

  useEffect(() => {
    localStorage.setItem("active_mem_space_id", activeMemSpaceId);
  }, [activeMemSpaceId]);

  const activeMemSpace = memSpaces.find((space) => space.id === activeMemSpaceId) || memSpaces[0];

  const createSpace = (name, icon = "📁") => {
    const id = name.toLowerCase().replace(/\s+/g, "-") + `-${Date.now()}`;
    const newSpace = {
      id,
      name,
      description: `Custom memory space for ${name}`,
      icon,
      tags: [name]
    };
    setMemSpaces((prev) => [...prev, newSpace]);
    setActiveMemSpaceId(id);
    return id;
  };

  const deleteSpace = (id) => {
    if (DEFAULT_MEM_SPACES.some((s) => s.id === id)) return; // Prevent deleting default spaces
    setMemSpaces((prev) => prev.filter((space) => space.id !== id));
    if (activeMemSpaceId === id) {
      setActiveMemSpaceId("personal");
    }
  };

  const renameSpace = (id, newName) => {
    setMemSpaces((prev) =>
      prev.map((space) =>
        space.id === id
          ? { ...space, name: newName, tags: [newName] }
          : space
      )
    );
  };

  const mergeSpaces = (sourceId, targetId) => {
    if (sourceId === targetId) return 0;
    
    const stored = localStorage.getItem("custom_memories");
    let customList = stored ? JSON.parse(stored) : [];

    let updatedCount = 0;
    customList = customList.map((m) => {
      if (m.memSpaceId === sourceId) {
        updatedCount++;
        return { ...m, memSpaceId: targetId };
      }
      return m;
    });

    localStorage.setItem("custom_memories", JSON.stringify(customList));
    
    // Delete source space if it's custom
    if (!DEFAULT_MEM_SPACES.some((s) => s.id === sourceId)) {
      setMemSpaces((prev) => prev.filter((space) => space.id !== sourceId));
    }
    
    if (activeMemSpaceId === sourceId) {
      setActiveMemSpaceId(targetId);
    }
    
    return updatedCount;
  };

  // Helper function to check if a memory belongs to the active space based on memSpaceId
  const filterMemory = (memory) => {
    if (!activeMemSpaceId) return true;
    return memory.memSpaceId === activeMemSpaceId;
  };

  return (
    <MemSpaceContext.Provider
      value={{
        memSpaces,
        activeMemSpace,
        activeMemSpaceId,
        setActiveMemSpaceId,
        createSpace,
        deleteSpace,
        renameSpace,
        mergeSpaces,
        filterMemory
      }}
    >
      {children}
    </MemSpaceContext.Provider>
  );
}

export function useMemSpace() {
  const context = useContext(MemSpaceContext);
  if (!context) {
    throw new Error("useMemSpace must be used within a MemSpaceProvider");
  }
  return context;
}

