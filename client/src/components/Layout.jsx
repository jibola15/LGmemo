import { NavLink, useNavigate, useLocation } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../context/AuthContext";

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const composeActive = location.pathname === "/memos/compose" || location.pathname === "/memos/compose-news";
  const [composeOpen, setComposeOpen] = useState(composeActive);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <img src="/src/assets/Lagos-logo.png" alt="Lagos Logo" style={{ width: "100%", maxWidth: "120px", marginBottom: ".5rem", display: "block", margin: "0 auto .5rem" }} />
          LG<span>Memo</span>
        </div>

        <nav className="sidebar-nav">
          <NavLink
            to="/dashboard"
            className={({ isActive }) => (isActive ? "active" : "")}>
            📊 Dashboard
          </NavLink>
          <NavLink
            to="/memos/inbox"
            className={({ isActive }) => (isActive ? "active" : "")}>
            📥 Inbox
          </NavLink>
          <NavLink
            to="/memos/sent"
            className={({ isActive }) => (isActive ? "active" : "")}>
            📤 Sent
          </NavLink>
          <div
            onMouseEnter={() => setComposeOpen(true)}
            onMouseLeave={() => setComposeOpen(false)}>
            <div
              style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: ".55rem 1rem", borderRadius: "6px", fontSize: ".9rem",
                cursor: "default",
                background: composeActive ? "var(--sidebar-active-bg, #eff6ff)" : "none",
                color: composeActive ? "#2563eb" : "inherit",
                fontWeight: composeActive ? 600 : 400,
              }}>
              <span>✏️ Compose</span>
              <span style={{ fontSize: ".7rem", opacity: .6 }}>{composeOpen ? "▲" : "▼"}</span>
            </div>
            {composeOpen && (
              <div style={{ paddingLeft: "1rem" }}>
                <NavLink
                  to="/memos/compose"
                  className={({ isActive }) => (isActive ? "active" : "")}>
                  📝 Memo
                </NavLink>
                <NavLink
                  to="/memos/compose-news"
                  className={({ isActive }) => (isActive ? "active" : "")}>
                  📰 Newsletter
                </NavLink>
              </div>
            )}
          </div>

          {user?.role === "admin" && (
            <>
              <div className="sidebar-section">Admin</div>
              <NavLink
                to="/admin/users"
                className={({ isActive }) => (isActive ? "active" : "")}>
                👥 Manage Users
              </NavLink>
              <NavLink
                to="/admin/memos"
                className={({ isActive }) => (isActive ? "active" : "")}>
                📋 All Memos
              </NavLink>
            </>
          )}

          <div className="sidebar-section">Account</div>
          <NavLink
            to="/profile"
            className={({ isActive }) => (isActive ? "active" : "")}>
            👤 My Profile
          </NavLink>
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <strong>{user?.name}</strong>
            {user?.department}
          </div>
          <button
            className="btn btn-ghost btn-sm"
            style={{ marginTop: ".6rem", width: "100%" }}
            onClick={handleLogout}>
            🚪 Sign Out
          </button>
        </div>
      </aside>

      <main className="main-content">{children}</main>
    </div>
  );
}
