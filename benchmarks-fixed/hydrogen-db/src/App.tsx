import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Database,
  HardDriveDownload,
  Menu,
  Moon,
  Plus,
  Server,
  Settings as SettingsIcon,
  Sun,
  X,
} from 'lucide-react';
import { BackupsView } from './components/BackupsView';
import { InspectClusterModal, ScaleClusterModal } from './components/ClusterModals';
import { ClustersView } from './components/ClustersView';
import { CreateClusterModal } from './components/CreateClusterModal';
import { QueryInsightsView } from './components/QueryInsightsView';
import { SettingsView } from './components/SettingsView';
import { ToastContainer } from './components/Toast';
import {
  INITIAL_CLUSTERS,
  INITIAL_SCHEDULES,
  INITIAL_SLOW_QUERIES,
  INITIAL_SNAPSHOTS,
  INITIAL_TEAM,
  INITIAL_WEBHOOK,
  MAINTENANCE_WINDOWS,
  TIER_OPTIONS,
} from './data/seed';
import {
  BackupSnapshot,
  Cluster,
  InstanceTier,
  SlowQuery,
  SnapshotSchedule,
  TabId,
  TeamMember,
  TeamRole,
  ToastMessage,
  WebhookSettings,
} from './types';

const NAV_ITEMS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'clusters', label: 'Clusters', icon: Server },
  { id: 'insights', label: 'Query Insights', icon: Activity },
  { id: 'backups', label: 'Backups', icon: HardDriveDownload },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

const VIEW_META: Record<TabId, { title: string; subtitle: string }> = {
  clusters: {
    title: 'Managed Postgres Clusters',
    subtitle: 'Monitor fleet throughput, replication health, and compute scaling across regions.',
  },
  insights: {
    title: 'Query Insights',
    subtitle: 'Analyze slow SQL statements, execution latency, and automated index recommendations.',
  },
  backups: {
    title: 'Backups & Point-in-Time Recovery',
    subtitle: 'Manage automated snapshot schedules, retention policies, and one-click restores.',
  },
  settings: {
    title: 'Console Settings',
    subtitle: 'Configure maintenance windows, webhook alerts, and team RBAC permissions.',
  },
};

