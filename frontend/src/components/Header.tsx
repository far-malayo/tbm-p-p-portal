import React, { useState, useEffect, useRef } from 'react';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { useNavigate, useLocation } from 'react-router-dom';
import logo from '../assets/logo.png';
import repositoryvector from '../assets/repository.svg';
import emailvector from '../assets/email.svg';
import lockvector from '../assets/lock.svg';
import { logout } from '../api/auth';
import ThemeToggle from './ThemeToggle';

const NAV_ITEMS = [
  {
    label: 'Repository',
    title: 'Access Authorization Repository',
    icon: <img src={repositoryvector} alt="Repository" />,
    key: 'repository',
    path: '/repository'
  },
  {
    label: 'Department Manager Email',
    title: 'Department Manager Emails',
    icon: <img src={emailvector} alt="Department Manager Email" />,
    key: 'manager-email',
    path: '/managers'
  },
  {
    label: 'Admin Account Management',
    title: 'Admin Account Management',
    icon: <img src={lockvector} alt="Admin Account" />,
    key: 'admin-account',
    path: '/accounts'
  },
  {
      label: 'Audit Logs',
      title: 'System Audit Logs',
      icon: <span style={{ fontSize: '14px' }}>📋</span>,
      key: 'audit-logs',
      path: '/audit-logs'
  },
];

interface HeaderProps {
  activePage?: string;
  /** When true, the burger menu, sidebar nav, and logout are shown (admin mode). */
  isAdminMode?: boolean;
}

