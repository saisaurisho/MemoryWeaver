/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect } from "react";
import { DEFAULT_MEM_SPACES } from "../data/memSpacesData";
import { memspacesAPI, memoriesAPI } from "../services/api";

const MemSpaceContext = createContext();

export function MemSpaceProvider({ children }) {
  const [memSpaces, setMemSpaces] = useState(DEFAULT_MEM_SPACES);
  const [activeMemSpaceId, setActiveMemSpaceId] = useState(() => {
    const stored = localStorage.getItem("active_mem_space_id");
    return stored || "personal";
  });

  const loadSpaces = async () => {
    try {
      const token = localStorage.getItem("token");
      if (token) {
        const data = await memspacesAPI.list();
        if (data && data.length > 0) {
          // Normalize id/_id so lookups never fail silently
          const normalized = data.map((space) => ({
            ...space,
            id: space.id || space._id,
          }));
          setMemSpaces(normalized);

          const activeExists = normalized.some(
            (space) => space.id === activeMemSpaceId
          );
          if (!activeExists) {
            const fallbackId = normalized[0].id || "personal";
            if (fallbackId !== activeMemSpaceId) {
              setActiveMemSpaceId(fallbackId);
            }
          }
        } else {
          setMemSpaces(DEFAULT_MEM_SPACES);
        }
      } else {
        setMemSpaces(DEFAULT_MEM_SPACES);
      }
    } catch (err) {
      console.error("Failed to load spaces from DB", err);
      setMemSpaces(DEFAULT_MEM_SPACES);
    }
  };

  // Run once on mount only — do NOT depend on activeMemSpaceId here,
  // otherwise a fallback setActiveMemSpaceId() inside loadSpaces()
  // re-triggers this effect and creates a fetch loop.
  useEffect(() => {
    loadSpaces();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    localStorage.setItem("active_mem_space_id", activeMemSpaceId);
  }, [activeMemSpaceId]);

  const activeMemSpace =
    memSpaces.find(
      (space) => space.id === activeMemSpaceId || space._id === activeMemSpaceId
    ) || memSpaces[0];

  const resolvedActiveMemSpaceId = activeMemSpace?.id || activeMemSpace?._id || "personal";

  const createSpace = async (name, icon = "📁") => {
    try {
      const response = await memspacesAPI.create({
        name,
        icon,
        description: `Custom memory space for ${name}`,
        tags: [name],
      });
      await loadSpaces();
      if (response && response._id) {
        setActiveMemSpaceId(response._id);
        return response._id;
      }
      return null;
    } catch (err) {
      console.error("Failed to create space in DB", err);
      const id = name.toLowerCase().replace(/\s+/g, "-") + `-${Date.now()}`;
      const newSpace = {
        id,
        name,
        description: `Custom memory space for ${name}`,
        icon,
        tags: [name],
      };
      setMemSpaces((prev) => [...prev, newSpace]);
      setActiveMemSpaceId(id);
      return id;
    }
  };

  const deleteSpace = async (id) => {
    if (DEFAULT_MEM_SPACES.some((s) => s.id === id)) return;
    try {
      await memspacesAPI.delete(id);
      await loadSpaces();
      if (activeMemSpaceId === id) {
        setActiveMemSpaceId("personal");
      }
    } catch (err) {
      console.error("Failed to delete space in DB", err);
      setMemSpaces((prev) => prev.filter((space) => space.id !== id && space._id !== id));
      if (activeMemSpaceId === id) {
        setActiveMemSpaceId("personal");
      }
    }
  };

  const renameSpace = async (id, newName) => {
    if (DEFAULT_MEM_SPACES.some((s) => s.id === id)) return;
    try {
      await memspacesAPI.update(id, { name: newName, tags: [newName] });
      await loadSpaces();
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
      const memories = await memoriesAPI.list();
      const matchedMemories = memories.filter((m) => m.memSpaceId === sourceId);

      for (const m of matchedMemories) {
        await memoriesAPI.update(m._id, { memSpaceId: targetId });
        updatedCount++;
      }

      if (!DEFAULT_MEM_SPACES.some((s) => s.id === sourceId)) {
        await memspacesAPI.delete(sourceId);
      }

      await loadSpaces();

      if (activeMemSpaceId === sourceId) {
        setActiveMemSpaceId(targetId);
      }
    } catch (err) {
      console.error("Failed to merge spaces in DB", err);
    }

    return updatedCount;
  };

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
        resolvedActiveMemSpaceId,
        setActiveMemSpaceId,
        createSpace,
        deleteSpace,
        renameSpace,
        mergeSpaces,
        filterMemory,
        loadSpaces,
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