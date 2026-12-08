import { useEffect, useId, useState, type ReactNode } from 'react';
import { ROUTES, type RouteId } from '../lib/route';
import { useTheme } from '../state/ThemeContext';
import { NavIcon } from './icons';

const NAV_LABELS: Record<RouteId, string> = {
  overview: 'Overview',
  monitors: 'Monitors',
  incidents: 'Incidents',
  settings: 'Settings',
};

function NavList({ active, onNavigate }: { active: RouteId; onNavigate?: () => void }) {
  return (
    <ul className="nav-list">
      {ROUTES.map((id) => (
        <li key={id}>
          <a
            href={`#/${id}`}
            className={`nav-link ${active === id ? 'nav-link-active' : ''}`}
            aria-current={active === id ? 'page' : undefined}
            onClick={onNavigate}
          >
            <NavIcon id={id} />
            <span>{NAV_LABELS[id]}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20">
          <path d="M3 12h4l2-6 4 12 2-6h6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="brand-name">PulseCheck</span>
    </div>
  );
}

export function AppShell({ route, children }: { route: RouteId; children: ReactNode }) {
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();

  useEffect(() => {
    setMenuOpen(false);
  }, [route]);

  useEffect(() => {
    if (!menuOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <div className="shell">
      <a className="skip-link" href="#main-content">Skip to content</a>

      <aside className="sidebar" aria-label="Primary">
        <Brand />
        <NavList active={route} />
        <div className="sidebar-footer">
          <span className="live-dot" aria-hidden="true" />
          <span>Monitoring active across 7 regions</span>
        </div>
      </aside>

      {menuOpen && (
        <div className="mobile-overlay" onMouseDown={(e) => e.target === e.currentTarget && setMenuOpen(false)}>
          <div className="mobile-nav" role="dialog" aria-modal="true" aria-label="Site navigation" id={menuId}>
            <div className="mobile-nav-header">
              <Brand />
              <button type="button" className="icon-button" aria-label="Close navigation" onClick={() => setMenuOpen(false)}>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <nav aria-label="Mobile">
              <NavList active={route} onNavigate={() => setMenuOpen(false)} />
            </nav>
          </div>
        </div>
      )}

      <div className="main">
        <header className="topbar">
          <button
            type="button"
            className="icon-button menu-button"
            aria-label="Open navigation"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => setMenuOpen(true)}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
          <div className="topbar-brand-mobile">
            <Brand />
          </div>
          <div className="topbar-spacer" />
          <button
            type="button"
            className="theme-toggle"
            aria-pressed={theme === 'dark'}
            onClick={toggleTheme}
          >
            <span aria-hidden="true">{theme === 'dark' ? '☾' : '☀'}</span>
            <span>{theme === 'dark' ? 'Dark mode' : 'Light mode'}</span>
          </button>
        </header>

        <main id="main-content" className="content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
