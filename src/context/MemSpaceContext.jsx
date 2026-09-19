/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { memspacesAPI, memoriesAPI } from "../services/api";

// ─── Helpers ──────────────────────────────────────────────────────────────────

const STORAGE_KEY = "active_mem_space_id";

function readStoredId() {
  const stored = localStorage.getItem(STORAGE_KEY);
  // Guard against the string "null" / "undefined" written by previous bug
  if (!stored || stored === "null" || stored === "undefined") return null;
  return stored;
}

function writeStoredId(id) {
  if (id == null) {
    localStorage.removeItem(STORAGE_KEY);
  } else {
    localStorage.setItem(STORAGE_KEY, id);
  }
}

// ─── Context ──────────────────────────────────────────────────────────────────

const MemSpaceContext = createContext();

/**
 * Initialization states:
 *   "idle"     – provider just mounted, not started yet
 *   "loading"  – actively fetching memspaces from the API
 *   "ready"    – fetch succeeded (memSpaces may be empty if user has none)
 *   "error"    – fetch failed with a network/server error
 */

export function MemSpaceProvider({ children }) {
  const [memSpaces, setMemSpaces]               = useState([]);
  const [initState, setInitState]               = useState("idle");   // "idle" | "loading" | "ready" | "error"
  const [initError, setInitError]               = useState(null);
  const [activeMemSpaceId, _setActiveMemSpaceId] = useState(readStoredId);

  // Wrap the setter so it also persists to localStorage
  const setActiveMemSpaceId = useCallback((id) => {
    writeStoredId(id);
    _setActiveMemSpaceId(id);
  }, []);

  // Prevent concurrent / duplicate loads
  const loadingRef = useRef(false);

  // ─── Core load function ────────────────────────────────────────────────────
  const loadSpaces = useCallback(async () => {
    if (loadingRef.current) return; // already in flight
    loadingRef.current = true;

    const token = localStorage.getItem("token");
    if (!token) {
      // No token — user is not authenticated. Stay in "idle" state so the
      // ProtectedRoute can redirect to login before we ever show an error.
      loadingRef.current = false;
      setMemSpaces([]);
      setInitState("ready"); // "ready" with empty list = unauthenticated state
      return;
    }

    setInitState("loading");
    setInitError(null);

    try {
      const data = await memspacesAPI.list();

      // Normalize id/_id so downstream consumers never need to check both
      const normalized = (data || []).map((space) => ({
        ...space,
        id: space.id || space._id,
      }));

      setMemSpaces(normalized);

      // Resolve active MemSpace synchronously inside the same state batch
      if (normalized.length > 0) {
        const storedId   = readStoredId();
        const storedExists = storedId && normalized.some(
          (s) => s.id === storedId || s._id === storedId
        );
        if (!storedExists) {
          // Stored ID is stale or absent — pick the first space and persist it
          const fallbackId = normalized[0].id || normalized[0]._id;
          writeStoredId(fallbackId);
          _setActiveMemSpaceId(fallbackId);
        }
        // If storedId IS valid, the useState initializer already set it correctly.
      }

      setInitState("ready");
    } catch (err) {
      console.error("[MemSpaceContext] Failed to load spaces:", err);
      setInitError(err.message || "Failed to load memory spaces");
      setInitState("error");
      setMemSpaces([]);
    } finally {
      loadingRef.current = false;
    }
  }, []); // no deps — stable reference

  // ─── Mount: load spaces once on startup ───────────────────────────────────
  // We do NOT use setTimeout here — the effect fires synchronously after mount.
  // StrictMode will double-invoke in dev; loadingRef guards against that.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSpaces();
  }, [loadSpaces]);


  // ─── Derived state ─────────────────────────────────────────────────────────
  // Compute activeMemSpace inline (no extra useEffect needed).
  // Falls back to first space so we never leave activeMemSpace=null
  // when spaces are available.
  const activeMemSpace =
    memSpaces.find(
      (s) => s.id === activeMemSpaceId || s._id === activeMemSpaceId
    ) ||
    memSpaces[0] ||
    null;

  const resolvedActiveMemSpaceId =
    activeMemSpace?.id || activeMemSpace?._id || null;

  // isLoading is true while in "idle" or "loading" — consumers should not
  // render "no spaces" content during this time.
  const isLoading = initState === "idle" || initState === "loading";

  // ─── filterMemory (memoized to avoid spurious re-renders) ─────────────────
  const filterMemory = useCallback(
    (memory) => {
      if (!resolvedActiveMemSpaceId) return true;
      return memory.memSpaceId === resolvedActiveMemSpaceId;
    },
    [resolvedActiveMemSpaceId]
  );

  // ─── CRUD operations ───────────────────────────────────────────────────────
  const createSpace = useCallback(async (name, icon = "📁") => {
    try {
      const response = await memspacesAPI.create({
        name,
        icon,
        description: `Custom memory space for ${name}`,
        tags: [name],
      });
      await loadSpaces();
      const newId = response?._id || response?.id;
      if (newId) {
        setActiveMemSpaceId(newId);
        return newId;
      }
      return null;
    } catch (err) {
      console.error("[MemSpaceContext] Failed to create space:", err);
      // Optimistic local fallback
      const id = name.toLowerCase().replace(/\s+/g, "-") + `-${Date.now()}`;
      const newSpace = { id, name, description: `Custom memory space for ${name}`, icon, tags: [name] };
      setMemSpaces((prev) => [...prev, newSpace]);
      setActiveMemSpaceId(id);
      return id;
    }
  }, [loadSpaces, setActiveMemSpaceId]);

  const deleteSpace = useCallback(async (id) => {
    try {
      await memspacesAPI.delete(id);
      const updatedSpaces = await memspacesAPI.list();
      const normalized = (updatedSpaces || []).map((s) => ({ ...s, id: s.id || s._id }));
      setMemSpaces(normalized);
      if (activeMemSpaceId === id) {
        const fallbackId = normalized.length > 0 ? (normalized[0].id || normalized[0]._id) : null;
        setActiveMemSpaceId(fallbackId);
      }
    } catch (err) {
      console.error("[MemSpaceContext] Failed to delete space:", err);
      setMemSpaces((prev) => prev.filter((s) => s.id !== id && s._id !== id));
      if (activeMemSpaceId === id) {
        const remaining = memSpaces.filter((s) => s.id !== id && s._id !== id);
        setActiveMemSpaceId(remaining.length > 0 ? (remaining[0].id || remaining[0]._id) : null);
      }
    }
  }, [activeMemSpaceId, memSpaces, setActiveMemSpaceId]);

  const renameSpace = useCallback(async (id, newName) => {
    try {
      await memspacesAPI.update(id, { name: newName, tags: [newName] });
      const updatedSpaces = await memspacesAPI.list();
      const normalized = (updatedSpaces || []).map((s) => ({ ...s, id: s.id || s._id }));
      setMemSpaces(normalized);
    } catch (err) {
      console.error("[MemSpaceContext] Failed to rename space:", err);
      setMemSpaces((prev) =>
        prev.map((s) =>
          s.id === id || s._id === id ? { ...s, name: newName, tags: [newName] } : s
        )
      );
    }
  }, []);

  const mergeSpaces = useCallback(async (sourceId, targetId) => {
    if (sourceId === targetId) return 0;
    let updatedCount = 0;
    try {
      const memories = await memoriesAPI.list();
      const matched  = memories.filter((m) => m.memSpaceId === sourceId);
      for (const m of matched) {
        await memoriesAPI.update(m._id, { memSpaceId: targetId });
        updatedCount++;
      }
      await memspacesAPI.delete(sourceId);
      await loadSpaces();
      if (activeMemSpaceId === sourceId) setActiveMemSpaceId(targetId);
    } catch (err) {
      console.error("[MemSpaceContext] Failed to merge spaces:", err);
    }
    return updatedCount;
  }, [activeMemSpaceId, loadSpaces, setActiveMemSpaceId]);

  // ─── Context value (memoized) ─────────────────────────────────────────────
  const contextValue = useMemo(() => ({
    memSpaces,
    activeMemSpace,
    activeMemSpaceId: resolvedActiveMemSpaceId,
    resolvedActiveMemSpaceId,
    setActiveMemSpaceId,
    createSpace,
    deleteSpace,
    renameSpace,
    mergeSpaces,
    filterMemory,
    loadSpaces,
    isLoading,
    initState,   // "idle" | "loading" | "ready" | "error"
    initError,   // string | null
  }), [
    memSpaces,
    activeMemSpace,
    resolvedActiveMemSpaceId,
    setActiveMemSpaceId,
    createSpace,
    deleteSpace,
    renameSpace,
    mergeSpaces,
    filterMemory,
    loadSpaces,
    isLoading,
    initState,
    initError,
  ]);

  return (
    <MemSpaceContext.Provider value={contextValue}>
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