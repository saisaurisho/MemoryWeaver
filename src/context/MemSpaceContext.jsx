/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect } from "react";
import { memspacesAPI, memoriesAPI } from "../services/api";

const MemSpaceContext = createContext();

export function MemSpaceProvider({ children }) {
  const [memSpaces, setMemSpaces] = useState([]);
  const [activeMemSpaceId, setActiveMemSpaceId] = useState(() => {
    const stored = localStorage.getItem("active_mem_space_id");
    return stored || null;
  });

  const loadSpaces = async () => {
    try {
      const token = localStorage.getItem("token");
      if (token) {
        const data = await memspacesAPI.list();
        if (data && data.length > 0) {
          setMemSpaces(data);
          // Validate that activeMemSpaceId exists in loaded spaces
          const activeExists = data.some(
            (space) => space.id === activeMemSpaceId || space._id === activeMemSpaceId
          );
          if (!activeExists && data.length > 0) {
            // Reset to first available space if current ID doesn't exist
            const fallbackId = data[0].id || data[0]._id;
            setActiveMemSpaceId(fallbackId);
          }
        } else {
          setMemSpaces([]);
        }
      } else {
        setMemSpaces([]);
      }
    } catch (err) {
      console.error("Failed to load spaces from DB", err);
      setMemSpaces([]);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSpaces();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    localStorage.setItem("active_mem_space_id", activeMemSpaceId);
  }, [activeMemSpaceId]);

const activeMemSpace =
  memSpaces.find(
    (space) =>
      space.id === activeMemSpaceId ||
      space._id === activeMemSpaceId
  ) || memSpaces[0] || null;

const resolvedActiveMemSpaceId = activeMemSpace?.id || activeMemSpace?._id || null;
  const createSpace = async (name, icon = "📁") => {
    try {
      const response = await memspacesAPI.create({
        name,
        icon,
        description: `Custom memory space for ${name}`,
        tags: [name]
      });
      await loadSpaces();
      if (response && response._id) {
        setActiveMemSpaceId(response._id);
        return response._id;
      }
      return null;
    } catch (err) {
      console.error("Failed to create space in DB", err);
      // Local fallback for safety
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
    }
  };

  const deleteSpace = async (id) => {
    try {
      await memspacesAPI.delete(id);
      const updatedSpaces = await memspacesAPI.list();
      setMemSpaces(updatedSpaces);
      
      if (activeMemSpaceId === id) {
        const fallbackId = updatedSpaces.length > 0 ? (updatedSpaces[0].id || updatedSpaces[0]._id) : null;
        setActiveMemSpaceId(fallbackId);
      }
    } catch (err) {
      console.error("Failed to delete space in DB", err);
      setMemSpaces((prev) => prev.filter((space) => space.id !== id && space._id !== id));
      if (activeMemSpaceId === id) {
        const remaining = memSpaces.filter((space) => space.id !== id && space._id !== id);
        setActiveMemSpaceId(remaining.length > 0 ? (remaining[0].id || remaining[0]._id) : null);
      }
    }
  };

  const renameSpace = async (id, newName) => {
    try {
      await memspacesAPI.update(id, { name: newName, tags: [newName] });
      const updatedSpaces = await memspacesAPI.list();
      setMemSpaces(updatedSpaces);
    } catch (err) {
      console.error("Failed to rename space in DB", err);
      setMemSpaces((prev) =>
        prev.map((space) =>
          space.id === id || space._id === id
            ? { ...space, name: newName, tags: [newName] }
            : space
        )
      );
    }
  };

  const mergeSpaces = async (sourceId, targetId) => {
    if (sourceId === targetId) return 0;
    
    let updatedCount = 0;
    try {
      // Fetch all memories and update their space IDs
      const memories = await memoriesAPI.list(activeMemSpaceId);
      const matchedMemories = memories.filter(m => m.memSpaceId === sourceId);
      
      for (const m of matchedMemories) {
        await memoriesAPI.update(m._id, { memSpaceId: targetId });
        updatedCount++;
      }
      
      // Delete source space
      await memspacesAPI.delete(sourceId);
      
      await loadSpaces();
      
      if (activeMemSpaceId === sourceId) {
        setActiveMemSpaceId(targetId);
      }
    } catch (err) {
      console.error("Failed to merge spaces in DB", err);
    }
    
    return updatedCount;
  };

  // Helper function to check if a memory belongs to the active space based on memSpaceId
  const filterMemory = (memory) => {
    if (!activeMemSpaceId) return true; // If no space selected, show all
    return memory.memSpaceId === activeMemSpaceId;
  };

  return (
    <MemSpaceContext.Provider
      value={{
        memSpaces,
        activeMemSpace,
        activeMemSpaceId,
        resolvedActiveMemSpaceId,
        setActiveMemSpaceId,
        createSpace,
        deleteSpace,
        renameSpace,
        mergeSpaces,
        filterMemory,
        loadSpaces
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
