import { useRef } from 'react';
import { Icon, useDialog, type IconName } from './ui';

export type Route = 'overview' | 'monitors' | 'incidents' | 'settings';

interface NavItem {
  route: Route;
  label: string;
  icon: IconName;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { route: 'overview', label: 'Overview', icon: 'overview' },
  { route: 'monitors', label: 'Monitors', icon: 'monitors' },
  { route: 'incidents', label: 'Incidents', icon: 'incidents' },
  { route: 'settings', label: 'Settings', icon: 'settings' },
];

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true">
        <Icon name="overview" size={18} />
      </span>
      <span className="brand-name">PulseCheck</span>
    </div>
  );
}

interface SidebarProps {
  route: Route;
  open: boolean;
  activeIncidents: number;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigate: () => void;
  onClose: () => void;
}

export function Sidebar({
  route,
  open,
  activeIncidents,
  theme,
  onToggleTheme,
  onNavigate,
  onClose,
}: SidebarProps) {
  const ref = useRef<HTMLElement>(null);
  useDialog(open, onClose, ref);

  const nextTheme = theme === 'dark' ? 'light' : 'dark';

  return (
    <aside id="sidebar" ref={ref} className={`sidebar${open ? ' is-open' : ''}`} aria-label="Primary">
      <div className="sidebar-top">
        <Brand />
        <button type="button" className="icon-btn mobile-only" onClick={onClose} aria-label="Close navigation">
          <Icon name="close" />
        </button>
      </div>

      <nav aria-label="Main">
        <ul className="nav-list">
          {NAV_ITEMS.map((item) => (
            <li key={item.route}>
              <a
                href={`#/${item.route}`}
                className="nav-link"
                aria-current={route === item.route ? 'page' : undefined}
                onClick={onNavigate}
              >
                <Icon name={item.icon} />
                <span>{item.label}</span>
                {item.route === 'incidents' && activeIncidents > 0 && (
                  <span className="count-pill" aria-label={`${activeIncidents} active`}>
                    {activeIncidents}
                  </span>
                )}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="sidebar-footer">
        <div className="workspace">
          <span className="avatar" aria-hidden="true">AP</span>
          <div>
            <strong>Acme Platform</strong>
            <span className="muted small">Production · 13 endpoints</span>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-outline btn-block"
          onClick={onToggleTheme}
          aria-label={`Switch to ${nextTheme} theme`}
        >
          <Icon name={nextTheme === 'dark' ? 'moon' : 'sun'} />
          {nextTheme === 'dark' ? 'Dark theme' : 'Light theme'}
        </button>
      </div>
    </aside>
  );
}
