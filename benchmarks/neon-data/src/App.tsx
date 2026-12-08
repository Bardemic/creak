import { useCallback, useEffect, useState } from 'react';
import {
  Database,
  GitBranch,
  LayoutDashboard,
  Settings,
  Terminal,
} from 'lucide-react';
import type {
  AlertThresholds,
  ApiKeyItem,
  DataIncident,
  NavPage,
  Pipeline,
  QueryRecord,
  TimeRange,
  ToastMessage,
  UserPreferences,
  WarehouseCluster,
  WarehouseConnection,
  WorkspaceId,
} from './types';
import {
  CATALOG_TABLES,
  DEFAULT_PREFERENCES,
  DEFAULT_THRESHOLDS,
  INITIAL_API_KEYS,
  INITIAL_CLUSTERS,
  INITIAL_CONNECTIONS,
  INITIAL_INCIDENTS,
  INITIAL_PIPELINES,
  INITIAL_QUERIES,
} from './data/mockData';
import { useTheme } from './hooks/useTheme';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { CommandPalette } from './components/layout/CommandPalette';
import { ToastContainer } from './components/ui/Toast';
import { OverviewPage } from './pages/OverviewPage';
import { PipelinesPage } from './pages/PipelinesPage';
import { CatalogPage } from './pages/CatalogPage';
import { QueryMonitorPage } from './pages/QueryMonitorPage';
import { SettingsPage } from './pages/SettingsPage';
import { generateApiSecret } from './utils/format';

const SYNTHETIC_QUERIES: Array<{
  sql: string;
  warehouse: string;
  tier: QueryRecord['tier'];
  user: string;
  clientApp: string;
  bytesMb: number;
  execMs: number;
  rows: number;
}> = [
  {
    sql: `SELECT plan_tier, COUNT(DISTINCT account_id) AS accounts, SUM(mrr_usd) AS mrr\nFROM mart.revenue_daily_rollup\nWHERE revenue_date = CURRENT_DATE - 1\nGROUP BY 1;`,
    warehouse: 'WH_BI_REPORTING_M',
    tier: 'Medium',
    user: 'svc_looker_bi',
    clientApp: 'Looker 25.4',
    bytesMb: 112.4,
    execMs: 342,
    rows: 3,
  },
  {
    sql: `SELECT account_id, churn_score_prob\nFROM ml_features.churn_propensity_v3\nWHERE churn_score_prob > 0.80\nORDER BY churn_score_prob DESC\nLIMIT 100;`,
    warehouse: 'WH_ANALYTICS_XL',
    tier: 'X-Large',
    user: 'kenji.sato@stratadata.io',
    clientApp: 'Python Connector 3.12',
    bytesMb: 540.8,
    execMs: 924,
    rows: 100,
  },
  {
    sql: `SELECT DATE_TRUNC('hour', event_timestamp) AS hr, COUNT(*) AS events\nFROM raw.clickstream_events\nWHERE event_timestamp >= CURRENT_TIMESTAMP - INTERVAL '2 hours'\nGROUP BY 1\nORDER BY 1 DESC;`,
    warehouse: 'WH_ANALYTICS_XL',
    tier: 'X-Large',
    user: 'arjun.patel@stratadata.io',
    clientApp: 'Strata SQL Studio',
    bytesMb: 2_410.0,
    execMs: 2_180,
    rows: 2,
  },
];

