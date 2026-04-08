// Shell layout with sidebar and main content plus mobile menu toggle
import { ReactNode, useState } from "react";
import Sidebar from "./Sidebar";
import "./AppLayout.css";

export default function AppLayout({ children }: { children: ReactNode }) {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  return (
    <div className={`app-layout${mobileSidebarOpen ? " sidebar-open" : ""}`}>
      <button
        type="button"
        className="app-mobile-menu-btn"
        onClick={() => setMobileSidebarOpen((o) => !o)}
        aria-label="Toggle menu"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          {mobileSidebarOpen ? (
            <path d="M18 6L6 18M6 6l12 12" />
          ) : (
            <path d="M3 12h18M3 6h18M3 18h18" />
          )}
        </svg>
      </button>
      {mobileSidebarOpen && (
        <div
          className="app-sidebar-backdrop"
          onClick={() => setMobileSidebarOpen(false)}
          aria-hidden
        />
      )}
      <Sidebar onNavigate={() => setMobileSidebarOpen(false)} />
      <main className="app-main">
        <div className="app-content">{children}</div>
      </main>
    </div>
  );
}
