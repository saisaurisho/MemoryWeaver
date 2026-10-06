import { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import Sidebar from "./Sidebar";
import PageHeader from "./PageHeader";
import SearchModal from "../common/SearchModal";
import AddMemoryModal from "../common/AddMemoryModal";
import { useToast } from "../../context/ToastContext";

function AppLayout({ children, title, subtitle, onAddMemory, className }) {
  const location = useLocation();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const { success } = useToast();

  // Specifically detect Ask MemoryWeaver route
  const isAskRoute =
    location.pathname.startsWith("/ask-memoryweaver") ||
    location.pathname.startsWith("/ask-memory-weaver") ||
    Boolean(className?.includes("is-ask-page"));

  // Keyboard shortcut ⌘K or Ctrl+K for search (active on all pages except Ask)
  useEffect(() => {
    if (isAskRoute) return;
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isAskRoute]);

  const handleMemoryAdded = (newMemory) => {
    if (onAddMemory) onAddMemory(newMemory);
    success(`Memory "${newMemory.title}" created successfully!`);
  };

  return (
    <div className={`dashboard-layout ${className || ""}`}>
      <Sidebar />

      <main className="dashboard-main">
        {/* Render global PageHeader for ALL routes EXCEPT Ask MemoryWeaver */}
        {!isAskRoute && (
          <PageHeader
            title={title}
            subtitle={subtitle}
            onOpenSearch={() => setIsSearchOpen(true)}
            onOpenAddModal={() => setIsAddModalOpen(true)}
          />
        )}

        <div className="layout-content-wrapper">
          {children}
        </div>
      </main>

      {!isAskRoute && (
        <>
          <SearchModal
            isOpen={isSearchOpen}
            onClose={() => setIsSearchOpen(false)}
          />

          <AddMemoryModal
            isOpen={isAddModalOpen}
            onClose={() => setIsAddModalOpen(false)}
            onAdd={handleMemoryAdded}
          />
        </>
      )}
    </div>
  );
}

export default AppLayout;
