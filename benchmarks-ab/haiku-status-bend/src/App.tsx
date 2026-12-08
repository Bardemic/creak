import { AppShell } from './components/AppShell';
import { useRoute } from './lib/route';
import { Incidents } from './views/Incidents';
import { Monitors } from './views/Monitors';
import { Overview } from './views/Overview';
import { Settings } from './views/Settings';

export function App() {
  const route = useRoute();

  return (
    <AppShell route={route}>
      {route === 'overview' && <Overview />}
      {route === 'monitors' && <Monitors />}
      {route === 'incidents' && <Incidents />}
      {route === 'settings' && <Settings />}
    </AppShell>
  );
}
