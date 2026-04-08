// Left sidebar with brand user nav links and sign out
import { Link, useLocation } from "react-router-dom";
import { useAuth, ROLE_LABELS } from "@/context/AuthContext";
import "./Sidebar.css";

interface NavItem {
  to: string;
  label: string;
  icon: string;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" },
  { to: "/policies", label: "Policies", icon: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" },
  { to: "/customers", label: "Customers", icon: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" },
  { to: "/leads", label: "Lead Management", icon: "M18 20V10M12 20V4M6 20v-6" },
  { to: "/claims", label: "Claims", icon: "m21.73 18-8-14a2 2 0 0 0-3.46 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" },
  { to: "/quotations", label: "Quotations", icon: "M9 11l3 3L22 4" },
  { to: "/predictive-modeling", label: "Predictive Modeling", icon: "M22 12h-4l-3 9L9 3l-3 9H2" },
  { to: "/finance", label: "Finance", icon: "M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" },
  { to: "/policy-payments", label: "Policy Payments", icon: "M9 5H7a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2" },
  { to: "/agents", label: "Agents", icon: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" },
  { to: "/analytics", label: "RTA Analytics", icon: "M18 20V10M12 20V4M6 20v-6" },
  { to: "/chatbot", label: "AI Assistant", icon: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" },
];

export default function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const location = useLocation();
  const { user, logout } = useAuth();

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="sidebar-brand-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
        </div>
        <div className="sidebar-brand-text">
          <span className="sidebar-brand-title">EthioInsure</span>
          <span className="sidebar-brand-sub">Management System</span>
        </div>
      </div>

      {user && (
        <div className={`sidebar-user role-${user.role || "customer"}`}>
          <div className="sidebar-avatar">
            {(user.role === "admin" ? "Admin" : user.full_name).charAt(0)}
          </div>
          <div className="sidebar-user-info">
            <span className="sidebar-user-name">{user.role === "admin" ? "Admin" : user.full_name}</span>
            <span className="sidebar-user-role">
              {ROLE_LABELS[user.role] || user.role}
            </span>
          </div>
        </div>
      )}

      <nav className="sidebar-nav">
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={`sidebar-link${location.pathname === item.to ? " active" : ""}`}
            onClick={onNavigate}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d={item.icon} />
              {item.to === "/customers" && (
                <circle cx="12" cy="7" r="4" />
              )}
              {item.to === "/agents" && (
                <circle cx="9" cy="7" r="4" />
              )}
            </svg>
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>

      <div className="sidebar-footer">
        <button className="sidebar-logout" onClick={logout}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
}