export function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('vaultsql-theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  const [activeTab, setActiveTab] = useState<TabId>('clusters');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [clusters, setClusters] = useState<Cluster[]>(INITIAL_CLUSTERS);
  const [slowQueries, setSlowQueries] = useState<SlowQuery[]>(INITIAL_SLOW_QUERIES);
  const [schedules, setSchedules] = useState<SnapshotSchedule[]>(INITIAL_SCHEDULES);
  const [snapshots, setSnapshots] = useState<BackupSnapshot[]>(INITIAL_SNAPSHOTS);
  const [maintenanceWindow, setMaintenanceWindow] = useState<string>(MAINTENANCE_WINDOWS[0]);
  const [autoMinorUpgrade, setAutoMinorUpgrade] = useState<boolean>(true);
  const [webhook, setWebhook] = useState<WebhookSettings>(INITIAL_WEBHOOK);
  const [team, setTeam] = useState<TeamMember[]>(INITIAL_TEAM);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [inspectCluster, setInspectCluster] = useState<Cluster | null>(null);
  const [scaleCluster, setScaleCluster] = useState<Cluster | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('vaultsql-theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const handleCopy = useCallback(
    (text: string, label: string) => {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).catch(() => undefined);
      }
      pushToast({
        title: `${label} copied`,
        description: text,
        tone: 'info',
      });
    },
    [pushToast],
  );

  const handleCreateCluster = (newCluster: Cluster) => {
    setClusters((prev) => [newCluster, ...prev]);
    setActiveTab('clusters');
    pushToast({
      title: `Provisioning ${newCluster.name}`,
      description: `PG ${newCluster.version} in ${newCluster.region} (${newCluster.tier})`,
      tone: 'success',
    });
  };

  const handleScaleSave = (
    clusterId: string,
    tier: InstanceTier,
    storageTotalGb: number,
    replicas: number,
  ) => {
    const tierMeta = TIER_OPTIONS.find((t) => t.value === tier);
    setClusters((prev) =>
      prev.map((c) =>
        c.id === clusterId
          ? {
              ...c,
              tier,
              storageTotalGb,
              replicas,
              maxConnections: tierMeta?.maxConnections ?? c.maxConnections,
              status: 'Scaling',
            }
          : c,
      ),
    );
    const target = clusters.find((c) => c.id === clusterId);
    pushToast({
      title: `Scaling initiated for ${target?.name ?? 'cluster'}`,
      description: `${tier} · ${storageTotalGb} GB NVMe · ${replicas} replica${replicas === 1 ? '' : 's'}`,
      tone: 'info',
    });
  };

  const handleApplyQueryRecommendation = (queryId: string) => {
    setSlowQueries((prev) =>
      prev.map((q) =>
        q.id === queryId
          ? {
              ...q,
              avgLatencyMs: Number((q.avgLatencyMs * 0.14).toFixed(1)),
              p95LatencyMs: Number((q.p95LatencyMs * 0.16).toFixed(1)),
              rowsScannedAvg: Math.max(120, Math.round(q.rowsScannedAvg * 0.015)),
              indexHint: 'Optimal (Index Applied)',
              hintSeverity: 'optimal',
              applied: true,
            }
          : q,
      ),
    );
    pushToast({
      title: 'Concurrent index created',
      description: 'Execution plan refreshed; query latency reduced.',
      tone: 'success',
    });
  };

  const handleToggleSchedule = (scheduleId: string) => {
    setSchedules((prev) =>
      prev.map((s) => (s.id === scheduleId ? { ...s, enabled: !s.enabled } : s)),
    );
    const target = schedules.find((s) => s.id === scheduleId);
    if (target) {
      pushToast({
        title: `${target.name} ${target.enabled ? 'paused' : 'enabled'}`,
        tone: 'info',
      });
    }
  };

  const handleCreateSnapshot = (clusterId: string) => {
    const cluster = clusters.find((c) => c.id === clusterId);
    if (!cluster) return;
    const newSnap: BackupSnapshot = {
      id: `snp-${Math.floor(89440 + Math.random() * 500)}`,
      clusterId: cluster.id,
      clusterName: cluster.name,
      scheduleName: 'On-Demand Manual Snapshot',
      type: 'Manual',
      sizeGb: Number(cluster.storageUsedGb.toFixed(1)),
      timestamp: '2026-12-06 21:42 UTC',
      retentionDays: 30,
      status: 'Verified',
      region: cluster.region,
    };
    setSnapshots((prev) => [newSnap, ...prev]);
    pushToast({
      title: `Snapshot ${newSnap.id} created`,
      description: `${cluster.name} (${newSnap.sizeGb} GB)`,
      tone: 'success',
    });
  };

  const handleRestoreSnapshot = (snapshotId: string, mode: 'clone' | 'inplace') => {
    const snap = snapshots.find((s) => s.id === snapshotId);
    setSnapshots((prev) =>
      prev.map((s) => (s.id === snapshotId ? { ...s, status: 'Restoring' } : s)),
    );

    if (mode === 'clone' && snap) {
      const sourceCluster = clusters.find((c) => c.id === snap.clusterId) ?? clusters[0];
      if (sourceCluster) {
        const cloneName = `${sourceCluster.name}-restore`;
        const clonedCluster: Cluster = {
          ...sourceCluster,
          id: `cls-rst-${Date.now().toString().slice(-4)}`,
          name: cloneName,
          host: `pg-${cloneName}.${sourceCluster.region}.vaultsql.cloud`,
          status: 'Scaling',
          qps: 0,
          activeConnections: 4,
          createdAt: '2026-12-06',
        };
        setClusters((prev) => [clonedCluster, ...prev]);
      }
    }

    pushToast({
      title: `Restore started from ${snapshotId}`,
      description:
        mode === 'clone'
          ? 'Cloning into an isolated recovery cluster.'
          : 'Replaying WAL logs for in-place recovery.',
      tone: 'warning',
    });
  };

  const handleSaveMaintenance = (windowSlot: string, autoUpgrade: boolean) => {
    setMaintenanceWindow(windowSlot);
    setAutoMinorUpgrade(autoUpgrade);
    pushToast({
      title: 'Maintenance policy updated',
      description: windowSlot,
      tone: 'success',
    });
  };

  const handleSaveWebhook = (next: WebhookSettings) => {
    setWebhook(next);
    pushToast({
      title: 'Alert webhook saved',
      description: next.enabled ? next.url : 'Webhook deliveries paused',
      tone: 'success',
    });
  };

  const handleTestWebhook = () => {
    pushToast({
      title: 'Test webhook delivered',
      description: 'POST 200 OK received from endpoint in 38ms.',
      tone: 'success',
    });
  };

  const handleUpdateRole = (memberId: string, role: TeamRole) => {
    setTeam((prev) => prev.map((m) => (m.id === memberId ? { ...m, role } : m)));
    pushToast({
      title: 'Member role updated',
      description: `Assigned ${role} permissions.`,
      tone: 'info',
    });
  };

  const handleInviteMember = (name: string, email: string, role: TeamRole) => {
    const newMember: TeamMember = {
      id: `usr-${Date.now().toString().slice(-4)}`,
      name,
      email,
      role,
      mfaEnabled: false,
      lastActive: 'invited just now',
    };
    setTeam((prev) => [...prev, newMember]);
    pushToast({
      title: `Invited ${name}`,
      description: `${email} (${role})`,
      tone: 'success',
    });
  };

  const handleRemoveMember = (memberId: string) => {
    const target = team.find((m) => m.id === memberId);
    setTeam((prev) => prev.filter((m) => m.id !== memberId));
    pushToast({
      title: `Removed ${target?.name ?? 'member'}`,
      tone: 'info',
    });
  };

  const healthyCount = clusters.filter((c) => c.status === 'Healthy').length;
  const degradedCount = clusters.filter((c) => c.status === 'Degraded').length;

  return (
    <div className="min-h-dvh flex bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800">
          <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-sky-500/15 text-sky-400 flex items-center justify-center border border-slate-800 dark:border-sky-500/30">
            <Database className="w-4 h-4" />
          </div>
          <div>
            <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              VaultSQL
            </span>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-none">
              Managed Postgres
            </p>
          </div>
        </div>

        <div className="px-4 py-4 flex-1 flex flex-col justify-between overflow-y-auto">
          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Organization
              </p>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                acme-production
              </p>
            </div>

            <nav aria-label="Primary Navigation" className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Fleet Health</span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                  {healthyCount}/{clusters.length} OK
                </span>
              </div>
              {degradedCount > 0 && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400">
                  {degradedCount} cluster reporting high CPU
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <span>{darkMode ? 'Dark Mode' : 'Light Mode'}</span>
              {darkMode ? (
                <Moon className="w-4 h-4 text-sky-400" />
              ) : (
                <Sun className="w-4 h-4 text-amber-500" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile/Tablet Slide-over Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative w-64 max-w-[80vw] bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 h-full flex flex-col p-4 z-10">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-sky-500" />
                <span className="font-bold text-slate-900 dark:text-slate-100">VaultSQL</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Close navigation menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="mt-4 space-y-1 flex-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <span>{darkMode ? 'Dark Mode' : 'Light Mode'}</span>
              {darkMode ? <Moon className="w-4 h-4 text-sky-400" /> : <Sun className="w-4 h-4 text-amber-500" />}
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
          <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1
                  title={VIEW_META[activeTab].title}
                  className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 truncate"
                >
                  {VIEW_META[activeTab].title}
                </h1>
                <p
                  title={VIEW_META[activeTab].subtitle}
                  className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 truncate"
                >
                  {VIEW_META[activeTab].subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                {darkMode ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-slate-600" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setCreateModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium bg-sky-600 hover:bg-sky-700 text-white shadow-xs transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Create Cluster</span>
              </button>
            </div>
          </div>

          {/* Mobile & Tablet Compact Tab Bar (< 1024px) */}
          <div className="lg:hidden px-3 sm:px-6 pb-2.5 flex items-center gap-1 sm:gap-1.5 overflow-x-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 min-[540px]:px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="hidden min-[540px]:inline-block w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Active View Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6">
          {activeTab === 'clusters' && (
            <ClustersView
              clusters={clusters}
              onInspect={(c) => setInspectCluster(c)}
              onScale={(c) => setScaleCluster(c)}
              onCopy={handleCopy}
              onOpenCreate={() => setCreateModalOpen(true)}
            />
          )}

          {activeTab === 'insights' && (
            <QueryInsightsView
              queries={slowQueries}
              clusters={clusters}
              onApplyRecommendation={handleApplyQueryRecommendation}
              onCopy={handleCopy}
            />
          )}

          {activeTab === 'backups' && (
            <BackupsView
              schedules={schedules}
              snapshots={snapshots}
              clusters={clusters}
              onToggleSchedule={handleToggleSchedule}
              onCreateSnapshot={handleCreateSnapshot}
              onRestoreSnapshot={handleRestoreSnapshot}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              maintenanceWindow={maintenanceWindow}
              autoMinorUpgrade={autoMinorUpgrade}
              webhook={webhook}
              team={team}
              onSaveMaintenance={handleSaveMaintenance}
              onSaveWebhook={handleSaveWebhook}
              onTestWebhook={handleTestWebhook}
              onUpdateRole={handleUpdateRole}
              onInviteMember={handleInviteMember}
              onRemoveMember={handleRemoveMember}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <CreateClusterModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onCreate={handleCreateCluster}
      />

      <InspectClusterModal
        cluster={inspectCluster}
        onClose={() => setInspectCluster(null)}
        onScaleOpen={(c) => setScaleCluster(c)}
        onCopy={handleCopy}
      />

      <ScaleClusterModal
        cluster={scaleCluster}
        onClose={() => setScaleCluster(null)}
        onSave={handleScaleSave}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}

export default App;
