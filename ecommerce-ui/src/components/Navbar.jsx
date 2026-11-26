import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";

const USERS = [1, 2, 3, 4, 5];

export default function Navbar({ userId, onUserChange }) {
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userPickerRef = useRef(null);
  const location = useLocation();

  const isDashboardActive =
    location.pathname === "/" || location.pathname.startsWith("/products");

  const isOrdersActive = location.pathname.startsWith("/orders");

  useEffect(() => {
    if (!isUserMenuOpen) return undefined;

    function handlePointerDown(event) {
      if (!userPickerRef.current?.contains(event.target)) {
        setIsUserMenuOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setIsUserMenuOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isUserMenuOpen]);

  return (
    <header className="navbar-wrapper">
      <nav className="navbar" aria-label="Main Navigation">
        {/* Brand */}
        <Link className="brand" to="/" aria-label="SellPilot Home">
          <span className="brand-logo" aria-hidden="true">
            <svg
              width="26"
              height="26"
              viewBox="0 0 32 32"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M16 3C16 3 24 10.5 24 18.5C24 22.9183 20.4183 26.5 16 26.5C11.5817 26.5 8 22.9183 8 18.5C8 10.5 16 3 16 3Z"
                fill="#ff6b00"
              />
              <circle cx="16" cy="18" r="4.5" fill="#ffa756" />
            </svg>
          </span>
          <span className="brand-name">WarungPakDep .id</span>
        </Link>

        {/* Center Nav items */}
        <div className="nav-menu">
          <Link
            to="/"
            className={`nav-item ${isDashboardActive ? "is-active" : ""}`}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="14" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
            </svg>
            <span>Dashboard</span>
          </Link>

          <Link to="/orders" className={`nav-item ${isOrdersActive ? "is-active" : ""}`}>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m7.5 4.27 9 5.15M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
              <path d="m3.3 7 8.7 5 8.7-5M12 22V12" />
              <path d="m9 14 2 2 4-4" />
            </svg>
            <span>My Orders</span>
          </Link>

          <Link to="/" className="nav-item">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
            <span>Wishlist</span>
          </Link>

          <Link to="/" className="nav-item">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            <span>Settings</span>
          </Link>
        </div>

        {/* Right actions */}
        <div className="nav-actions">
          <button
            type="button"
            className="round-icon-btn has-badge"
            aria-label="Notifications"
            title="Notifications"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            <span className="badge-dot" />
          </button>

          <button
            type="button"
            className="round-icon-btn"
            aria-label="Wishlist"
            title="Wishlist"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
          </button>

          {/* User Profile Avatar with dropdown selector */}
          <div className="user-profile-picker" ref={userPickerRef}>
            <button
              type="button"
              className="avatar-btn"
              aria-label={`User profile User ${userId}`}
              aria-haspopup="menu"
              aria-expanded={isUserMenuOpen}
              onClick={() => setIsUserMenuOpen((open) => !open)}
            >
              <img
                src="https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120&auto=format&fit=crop&q=80"
                alt={`User ${userId}`}
                className="avatar-image"
              />
            </button>

            {isUserMenuOpen && (
              <div
                className="user-menu-dropdown"
                role="menu"
                aria-label="Select user"
              >
                <div className="user-menu-header">
                  <small>Signed in as</small>
                  <strong>User {userId}</strong>
                </div>
                <div className="user-menu-divider" />
                {USERS.map((id) => (
                  <button
                    className={`user-menu-item ${userId === id ? "is-selected" : ""}`}
                    key={id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={userId === id}
                    onClick={() => {
                      onUserChange(id);
                      setIsUserMenuOpen(false);
                    }}
                  >
                    <span>User {id}</span>
                    {userId === id && (
                      <span className="check-mark" aria-hidden="true">
                        ✓
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </nav>
    </header>
  );
}