export function App() {
  const { theme, setTheme, toggleTheme } = useTheme();
  const [activePage, setActivePage] = useState<NavPage>('overview');
  const [workspace, setWorkspace] = useState<WorkspaceId>('prod-us-east-1');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  // Core Interactive Domain State
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [timeRange, setTimeRange] = useState<TimeRange>(DEFAULT_PREFERENCES.defaultTimeRange);
  const [clusters, setClusters] = useState<WarehouseCluster[]>(INITIAL_CLUSTERS);
  const [incidents, setIncidents] = useState<DataIncident[]>(INITIAL_INCIDENTS);
  const [pipelines, setPipelines] = useState<Pipeline[]>(INITIAL_PIPELINES);
  const [queries, setQueries] = useState<QueryRecord[]>(INITIAL_QUERIES);
  const [connections, setConnections] = useState<WarehouseConnection[]>(INITIAL_CONNECTIONS);
  const [thresholds, setThresholds] = useState<AlertThresholds>(DEFAULT_THRESHOLDS);
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>(INITIAL_API_KEYS);

  // Cross-page inspection & modal state
  const [selectedPipelineId, setSelectedPipelineId] = useState<string | null>(null);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [newPipelineModalOpen, setNewPipelineModalOpen] = useState(false);
  const [triggerSyncModalOpen, setTriggerSyncModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback(
    (
      title: string,
      description?: string,
      variant: ToastMessage['variant'] = 'default'
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Global Cmd/Ctrl + K Shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Simulated Live Query Pulse when on Query Monitor
  const handleSimulateNewQuery = useCallback(() => {
    const pick = SYNTHETIC_QUERIES[Math.floor(Math.random() * SYNTHETIC_QUERIES.length)];
    const hex = Math.random().toString(16).slice(2, 10);
    const jitter = 0.85 + Math.random() * 0.3;
    const execMs = Math.round(pick.execMs * jitter);
    const nextRecord: QueryRecord = {
      id: `qry_019b${hex}`,
      status: 'succeeded',
      sql: pick.sql,
      executionMs: execMs,
      bytesScannedMb: Number((pick.bytesMb * jitter).toFixed(1)),
      rowsReturned: pick.rows,
      warehouse: pick.warehouse,
      tier: pick.tier,
      user: pick.user,
      clientApp: pick.clientApp,
      startedAt: 'Just now',
      credits: Number(((execMs / 3_600_000) * 8).toFixed(4)),
      partitionsScanned: Math.max(4, Math.round(24 * jitter)),
      partitionsTotal: 640,
      cacheHitPct: Math.round(55 + Math.random() * 35),
      breakdown: {
        compileMs: Math.round(execMs * 0.1),
        queueMs: Math.round(execMs * 0.04),
        ioMs: Math.round(execMs * 0.34),
        computeMs: Math.round(execMs * 0.46),
        transferMs: Math.round(execMs * 0.06),
      },
    };
    setQueries((prev) => [nextRecord, ...prev.slice(0, 19)]);
  }, []);

  useEffect(() => {
    if (activePage !== 'queries' || !preferences.liveQueryPulse) return;
    const timer = window.setInterval(() => {
      handleSimulateNewQuery();
    }, 9000);
    return () => window.clearInterval(timer);
  }, [activePage, preferences.liveQueryPulse, handleSimulateNewQuery]);

  // Handlers
  const handleWorkspaceChange = (ws: WorkspaceId) => {
    setWorkspace(ws);
    notify('Workspace switched', `Active context: ${ws}`, 'default');
  };

  const handleToggleCluster = (clusterId: string) => {
    setClusters((prev) =>
      prev.map((c) => {
        if (c.id !== clusterId) return c;
        if (c.state === 'suspended') {
          notify('Cluster resumed', `${c.name} is warming up (${c.tier})`, 'success');
          return {
            ...c,
            state: 'running',
            nodesActive: 1,
            utilizationPct: 24,
            activeQueries: 2,
          };
        }
        notify('Cluster suspended', `${c.name} compute credits paused`, 'warning');
        return {
          ...c,
          state: 'suspended',
          nodesActive: 0,
          utilizationPct: 0,
          activeQueries: 0,
          queuedQueries: 0,
        };
      })
    );
  };

  const handleUpdateIncident = (
    incidentId: string,
    nextStatus: 'acknowledged' | 'resolved'
  ) => {
    setIncidents((prev) =>
      prev.map((inc) => (inc.id === incidentId ? { ...inc, status: nextStatus } : inc))
    );
    notify(
      nextStatus === 'resolved' ? 'Incident resolved' : 'Incident acknowledged',
      `${incidentId} marked as ${nextStatus}`,
      'success'
    );
  };

  const handleJumpToAsset = (assetName: string, assetType: 'table' | 'pipeline') => {
    if (assetType === 'table') {
      const match = CATALOG_TABLES.find(
        (t) => `${t.schema}.${t.name}`.toLowerCase() === assetName.toLowerCase()
      );
      setActivePage('catalog');
      if (match) setSelectedTableId(match.id);
    } else {
      const match = pipelines.find(
        (p) => p.name.toLowerCase() === assetName.toLowerCase()
      );
      setActivePage('pipelines');
      if (match) setSelectedPipelineId(match.id);
    }
  };

  const handleTriggerSync = (
    pipelineIds: string[],
    mode: 'Incremental' | 'Full Refresh' | 'Backfill 7d'
  ) => {
    const runSuffix = Math.random().toString(16).slice(2, 8);
    const nowTime = new Date().toTimeString().slice(0, 8) + '.104';

    setPipelines((prev) =>
      prev.map((p) => {
        if (!pipelineIds.includes(p.id)) return p;
        return {
          ...p,
          status: 'running',
          lastRunAt: 'Running (just now)',
          lastRunId: `run_${runSuffix}`,
          stages: p.stages.map((st, idx) => ({
            ...st,
            status: idx === 0 ? 'running' : 'pending',
          })),
          logs: [
            ...p.logs,
            {
              timestamp: nowTime,
              level: 'INFO',
              stage: 'Orchestrator',
              message: `Manual ${mode} sync dispatched (run_${runSuffix}) on ${p.warehouse}.`,
            },
          ],
        };
      })
    );

    notify(
      `Dispatched ${pipelineIds.length} pipeline sync${pipelineIds.length > 1 ? 's' : ''}`,
      `Strategy: ${mode}`,
      'default'
    );

    // Simulate completion after 3.2s
    window.setTimeout(() => {
      const doneTime = new Date().toTimeString().slice(0, 8) + '.842';
      setPipelines((prev) =>
        prev.map((p) => {
          if (!pipelineIds.includes(p.id)) return p;
          const addedRows = Math.round(18_000 + Math.random() * 95_000);
          return {
            ...p,
            status: 'succeeded',
            lastRunAt: 'Just now',
            rowsProcessed: p.rowsProcessed + addedRows,
            durationSec: Math.max(42, Math.round(p.durationSec * 0.92)),
            stages: p.stages.map((st) => ({
              ...st,
              status: 'succeeded',
            })),
            logs: [
              ...p.logs,
              {
                timestamp: doneTime,
                level: 'INFO',
                stage: 'Post-Load Assertions',
                message: `Sync run_${runSuffix} completed cleanly (+${addedRows.toLocaleString()} rows merged).`,
              },
            ],
          };
        })
      );
      notify(
        'Pipeline sync completed',
        `${pipelineIds.length} pipeline${pipelineIds.length > 1 ? 's' : ''} finished with 0 errors`,
        'success'
      );
    }, 3200);
  };

  const handleCreatePipeline = (
    draft: Omit<
      Pipeline,
      | 'id'
      | 'lastRunAt'
      | 'lastRunId'
      | 'durationSec'
      | 'rowsProcessed'
      | 'bytesProcessedMb'
      | 'creditsUsed'
      | 'stages'
      | 'logs'
    >
  ) => {
    const id = `pipe-${Date.now()}`;
    const runId = `run_${Math.random().toString(16).slice(2, 10)}`;
    const ts = new Date().toTimeString().slice(0, 8) + '.012';
    const created: Pipeline = {
      ...draft,
      id,
      lastRunAt: 'Running (initializing)',
      lastRunId: runId,
      durationSec: 28,
      rowsProcessed: 124_500,
      bytesProcessedMb: 192.0,
      creditsUsed: 0.18,
      stages: [
        { id: 's1', name: 'Connector Handshake', status: 'succeeded', durationSec: 8, offsetSec: 0, detail: `Connected to ${draft.source}` },
        { id: 's2', name: 'Initial Snapshot Load', status: 'running', durationSec: 20, offsetSec: 8, detail: `Writing to ${draft.destination}` },
        { id: 's3', name: 'Schema Assertions', status: 'pending', durationSec: 0, offsetSec: 28, detail: 'Queued' },
      ],
      logs: [
        { timestamp: ts, level: 'INFO', stage: 'Connector Handshake', message: `Registered pipeline ${draft.name} (${draft.engine}).` },
        { timestamp: ts, level: 'INFO', stage: 'Initial Snapshot Load', message: `Dispatching initial sync on ${draft.warehouse}...` },
      ],
    };
    setPipelines((prev) => [created, ...prev]);
    setSelectedPipelineId(id);
    notify('Pipeline created', `${draft.name} scheduled (${draft.schedule})`, 'success');

    window.setTimeout(() => {
      setPipelines((prev) =>
        prev.map((p) =>
          p.id === id
            ? {
                ...p,
                status: 'succeeded',
                lastRunAt: 'Just now',
                stages: p.stages.map((s) => ({ ...s, status: 'succeeded' })),
                logs: [
                  ...p.logs,
                  {
                    timestamp: new Date().toTimeString().slice(0, 8) + '.490',
                    level: 'INFO',
                    stage: 'Schema Assertions',
                    message: 'Initial snapshot verified and lineage published.',
                  },
                ],
              }
            : p
        )
      );
    }, 3000);
  };

  const handleCancelQuery = (queryId: string) => {
    setQueries((prev) =>
      prev.map((q) =>
        q.id === queryId
          ? {
              ...q,
              status: 'failed',
              errorMessage: 'Query cancelled by user (Maya Lin) via StrataData Query Monitor.',
            }
          : q
      )
    );
    notify('Query cancelled', `Terminated ${queryId}`, 'warning');
  };

  const handleTestConnection = (id: string) => {
    const newLatency = Math.round(22 + Math.random() * 48);
    setConnections((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              status: 'connected',
              latencyMs: newLatency,
              lastTested: 'Just now',
            }
          : c
      )
    );
    notify('Connection healthy', `Round-trip latency ${newLatency} ms`, 'success');
  };

  const handleAddConnection = (
    draft: Omit<
      WarehouseConnection,
      'id' | 'status' | 'latencyMs' | 'lastTested' | 'tablesSynced'
    >
  ) => {
    const next: WarehouseConnection = {
      ...draft,
      id: `conn-${Date.now()}`,
      status: 'connected',
      latencyMs: Math.round(30 + Math.random() * 45),
      lastTested: 'Just now',
      tablesSynced: 142,
    };
    setConnections((prev) => [next, ...prev]);
    notify('Connection added', `${next.name} synced 142 tables`, 'success');
  };

  const handleSaveThresholds = (next: AlertThresholds) => {
    setThresholds(next);
    notify('Alert thresholds saved', 'Updated workspace observability guardrails', 'success');
  };

  const handleRegenerateKey = (id: string, nextSecret: string) => {
    const prefix = `${nextSecret.slice(0, 12)}...${nextSecret.slice(-4)}`;
    setApiKeys((prev) =>
      prev.map((k) =>
        k.id === id
          ? { ...k, secret: nextSecret, prefix, lastUsed: 'Never (just rotated)' }
          : k
      )
    );
    notify('API key regenerated', 'Old token invalidated immediately', 'warning');
  };

  const handleRevokeKey = (id: string) => {
    setApiKeys((prev) =>
      prev.map((k) => (k.id === id ? { ...k, status: 'revoked' } : k))
    );
    notify('API key revoked', 'Requests with this token will now be rejected', 'warning');
  };

  const handleCreateKey = (name: string, scope: ApiKeyItem['scope']) => {
    const secret = generateApiSecret();
    const prefix = `${secret.slice(0, 12)}...${secret.slice(-4)}`;
    const created: ApiKeyItem = {
      id: `key-${Date.now()}`,
      name,
      prefix,
      secret,
      scope,
      createdAt: new Date().toISOString().slice(0, 10),
      lastUsed: 'Never',
      status: 'active',
    };
    setApiKeys((prev) => [created, ...prev]);
    notify('API key created', `${name} (${scope}) ready to use`, 'success');
  };

  const handleUpdatePreferences = (next: UserPreferences) => {
    setPreferences(next);
    if (next.defaultTimeRange !== preferences.defaultTimeRange) {
      setTimeRange(next.defaultTimeRange);
    }
    notify('Preferences updated', undefined, 'success');
  };

  const openIncidentCount = incidents.filter((i) => i.status !== 'resolved').length;
  const failingPipelinesCount = pipelines.filter(
    (p) => p.status === 'failed' || p.status === 'warning'
  ).length;
  const runningQueriesCount = queries.filter(
    (q) => q.status === 'running' || q.status === 'queued'
  ).length;

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar & Mobile Drawer */}
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        workspace={workspace}
        onWorkspaceChange={handleWorkspaceChange}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        counts={{
          activeIncidents: openIncidentCount,
          failingPipelines: failingPipelinesCount,
          catalogTables: CATALOG_TABLES.length,
          runningQueries: runningQueriesCount,
        }}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activePage={activePage}
          theme={theme}
          onToggleTheme={toggleTheme}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenCommandPalette={() => setCommandOpen(true)}
          openIncidentCount={openIncidentCount}
          onClickIncidents={() => {
            setActivePage('overview');
            window.setTimeout(() => {
              document
                .getElementById('incidents-panel')
                ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 60);
          }}
        />

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5 sm:py-6 pb-20 lg:pb-8">
          {activePage === 'overview' && (
            <OverviewPage
              timeRange={timeRange}
              onTimeRangeChange={setTimeRange}
              clusters={clusters}
              onToggleCluster={handleToggleCluster}
              incidents={incidents}
              onUpdateIncidentStatus={handleUpdateIncident}
              onJumpToAsset={handleJumpToAsset}
              onGoToQueries={() => setActivePage('queries')}
            />
          )}

          {activePage === 'pipelines' && (
            <PipelinesPage
              pipelines={pipelines}
              selectedPipelineId={selectedPipelineId}
              onSelectPipeline={setSelectedPipelineId}
              onTriggerSync={handleTriggerSync}
              onCreatePipeline={handleCreatePipeline}
              compactTables={preferences.compactTables}
              newModalOpen={newPipelineModalOpen}
              onSetNewModalOpen={setNewPipelineModalOpen}
              syncModalOpen={triggerSyncModalOpen}
              onSetSyncModalOpen={setTriggerSyncModalOpen}
              onNotify={notify}
            />
          )}

          {activePage === 'catalog' && (
            <CatalogPage
              tables={CATALOG_TABLES}
              selectedTableId={selectedTableId}
              onSelectTable={setSelectedTableId}
              sqlFontSize={preferences.sqlFontSize}
              compactTables={preferences.compactTables}
              onNotify={notify}
            />
          )}

          {activePage === 'queries' && (
            <QueryMonitorPage
              queries={queries}
              onCancelQuery={handleCancelQuery}
              onSimulateNewQuery={() => {
                handleSimulateNewQuery();
                notify('Telemetry refreshed', 'Fetched latest warehouse queries');
              }}
              livePulse={preferences.liveQueryPulse}
              onToggleLivePulse={() =>
                setPreferences((prev) => ({
                  ...prev,
                  liveQueryPulse: !prev.liveQueryPulse,
                }))
              }
              sqlFontSize={preferences.sqlFontSize}
              compactTables={preferences.compactTables}
              onNotify={notify}
            />
          )}

          {activePage === 'settings' && (
            <SettingsPage
              connections={connections}
              onTestConnection={handleTestConnection}
              onAddConnection={handleAddConnection}
              thresholds={thresholds}
              onSaveThresholds={handleSaveThresholds}
              apiKeys={apiKeys}
              onRegenerateKey={handleRegenerateKey}
              onRevokeKey={handleRevokeKey}
              onCreateKey={handleCreateKey}
              preferences={preferences}
              onUpdatePreferences={handleUpdatePreferences}
              theme={theme}
              onSetTheme={setTheme}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0c121e]/95 backdrop-blur-md grid grid-cols-5"
      >
        {(
          [
            { id: 'overview', label: 'Overview', icon: LayoutDashboard },
            { id: 'pipelines', label: 'Pipelines', icon: GitBranch },
            { id: 'catalog', label: 'Catalog', icon: Database },
            { id: 'queries', label: 'Queries', icon: Terminal },
            { id: 'settings', label: 'Settings', icon: Settings },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActivePage(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                active
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Global Command Palette (Cmd+K / Ctrl+K) */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        pipelines={pipelines}
        tables={CATALOG_TABLES}
        theme={theme}
        onNavigate={setActivePage}
        onInspectPipeline={(id) => {
          setActivePage('pipelines');
          setSelectedPipelineId(id);
        }}
        onInspectTable={(id) => {
          setActivePage('catalog');
          setSelectedTableId(id);
        }}
        onToggleTheme={toggleTheme}
        onOpenNewPipeline={() => {
          setActivePage('pipelines');
          setNewPipelineModalOpen(true);
        }}
        onOpenTriggerSync={() => {
          setActivePage('pipelines');
          setTriggerSyncModalOpen(true);
        }}
      />

      {/* Floating Toasts */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
