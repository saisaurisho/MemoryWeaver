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

  // Helper function to check if a memory belongs to the active space based on title/tags/desc
  const filterMemory = (memory) => {
    if (!activeMemSpace) return true;
    
    // Custom checks for spaces
    const titleLower = memory.title.toLowerCase();
    const descLower = memory.description.toLowerCase();
    const activeId = activeMemSpace.id;

    if (activeId === "personal") {
      // Personal matches anything without strong workspace attributes or containing solo/personal markers
      return !titleLower.includes("office") && !titleLower.includes("work") && !titleLower.includes("corporate");
    }
    if (activeId === "family") {
      return titleLower.includes("family") || titleLower.includes("parent") || titleLower.includes("reunion") || titleLower.includes("home") || titleLower.includes("holi") || titleLower.includes("diwali") || titleLower.includes("temple") || titleLower.includes("warangal");
    }
    if (activeId === "friends") {
      return titleLower.includes("trip") || titleLower.includes("beach") || titleLower.includes("friend") || titleLower.includes("goa") || titleLower.includes("vizag") || titleLower.includes("college") || titleLower.includes("birthday");
    }
    if (activeId === "work") {
      return titleLower.includes("office") || titleLower.includes("work") || titleLower.includes("milestone") || titleLower.includes("ticket") || titleLower.includes("conference") || titleLower.includes("corporate");
    }

    // Custom created spaces match tags
    return activeMemSpace.tags.some(tag => 
      titleLower.includes(tag.toLowerCase()) || descLower.includes(tag.toLowerCase())
    );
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
