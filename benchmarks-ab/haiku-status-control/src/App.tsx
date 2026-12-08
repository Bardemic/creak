import { useEffect, useMemo, useState } from 'react';
import { Brand, NAV_ITEMS, Sidebar, type Route } from './components/Sidebar';
import { Icon } from './components/ui';
import { StoreProvider, useStore } from './state/store';
import { IncidentsView } from './views/IncidentsView';
import { MonitorsView } from './views/MonitorsView';
import { OverviewView } from './views/OverviewView';
import { SettingsView } from './views/SettingsView';

type Theme = 'light' | 'dark';
const THEME_KEY = 'pulsecheck-theme';

function readInitialTheme(): Theme {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Storage can be blocked. Fall through to the system preference.
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function parseRoute(hash: string): Route {
  const name = hash.replace(/^#\/?/, '');
  return NAV_ITEMS.some((item) => item.route === name) ? (name as Route) : 'overview';
}

function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));

  useEffect(() => {
    const onHashChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return route;
}

function Shell() {
  const { state } = useStore();
  const route = useHashRoute();
  const [theme, setTheme] = useState<Theme>(readInitialTheme);
  const [navOpen, setNavOpen] = useState(false);

  const activeIncidents = useMemo(
    () => state.incidents.filter((incident) => incident.status !== 'resolved').length,
    [state.incidents],
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Storage can be blocked. The theme still applies for this visit.
    }
  }, [theme]);

  useEffect(() => {
    const label = NAV_ITEMS.find((item) => item.route === route)?.label ?? 'Overview';
    document.title = `${label} · PulseCheck`;
  }, [route]);

  const nextTheme: Theme = theme === 'dark' ? 'light' : 'dark';
  const toggleTheme = () => setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
  const closeNav = () => setNavOpen(false);

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <header className="topbar">
        <button
          type="button"
          className="icon-btn"
          aria-expanded={navOpen}
          aria-controls="sidebar"
          aria-label={navOpen ? 'Close navigation' : 'Open navigation'}
          onClick={() => setNavOpen((open) => !open)}
        >
          <Icon name={navOpen ? 'close' : 'menu'} />
        </button>
        <Brand />
        <button
          type="button"
          className="icon-btn"
          onClick={toggleTheme}
          aria-label={`Switch to ${nextTheme} theme`}
        >
          <Icon name={nextTheme === 'dark' ? 'moon' : 'sun'} />
        </button>
      </header>

      <Sidebar
        route={route}
        open={navOpen}
        activeIncidents={activeIncidents}
        theme={theme}
        onToggleTheme={toggleTheme}
        onNavigate={closeNav}
        onClose={closeNav}
      />

      {navOpen && <button type="button" className="scrim" aria-label="Close navigation" onClick={closeNav} />}

      <main id="main" className="main" tabIndex={-1}>
        {route === 'overview' && <OverviewView />}
        {route === 'monitors' && <MonitorsView />}
        {route === 'incidents' && <IncidentsView />}
        {route === 'settings' && <SettingsView />}
      </main>
    </div>
  );
}

export function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
