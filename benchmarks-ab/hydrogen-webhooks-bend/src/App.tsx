import { useEffect, useState, useCallback } from 'react';
import { AppShell } from './components/AppShell';
import { EndpointsView } from './components/EndpointsView';
import { DeliveriesView } from './components/DeliveriesView';
import { EventCatalogView } from './components/EventCatalogView';
import { SettingsView } from './components/SettingsView';
import { ToastContainer } from './components/ToastContainer';
import {
  EVENT_CATALOG,
  INITIAL_API_KEYS,
  INITIAL_DELIVERIES,
  INITIAL_ENDPOINTS,
  INITIAL_SETTINGS,
} from './data/seed';
import type {
  ApiKey,
  DeliveryAttempt,
  GatewaySettings,
  NavView,
  Theme,
  ToastItem,
  WebhookEndpoint,
} from './types';

function generateDemoSecret(): string {
  const chars = '0123456789abcdef';
  let suffix = '';
  for (let i = 0; i < 32; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `demo_sig_${suffix}`;
}

export function App() {
  const [activeView, setActiveView] = useState<NavView>('endpoints');
  const [theme, setTheme] = useState<Theme>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('hookforge-theme');
      if (saved === 'light' || saved === 'dark') return saved;
    }
    return 'dark';
  });

  const [endpoints, setEndpoints] = useState<WebhookEndpoint[]>(INITIAL_ENDPOINTS);
  const [deliveries, setDeliveries] = useState<DeliveryAttempt[]>(INITIAL_DELIVERIES);
  const [settings, setSettings] = useState<GatewaySettings>(INITIAL_SETTINGS);
  const [apiKeys, setApiKeys] = useState<ApiKey[]>(INITIAL_API_KEYS);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('hookforge-theme', theme);
  }, [theme]);

  const notify = useCallback(
    (title: string, description?: string, tone: ToastItem['tone'] = 'success') => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, description, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleToggleEndpoint = (id: string) => {
    setEndpoints((prev) =>
      prev.map((ep) => {
        if (ep.id !== id) return ep;
        const nextEnabled = !ep.enabled;
        notify(
          nextEnabled ? 'Endpoint enabled' : 'Endpoint disabled',
          ep.name,
          nextEnabled ? 'success' : 'info'
        );
        return {
          ...ep,
          enabled: nextEnabled,
          status: nextEnabled ? (ep.deliveryRate < 95 ? 'degraded' : 'active') : 'disabled',
        };
      })
    );
  };

  const handleCreateEndpoint = (
    input: Omit<
      WebhookEndpoint,
      | 'id'
      | 'createdAt'
      | 'lastTriggeredAt'
      | 'deliveryRate'
      | 'deliveries24h'
      | 'avgLatencyMs'
      | 'secret'
      | 'status'
    >
  ) => {
    const created: WebhookEndpoint = {
      ...input,
      id: `ep_${Date.now().toString(36)}`,
      status: input.enabled ? 'active' : 'disabled',
      deliveryRate: 100.0,
      deliveries24h: 0,
      avgLatencyMs: 95,
      secret: generateDemoSecret(),
      createdAt: new Date().toISOString(),
      lastTriggeredAt: 'Just created',
    };
    setEndpoints((prev) => [created, ...prev]);
    notify('Webhook endpoint created', `${created.name} is ready to receive events`, 'success');
  };

  const handleReplayDelivery = (delivery: DeliveryAttempt): DeliveryAttempt => {
    const newId = `dlv_${Math.floor(90500 + Math.random() * 9000)}`;
    const replayed: DeliveryAttempt = {
      ...delivery,
      id: newId,
      httpStatus: 200,
      durationMs: Math.floor(75 + Math.random() * 85),
      timestamp: 'Just now (UTC)',
      attempt: 1,
      replayedFromId: delivery.id,
      requestHeaders: {
        ...delivery.requestHeaders,
        'X-HookForge-Delivery': newId,
        'X-HookForge-Replay': 'true',
      },
      responseBody: '{"ok":true,"replayed":true,"status":"accepted"}',
    };
    setDeliveries((prev) => [replayed, ...prev]);
    notify('Delivery replayed', `${delivery.eventType} → 200 OK (${newId})`, 'success');
    return replayed;
  };

  const handleToggleRevokeKey = (id: string) => {
    setApiKeys((prev) =>
      prev.map((key) => {
        if (key.id !== id) return key;
        const nextRevoked = !key.revoked;
        notify(
          nextRevoked ? 'API key revoked' : 'API key restored',
          key.name,
          nextRevoked ? 'warning' : 'success'
        );
        return { ...key, revoked: nextRevoked };
      })
    );
  };

  return (
    <>
      <AppShell
        activeView={activeView}
        onNavigate={setActiveView}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        counts={{
          endpoints: endpoints.length,
          deliveries: deliveries.length,
          catalog: EVENT_CATALOG.length,
        }}
      >
        {activeView === 'endpoints' && (
          <EndpointsView
            endpoints={endpoints}
            eventCatalog={EVENT_CATALOG}
            onToggleEndpoint={handleToggleEndpoint}
            onCreateEndpoint={handleCreateEndpoint}
            onNotify={notify}
          />
        )}
        {activeView === 'deliveries' && (
          <DeliveriesView
            deliveries={deliveries}
            endpoints={endpoints}
            onReplayDelivery={handleReplayDelivery}
            onNotify={notify}
          />
        )}
        {activeView === 'catalog' && (
          <EventCatalogView events={EVENT_CATALOG} onNotify={notify} />
        )}
        {activeView === 'settings' && (
          <SettingsView
            settings={settings}
            apiKeys={apiKeys}
            onSaveSettings={setSettings}
            onToggleRevokeKey={handleToggleRevokeKey}
            onNotify={notify}
          />
        )}
      </AppShell>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default App;