const Header: React.FC<HeaderProps> = ({ activePage, isAdminMode = false }) => {
  const [sidebarOpen, setSidebarOpen]             = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [loggingOut, setLoggingOut]               = useState(false);
  const [userRole, setUserRole]                   = useState<string | null>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const navigate   = useNavigate();
  const location   = useLocation();

  const visibleNavItems = NAV_ITEMS.filter(item => item.key !== 'audit-logs' || userRole === 'superadmin');

  const currentTitle =
    visibleNavItems.find(item => item.key === activePage)?.title ??
    'Access Authorization Form';

  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setUserRole(data?.role || null))
      .catch(() => setUserRole(null));
  }, []);

  useEffect(() => {
    const currentPath = location.pathname;
    if (
      currentPath.startsWith('/repository') ||
      currentPath.startsWith('/managers') ||
      currentPath.startsWith('/accounts')
    ) {
      localStorage.setItem('adminLastRoute', currentPath);
    }
  }, [location.pathname]);

  // Close sidebar on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (sidebarRef.current && !sidebarRef.current.contains(e.target as Node)) {
        setSidebarOpen(false);
      }
    };
    if (sidebarOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [sidebarOpen]);

  // Close sidebar whenever admin mode is turned off
  useEffect(() => {
    if (!isAdminMode) setSidebarOpen(false);
  }, [isAdminMode]);

  const requestLogout = () => {
    setSidebarOpen(false);
    setShowLogoutConfirm(true);
  };

  const cancelLogout = () => setShowLogoutConfirm(false);

  const confirmLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      // Cookie will be cleared by the backend; proceed regardless
    } finally {
      setShowLogoutConfirm(false);
      setLoggingOut(false);
      localStorage.removeItem('adminLastRoute');
      toast.success('Logged out successfully');
      navigate('/misadmin');
    }
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500&family=Cormorant+Garamond:ital@1&display=swap');

        .hdr-root * { box-sizing: border-box; }

        .hdr-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          height: 120px;
          padding: 0 28px;
          background: #f8f8f8;
          border-bottom: 1px solid rgba(184,150,62,0.3);
          position: relative;
          z-index: 100;
        }

        .hdr-logo { height: 100px; width: auto; object-fit: contain; }

        .hdr-title-block {
          position: absolute;
          left: 50%; transform: translateX(-50%);
          text-align: center;
          pointer-events: none;
        }
        .hdr-eyebrow {
          font-family: 'Cormorant Garamond', serif;
          font-style: italic;
          font-size: 11px; letter-spacing: 3px;
          color: rgba(184,150,62,0.55);
          margin: 0 0 4px;
        }
        .hdr-title {
          font-family: 'Cinzel', serif;
          font-size: clamp(13px, 1.6vw, 20px);
          font-weight: 500; letter-spacing: 5px;
          color: #b8963e; margin: 0;
          white-space: nowrap;
          transition: opacity 0.3s ease;
        }
        .hdr-rule {
          display: block; height: 1px;
          margin: 5px auto 0; width: 80%;
          background: linear-gradient(90deg, transparent, rgba(184,150,62,0.5), transparent);
        }

        /* Burger — only rendered in admin mode, but always reserves space via a spacer */
        .hdr-spacer {
          width: 48px;
          flex-shrink: 0;
        }

        .hdr-burger {
          width: 48px; height: 48px;
          background: #b8963e;
          border: none; border-radius: 4px;
          cursor: pointer;
          display: flex; flex-direction: column;
          align-items: center; justify-content: center;
          gap: 5px; padding: 13px;
          flex-shrink: 0;
          transition: background 0.2s, transform 0.15s;
          z-index: 101;
        }
        .hdr-burger:hover { background: #d4a94a; transform: scale(1.05); }
        .hdr-burger-line {
          display: block; width: 22px; height: 2px;
          background: #f8f8f8; border-radius: 2px;
          transition: transform 0.3s, opacity 0.25s, width 0.25s;
          transform-origin: center;
        }
        .hdr-burger.is-open .hdr-burger-line:nth-child(1) { transform: translateY(7px) rotate(45deg); }
        .hdr-burger.is-open .hdr-burger-line:nth-child(2) { opacity: 0; width: 0; }
        .hdr-burger.is-open .hdr-burger-line:nth-child(3) { transform: translateY(-7px) rotate(-45deg); }

        .hdr-overlay {
          position: fixed; inset: 0;
          z-index: 150;
          pointer-events: none;
          transition: background 0.35s;
        }
        .hdr-overlay.is-open {
          background-color: rgba(0,0,0,0.25);
          backdrop-filter: blur(6px);
          -webkit-backdrop-filter: blur(6px);
          pointer-events: all;
        }

        .hdr-sidebar {
          position: fixed; top: 0; right: 0;
          width: 270px; height: 100dvh;
          background: #f8f8f8;
          border-left: 1px solid rgba(184,150,62,0.2);
          z-index: 200;
          transform: translateX(100%);
          transition: transform 0.38s cubic-bezier(0.4,0,0.2,1);
          display: flex; flex-direction: column;
        }
        .hdr-sidebar.is-open { transform: translateX(0); }

        .hdr-sb-head {
          padding: 32px 24px 20px;
          border-bottom: 1px solid rgba(184,150,62,0.12);
          background: linear-gradient(180deg, rgba(184,150,62,0.07) 0%, transparent 100%);
        }
        .hdr-sb-eyebrow {
          font-family: 'Cinzel', serif;
          font-size: 9px; letter-spacing: 4px;
          color: rgba(184,150,62,0.45);
          text-transform: uppercase; margin: 0 0 4px;
        }
        .hdr-sb-title {
          font-family: 'Cinzel', serif;
          font-size: 15px; font-weight: 500;
          letter-spacing: 2px; color: #b8963e; margin: 0;
        }

        .hdr-sb-nav { flex: 1; padding: 12px 0; overflow-y: auto; }

        .hdr-sb-item {
          display: flex; align-items: center; gap: 14px;
          width: 100%; padding: 15px 24px;
          background: none; border: none;
          cursor: pointer; text-align: left;
          position: relative;
          transition: background 0.2s;
        }
        .hdr-sb-item::before {
          content: '';
          position: absolute; left: 0; top: 50%;
          transform: translateY(-50%) scaleY(0);
          width: 3px; height: 55%;
          background: #b8963e; border-radius: 0 2px 2px 0;
          transition: transform 0.2s;
        }
        .hdr-sb-item:hover { background: rgba(184,150,62,0.06); }
        .hdr-sb-item:hover::before { transform: translateY(-50%) scaleY(1); }
        .hdr-sb-item:hover .hdr-sb-label { color: #d4a94a; }
        .hdr-sb-item.is-active { background: rgba(184,150,62,0.1); }
        .hdr-sb-item.is-active::before { transform: translateY(-50%) scaleY(1); background: #b8963e; }
        .hdr-sb-item.is-active .hdr-sb-label { color: #d4a94a; font-weight: 500; }
        .hdr-sb-item.is-active .hdr-sb-icon { opacity: 1; }

        .hdr-sb-icon { font-size: 15px; opacity: 0.65; flex-shrink: 0; transition: opacity 0.2s; }
        .hdr-sb-icon img { width: 16px; height: 16px; object-fit: contain; }
        .hdr-sb-label {
          font-family: 'Josefin Sans', serif;
          font-size: 11px; letter-spacing: 1.5px;
          color: rgba(200,178,118,0.8);
          text-transform: uppercase;
          transition: color 0.2s;
        }

        .hdr-sb-actions {
          padding: 12px 24px;
          border-top: 1px solid rgba(184,150,62,0.1);
          display: flex; justify-content: center;
        }
        .hdr-logout-btn {
          width: 100%; border: none;
          background-color: #b8963e; color: #fff;
          font-family: 'Josefin Sans', serif;
          text-transform: uppercase; letter-spacing: 1px;
          border-radius: 8px; padding: 10px 12px;
          font-size: 12px; font-weight: 600;
          cursor: pointer;
          transition: background-color 0.2s, transform 0.15s;
        }
        .hdr-logout-btn:hover { background-color: #d4a94a; transform: translateY(-1px); }
        .hdr-logout-btn:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }

        .hdr-sb-footer { padding: 18px 24px; border-top: 1px solid rgba(184,150,62,0.1); }
        .hdr-sb-footer-text {
          font-family: 'Cormorant Garamond', serif;
          font-style: italic; font-size: 11px;
          color: rgba(184,150,62,0.28);
          text-align: center; margin: 0;
        }

        .hdr-confirm-overlay {
          position: fixed; inset: 0;
          background: rgba(0,0,0,0.45);
          backdrop-filter: blur(5px);
          display: flex; align-items: center; justify-content: center;
          z-index: 400;
        }
        .hdr-confirm-modal {
          background: #fdfdf7; border: 2px solid #b8963e;
          border-radius: 10px; width: min(480px, 92%);
          padding: 24px; text-align: center;
          box-shadow: 0 10px 35px rgba(0,0,0,0.25);
        }
        .hdr-confirm-modal h3 {
          margin: 0 0 10px;
          font-family: 'Cinzel', serif;
          font-size: 1.2rem; color: #2f2f2f;
        }
        .hdr-confirm-modal p {
          margin: 0 0 20px; color: #555;
          font-size: 0.92rem; line-height: 1.5;
        }
        .hdr-confirm-actions { display: flex; justify-content: center; gap: 10px; flex-wrap: wrap; }
        .hdr-confirm-yes, .hdr-confirm-no {
          border: none; border-radius: 6px;
          padding: 9px 20px; cursor: pointer;
          font-size: 0.9rem; font-weight: 600;
          transition: background 0.2s;
        }
        .hdr-confirm-yes { background: #b8963e; color: #fff; }
        .hdr-confirm-yes:hover { background: #967327; }
        .hdr-confirm-yes:disabled { opacity: 0.6; cursor: not-allowed; }
        .hdr-confirm-no { background: #f0f0f0; color: #333; }
        .hdr-confirm-no:hover { background: #ddd; }
        .hdr-confirm-no:disabled { opacity: 0.6; cursor: not-allowed; }

        @media (max-width: 1024px) {
          .hdr-bar { height: 100px; padding: 0 20px; }
          .hdr-logo { height: 80px; }
          .hdr-title { letter-spacing: 3px; }
          .hdr-sidebar { width: 240px; }
        }
        @media (max-width: 768px) {
          .hdr-bar { height: 80px; padding: 0 16px; }
          .hdr-logo { height: 60px; }
          .hdr-title-block { position: static; transform: none; text-align: center; flex: 1; margin: 0 10px; }
          .hdr-title { font-size: 12px; letter-spacing: 2px; white-space: normal; }
          .hdr-rule { width: 60%; }
          .hdr-burger { width: 42px; height: 42px; padding: 10px; }
          .hdr-spacer { width: 42px; }
          .hdr-sidebar { width: 220px; }
        }
        @media (max-width: 480px) {
          .hdr-bar { height: auto; flex-direction: row; align-items: center; padding: 10px 12px; }
          .hdr-logo { height: 50px; }
          .hdr-title { font-size: 11px; letter-spacing: 1.5px; }
          .hdr-burger { width: 38px; height: 38px; }
          .hdr-spacer { width: 38px; }
          .hdr-burger-line { width: 18px; }
          .hdr-sidebar { width: 85%; max-width: 260px; }
          .hdr-sb-item { padding: 14px 18px; }
          .hdr-sb-label { font-size: 10px; }
        }
      `}</style>

      <div className="hdr-root">
        <header className="hdr-bar">
          <img src={logo} alt="The Bellevue Manila" className="hdr-logo" />

          <div className="hdr-title-block">
            <p className="hdr-eyebrow">The Bellevue Manila</p>
            <h1 className="hdr-title">{currentTitle}</h1>
            <span className="hdr-rule" />
          </div>

          <div className="hdr-actions">
            <ThemeToggle className="theme-toggle--header" />
            {isAdminMode ? (
              <button
                className={`hdr-burger${sidebarOpen ? ' is-open' : ''}`}
                onClick={() => setSidebarOpen(prev => !prev)}
                aria-label="Toggle navigation menu"
                aria-expanded={sidebarOpen}
              >
                <span className="hdr-burger-line" />
                <span className="hdr-burger-line" />
                <span className="hdr-burger-line" />
              </button>
            ) : (
              <div className="hdr-spacer" aria-hidden="true" />
            )}
          </div>
        </header>

        {/* Overlay & sidebar — only rendered in admin mode */}
        {isAdminMode && (
          <>
            <div
              className={`hdr-overlay${sidebarOpen ? ' is-open' : ''}`}
              onClick={() => setSidebarOpen(false)}
              aria-hidden="true"
            />

            <aside
              ref={sidebarRef}
              className={`hdr-sidebar${sidebarOpen ? ' is-open' : ''}`}
              aria-label="Navigation menu"
            >
              <div className="hdr-sb-head">
                <p className="hdr-sb-eyebrow">Navigation</p>
                <p className="hdr-sb-title">Menu</p>
              </div>

              <nav className="hdr-sb-nav">
                {visibleNavItems.map(item => (
                  <button
                    key={item.key}
                    className={`hdr-sb-item${activePage === item.key ? ' is-active' : ''}`}
                    onClick={() => {
                      navigate(item.path);
                      setSidebarOpen(false);
                    }}
                  >
                    <span className="hdr-sb-icon">{item.icon}</span>
                    <span className="hdr-sb-label">{item.label}</span>
                  </button>
                ))}
              </nav>

              <div className="hdr-sb-actions">
                <button
                  className="hdr-logout-btn"
                  onClick={requestLogout}
                  disabled={loggingOut}
                >
                  {loggingOut ? 'Logging out...' : 'Logout'}
                </button>
              </div>

              <div className="hdr-sb-footer">
                <p className="hdr-sb-footer-text">The Bellevue Manila © 2026</p>
              </div>
            </aside>
          </>
        )}

        {showLogoutConfirm && (
          <div className="hdr-confirm-overlay" onClick={cancelLogout}>
            <div className="hdr-confirm-modal" onClick={e => e.stopPropagation()}>
              <h3>Confirm Logout</h3>
              <p>Are you sure you want to log out? You will need to sign in again to access the admin panel.</p>
              <div className="hdr-confirm-actions">
                <button
                  className="hdr-confirm-yes"
                  onClick={confirmLogout}
                  disabled={loggingOut}
                >
                  {loggingOut ? 'Logging out...' : 'Yes, Logout'}
                </button>
                <button
                  className="hdr-confirm-no"
                  onClick={cancelLogout}
                  disabled={loggingOut}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default Header;