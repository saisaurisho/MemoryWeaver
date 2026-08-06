import { useState, useEffect } from "react";
import Sidebar from "./Sidebar";
import PageHeader from "./PageHeader";
import SearchModal from "../common/SearchModal";
import AddMemoryModal from "../common/AddMemoryModal";
import Toast from "../common/Toast";

function AppLayout({ children, title, subtitle, onAddMemory }) {
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [toast, setToast] = useState(null);

  // Keyboard shortcut ⌘K or Ctrl+K for search
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsSearchOpen(prev => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleMemoryAdded = (newMemory) => {
    if (onAddMemory) onAddMemory(newMemory);
    setToast({ message: `Memory "${newMemory.title}" created successfully!`, type: "success" });
  };

  return (
    <div className="dashboard-layout">
      <Sidebar />

      <main className="dashboard-main">
        <PageHeader
          title={title}
          subtitle={subtitle}
          onOpenSearch={() => setIsSearchOpen(true)}
          onOpenAddModal={() => setIsAddModalOpen(true)}
        />

        <div className="layout-content-wrapper">
          {children}
        </div>
      </main>

      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
      />

      <AddMemoryModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAdd={handleMemoryAdded}
      />

      <Toast
        message={toast?.message}
        type={toast?.type}
        onClose={() => setToast(null)}
      />
    </div>
  );
}

export default AppLayout;
