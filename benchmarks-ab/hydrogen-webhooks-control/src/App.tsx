import { useEffect, useMemo, useState } from 'react';
import { LayoutShell } from './components/LayoutShell';
import { DeliveriesView } from './components/views/DeliveriesView';
import { EndpointsView } from './components/views/EndpointsView';
import { EventCatalogView } from './components/views/EventCatalogView';
import { SettingsView } from './components/views/SettingsView';
import {
  EVENT_CATALOG,
  INITIAL_API_KEYS,
  INITIAL_DELIVERIES,
  INITIAL_ENDPOINTS,
  INITIAL_SETTINGS,
} from './data/seed';
import {
  ApiKeyRecord,
  GatewaySettings,
  NavTab,
  ThemeMode,
  WebhookDelivery,
  WebhookEndpoint,
} from './types/hookforge';

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  const stored = window.localStorage.getItem('hookforge-theme');
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('endpoints');
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [endpoints, setEndpoints] = useState<WebhookEndpoint[]>(INITIAL_ENDPOINTS);
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>(INITIAL_DELIVERIES);
  const [settings, setSettings] = useState<GatewaySettings>(INITIAL_SETTINGS);
  const [apiKeys, setApiKeys] = useState<ApiKeyRecord[]>(INITIAL_API_KEYS);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('hookforge-theme', theme);
  }, [theme]);

  const failedDeliveriesCount = useMemo(
    () => deliveries.filter((d) => d.httpStatus >= 400).length,
    [deliveries]
  );

  const handleToggleEndpoint = (id: string, enabled: boolean) => {
    setEndpoints((prev) =>
      prev.map((ep) => {
        if (ep.id !== id) return ep;
        return {
          ...ep,
          enabled,
          status: enabled ? (ep.deliveryRate < 95 ? 'degraded' : 'active') : 'disabled',
        };
      })
    );
  };

  const handleAddEndpoint = (endpoint: WebhookEndpoint) => {
    setEndpoints((prev) => [endpoint, ...prev]);
  };

  const handleReplayDelivery = (source: WebhookDelivery): WebhookDelivery => {
    const now = new Date().toISOString();
    const newId = `del_${Math.random().toString(36).slice(2, 8)}`;
    const replayed: WebhookDelivery = {
      ...source,
      id: newId,
      httpStatus: 200,
      durationMs: Math.floor(75 + Math.random() * 90),
      timestamp: now,
      attempt: source.attempt + 1,
      replayedFromId: source.id,
      requestHeaders: {
        ...source.requestHeaders,
        'X-HookForge-Delivery': newId,
        'X-HookForge-Replay': 'true',
        'X-HookForge-Signature': `t=${Math.floor(Date.now() / 1000)},v1=demo_sig_replayed_${newId}`,
      },
      responseBody: JSON.stringify(
        {
          ok: true,
          replayed: true,
          originalDeliveryId: source.id,
          receivedAt: now,
        },
        null,
        2
      ),
    };
    setDeliveries((prev) => [replayed, ...prev]);
    return replayed;
  };

  const handleRevokeKey = (id: string) => {
    setApiKeys((prev) =>
      prev.map((k) => (k.id === id ? { ...k, revoked: true } : k))
    );
  };

  const handleCreateKey = (key: ApiKeyRecord) => {
    setApiKeys((prev) => [key, ...prev]);
  };

  return (
    <LayoutShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      theme={theme}
      onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
      endpointCount={endpoints.length}
      failedDeliveriesCount={failedDeliveriesCount}
      catalogCount={EVENT_CATALOG.length}
    >
      {activeTab === 'endpoints' && (
        <EndpointsView
          endpoints={endpoints}
          onToggleEndpoint={handleToggleEndpoint}
          onAddEndpoint={handleAddEndpoint}
        />
      )}

      {activeTab === 'deliveries' && (
        <DeliveriesView
          deliveries={deliveries}
          onReplayDelivery={handleReplayDelivery}
        />
      )}

      {activeTab === 'catalog' && (
        <EventCatalogView events={EVENT_CATALOG} endpoints={endpoints} />
      )}

      {activeTab === 'settings' && (
        <SettingsView
          settings={settings}
          onUpdateSettings={setSettings}
          apiKeys={apiKeys}
          onRevokeKey={handleRevokeKey}
          onCreateKey={handleCreateKey}
        />
      )}
    </LayoutShell>
  );
}

export default App;
