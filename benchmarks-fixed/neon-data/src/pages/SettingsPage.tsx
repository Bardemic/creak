import React, { useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  Key,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Sliders,
  Sun,
  Trash2,
  Wifi,
} from 'lucide-react';
import type {
  AlertThresholds,
  ApiKeyItem,
  ThemeMode,
  TimeRange,
  UserPreferences,
  WarehouseConnection,
} from '../types';
import { StatusBadge, getStatusTone } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { useClipboard } from '../hooks/useClipboard';
import { generateApiSecret } from '../utils/format';

interface SettingsPageProps {
  connections: WarehouseConnection[];
  onTestConnection: (id: string) => void;
  onAddConnection: (conn: Omit<WarehouseConnection, 'id' | 'status' | 'latencyMs' | 'lastTested' | 'tablesSynced'>) => void;
  thresholds: AlertThresholds;
  onSaveThresholds: (next: AlertThresholds) => void;
  apiKeys: ApiKeyItem[];
  onRegenerateKey: (id: string, nextSecret: string) => void;
  onRevokeKey: (id: string) => void;
  onCreateKey: (name: string, scope: ApiKeyItem['scope']) => void;
  preferences: UserPreferences;
  onUpdatePreferences: (next: UserPreferences) => void;
  theme: ThemeMode;
  onSetTheme: (mode: ThemeMode) => void;
  onNotify: (title: string, description?: string, variant?: 'default' | 'success' | 'warning' | 'error') => void;
}

type SettingsTab = 'connections' | 'alerts' | 'apikeys' | 'preferences';

export const SettingsPage: React.FC<SettingsPageProps> = ({
  connections,
  onTestConnection,
  onAddConnection,
  thresholds,
  onSaveThresholds,
  apiKeys,
  onRegenerateKey,
  onRevokeKey,
  onCreateKey,
  preferences,
  onUpdatePreferences,
  theme,
  onSetTheme,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('connections');
  const [testingId, setTestingId] = useState<string | null>(null);
  const [addConnOpen, setAddConnOpen] = useState(false);

  // Add Connection form
  const [connName, setConnName] = useState('');
  const [connProvider, setConnProvider] = useState<WarehouseConnection['provider']>('Snowflake');
  const [connHost, setConnHost] = useState('');
  const [connRegion, setConnRegion] = useState('AWS us-east-1');

  // Threshold draft
  const [draftThresholds, setDraftThresholds] = useState<AlertThresholds>(thresholds);

  // API Keys state
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [createKeyOpen, setCreateKeyOpen] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyScope, setNewKeyScope] = useState<ApiKeyItem['scope']>('Orchestrator');
  const [confirmRegenId, setConfirmRegenId] = useState<string | null>(null);
  const { copiedKey, copy } = useClipboard();

  const handleRunTest = (id: string) => {
    setTestingId(id);
    window.setTimeout(() => {
      onTestConnection(id);
      setTestingId(null);
    }, 550);
  };

  const handleAddConnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!connName.trim() || !connHost.trim()) {
      onNotify('Missing connection details', 'Name and host are required.', 'warning');
      return;
    }
    onAddConnection({
      name: connName.trim(),
      provider: connProvider,
      host: connHost.trim(),
      region: connRegion,
    });
    setConnName('');
    setConnHost('');
    setAddConnOpen(false);
  };

  const handleCreateKeySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) {
      onNotify('API key label required', undefined, 'warning');
      return;
    }
    onCreateKey(newKeyName.trim().toLowerCase().replace(/\s+/g, '-'), newKeyScope);
    setNewKeyName('');
    setCreateKeyOpen(false);
  };

  const isThresholdsDirty =
    JSON.stringify(draftThresholds) !== JSON.stringify(thresholds);

  return (
    <div className="space-y-6">
      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        {(
          [
            { id: 'connections', label: 'Warehouse Connections', icon: Server },
            { id: 'alerts', label: 'Alert Thresholds', icon: Bell },
            { id: 'apikeys', label: 'API Keys', icon: Key },
            { id: 'preferences', label: 'Preferences', icon: Sliders },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 whitespace-nowrap transition-colors cursor-pointer -mb-px ${
                active
                  ? 'border-sky-500 text-sky-600 dark:text-sky-400'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Warehouse Connections */}
      {activeTab === 'connections' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Connected Data Engines
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Manage read-only metadata extractors and query telemetry agents.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAddConnOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white self-start sm:self-auto cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Connection
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {connections.map((conn) => {
              const tone = getStatusTone(conn.status);
              const isTesting = testingId === conn.id;
              return (
                <div
                  key={conn.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] p-4 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {conn.name}
                        </h4>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-300">
                          {conn.provider}
                        </span>
                      </div>
                      <p
                        title={conn.host}
                        className="mt-1 font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate"
                      >
                        {conn.host}
                      </p>
                    </div>
                    <StatusBadge label={tone.label} tone={tone.tone} />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                    <div className="flex items-center gap-3 font-mono text-slate-500 dark:text-slate-400 tabular-nums flex-wrap">
                      <span>{conn.region}</span>
                      <span>
                        RTT:{' '}
                        <strong
                          className={
                            conn.latencyMs > 150
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }
                        >
                          {conn.latencyMs}ms
                        </strong>
                      </span>
                      <span>{conn.tablesSynced.toLocaleString()} tables</span>
                    </div>

                    <button
                      type="button"
                      disabled={isTesting}
                      onClick={() => handleRunTest(conn.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <Wifi className={`w-3 h-3 ${isTesting ? 'animate-pulse text-sky-500' : ''}`} />
                      {isTesting ? 'Testing…' : 'Test Ping'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: Alert Thresholds */}
      {activeTab === 'alerts' && (
        <div className="max-w-3xl space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] p-5 space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Observability Guardrails
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Configure automatic incident triggers for compute spend, query regressions, and SLA breaches.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label className="font-medium text-slate-700 dark:text-slate-200">
                    Query Latency p95 Alert
                  </label>
                  <span className="font-mono font-semibold text-sky-600 dark:text-sky-400">
                    {draftThresholds.p95LatencyMs} ms
                  </span>
                </div>
                <input
                  type="range"
                  min={400}
                  max={4000}
                  step={100}
                  value={draftThresholds.p95LatencyMs}
                  onChange={(e) =>
                    setDraftThresholds((prev) => ({
                      ...prev,
                      p95LatencyMs: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-sky-500"
                />
                <div className="flex justify-between text-[10px] font-mono text-slate-400 mt-0.5">
                  <span>400 ms</span>
                  <span>4,000 ms</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label className="font-medium text-slate-700 dark:text-slate-200">
                    Daily Compute Credit Cap
                  </label>
                  <span className="font-mono font-semibold text-sky-600 dark:text-sky-400">
                    {draftThresholds.dailyCreditBudget} cr
                  </span>
                </div>
                <input
                  type="range"
                  min={500}
                  max={5000}
                  step={100}
                  value={draftThresholds.dailyCreditBudget}
                  onChange={(e) =>
                    setDraftThresholds((prev) => ({
                      ...prev,
                      dailyCreditBudget: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-sky-500"
                />
                <div className="flex justify-between text-[10px] font-mono text-slate-400 mt-0.5">
                  <span>500 cr</span>
                  <span>5,000 cr</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label className="font-medium text-slate-700 dark:text-slate-200">
                    Minimum Pipeline SLA
                  </label>
                  <span className="font-mono font-semibold text-sky-600 dark:text-sky-400">
                    {draftThresholds.pipelineSlaMinPct.toFixed(1)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={95}
                  max={99.9}
                  step={0.1}
                  value={draftThresholds.pipelineSlaMinPct}
                  onChange={(e) =>
                    setDraftThresholds((prev) => ({
                      ...prev,
                      pipelineSlaMinPct: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-sky-500"
                />
                <div className="flex justify-between text-[10px] font-mono text-slate-400 mt-0.5">
                  <span>95.0%</span>
                  <span>99.9%</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label className="font-medium text-slate-700 dark:text-slate-200">
                    Freshness SLA Grace Multiplier
                  </label>
                  <span className="font-mono font-semibold text-sky-600 dark:text-sky-400">
                    {draftThresholds.freshnessMultiplier.toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={1.0}
                  max={3.0}
                  step={0.1}
                  value={draftThresholds.freshnessMultiplier}
                  onChange={(e) =>
                    setDraftThresholds((prev) => ({
                      ...prev,
                      freshnessMultiplier: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-sky-500"
                />
                <div className="flex justify-between text-[10px] font-mono text-slate-400 mt-0.5">
                  <span>1.0x (Strict)</span>
                  <span>3.0x (Relaxed)</span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                Notification Channels
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    {
                      key: 'slackEnabled',
                      label: 'Slack (#data-oncall)',
                      desc: 'Real-time schema drift & SLA alerts',
                    },
                    {
                      key: 'pagerDutyEnabled',
                      label: 'PagerDuty (Tier-1 Sev1)',
                      desc: 'Pages on-call for critical pipeline failures',
                    },
                    {
                      key: 'emailEnabled',
                      label: 'Daily FinOps Email Digest',
                      desc: 'Morning summary of warehouse credit burn',
                    },
                    {
                      key: 'webhookEnabled',
                      label: 'Signed Incident Webhook',
                      desc: 'POST events to internal status bus',
                    },
                  ] as const
                ).map((ch) => (
                  <label
                    key={ch.key}
                    className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 p-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/30"
                  >
                    <div>
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                        {ch.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {ch.desc}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={draftThresholds[ch.key]}
                      onChange={(e) =>
                        setDraftThresholds((prev) => ({
                          ...prev,
                          [ch.key]: e.target.checked,
                        }))
                      }
                      className="mt-0.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={!isThresholdsDirty}
                onClick={() => setDraftThresholds(thresholds)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
              <button
                type="button"
                disabled={!isThresholdsDirty}
                onClick={() => onSaveThresholds(draftThresholds)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-700 disabled:opacity-45 text-white cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Thresholds
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: API Keys */}
      {activeTab === 'apikeys' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Service API Keys
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Scoped bearer tokens for dbt, Airflow, CI/CD schema guards, and BI integrations.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreateKeyOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white self-start sm:self-auto cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create API Key
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">Key Label</th>
                    <th className="py-3 px-4">Token</th>
                    <th className="py-3 px-4">Scope</th>
                    <th className="py-3 px-4">Last Used</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {apiKeys.map((k) => {
                    const revealed = Boolean(revealedIds[k.id]);
                    const tone = getStatusTone(k.status);
                    const isCopied = copiedKey === k.id;
                    return (
                      <tr
                        key={k.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                      >
                        <td className="py-3.5 px-4 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {k.name}
                          <div className="text-[10px] font-sans font-normal text-slate-400">
                            Created {k.createdAt}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 select-all">
                              {revealed ? k.secret : k.prefix}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedIds((prev) => ({
                                  ...prev,
                                  [k.id]: !prev[k.id],
                                }))
                              }
                              aria-label={revealed ? 'Hide key' : 'Reveal key'}
                              className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                            >
                              {revealed ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                            {k.scope}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {k.lastUsed}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusBadge label={tone.label} tone={tone.tone} size="xs" />
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={k.status === 'revoked'}
                              onClick={async () => {
                                const ok = await copy(k.secret, k.id);
                                if (ok)
                                  onNotify('API key copied', `Copied token for ${k.name}`, 'success');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-500" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  Copy
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={k.status === 'revoked'}
                              onClick={() => setConfirmRegenId(k.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-sky-900/30 hover:text-sky-600 dark:hover:text-sky-300 disabled:opacity-40 cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Regenerate
                            </button>
                            {k.status === 'active' && (
                              <button
                                type="button"
                                onClick={() => onRevokeKey(k.id)}
                                aria-label={`Revoke ${k.name}`}
                                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-500/40 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Preferences */}
      {activeTab === 'preferences' && (
        <div className="max-w-3xl space-y-5">
          {/* Theme Mode Picker */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Interface Appearance
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Choose your preferred workspace theme. Syncs instantly with the top-bar toggle.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  {
                    id: 'light',
                    label: 'Light Mode',
                    desc: 'High-contrast alabaster canvas for daylight clarity',
                    icon: <Sun className="w-4 h-4 text-amber-500" />,
                  },
                  {
                    id: 'dark',
                    label: 'Dark Mode',
                    desc: 'Deep obsidian telemetry surfaces for low-glare ops',
                    icon: <Moon className="w-4 h-4 text-sky-400" />,
                  },
                ] as const
              ).map((opt) => {
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSetTheme(opt.id)}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-sky-500 bg-sky-500/10'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <span className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
                      {opt.icon}
                    </span>
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {opt.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {opt.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Workspace Display Preferences */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Console Preferences
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Default Time Window
                </label>
                <div className="relative">
                  <select
                    value={preferences.defaultTimeRange}
                    onChange={(e) =>
                      onUpdatePreferences({
                        ...preferences,
                        defaultTimeRange: e.target.value as TimeRange,
                      })
                    }
                    className="w-full appearance-none rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-8 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 cursor-pointer"
                  >
                    <option value="1h">1h</option>
                    <option value="6h">6h</option>
                    <option value="24h">24h</option>
                    <option value="7d">7d</option>
                    <option value="30d">30d</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  SQL Viewer Font Size
                </label>
                <div className="relative">
                  <select
                    value={preferences.sqlFontSize}
                    onChange={(e) =>
                      onUpdatePreferences({
                        ...preferences,
                        sqlFontSize: e.target.value as UserPreferences['sqlFontSize'],
                      })
                    }
                    className="w-full appearance-none rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-8 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 cursor-pointer"
                  >
                    <option value="12px">12px (Compact)</option>
                    <option value="13px">13px (Default)</option>
                    <option value="14px">14px (Large)</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Display Timezone
                </label>
                <div className="relative">
                  <select
                    value={preferences.timezone}
                    onChange={(e) =>
                      onUpdatePreferences({
                        ...preferences,
                        timezone: e.target.value as UserPreferences['timezone'],
                      })
                    }
                    className="w-full appearance-none rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-8 py-2 text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
                  >
                    <option value="UTC">UTC</option>
                    <option value="America/New_York">America/New_York</option>
                    <option value="America/Los_Angeles">America/Los_Angeles</option>
                    <option value="Europe/London">Europe/London</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>
            </div>

            <div className="pt-2 space-y-2.5">
              <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 p-3 cursor-pointer">
                <div>
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    Compact Table Row Density
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Show more pipelines, catalog models, and queries per screen.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.compactTables}
                  onChange={(e) =>
                    onUpdatePreferences({
                      ...preferences,
                      compactTables: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 p-3 cursor-pointer">
                <div>
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    Live Query Monitor Tail
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Automatically stream incoming warehouse queries every few seconds.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.liveQueryPulse}
                  onChange={(e) =>
                    onUpdatePreferences({
                      ...preferences,
                      liveQueryPulse: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
              </label>
            </div>
          </div>

          {/* Keyboard Shortcuts */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Keyboard Shortcuts
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {[
                { keys: '⌘K / Ctrl+K', action: 'Open Quick Jump Command Palette' },
                { keys: 'ESC', action: 'Close active drawer or modal' },
                { keys: '↑ / ↓', action: 'Navigate command palette items' },
                { keys: '↵ Enter', action: 'Select highlighted command' },
              ].map((sc) => (
                <div
                  key={sc.keys}
                  className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 px-3 py-2"
                >
                  <span className="text-slate-600 dark:text-slate-300">{sc.action}</span>
                  <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {sc.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Add Warehouse Connection Modal */}
      <Modal
        open={addConnOpen}
        onClose={() => setAddConnOpen(false)}
        title="Add Warehouse Connection"
        subtitle="Connect a cloud data warehouse or lakehouse catalog."
        footer={
          <>
            <button
              type="button"
              onClick={() => setAddConnOpen(false)}
              className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="add-conn-form"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white cursor-pointer"
            >
              Save & Test Connection
            </button>
          </>
        }
      >
        <form id="add-conn-form" onSubmit={handleAddConnSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Connection Display Name
            </label>
            <input
              type="text"
              required
              value={connName}
              onChange={(e) => setConnName(e.target.value)}
              placeholder="e.g. BigQuery Marketing Analytics"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Provider
              </label>
              <div className="relative">
                <select
                  value={connProvider}
                  onChange={(e) =>
                    setConnProvider(e.target.value as WarehouseConnection['provider'])
                  }
                  className="w-full appearance-none rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-8 py-2 text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <option value="Snowflake">Snowflake</option>
                  <option value="BigQuery">BigQuery</option>
                  <option value="Databricks">Databricks</option>
                  <option value="PostgreSQL">PostgreSQL</option>
                  <option value="Apache Iceberg">Apache Iceberg</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Cloud Region
              </label>
              <input
                type="text"
                value={connRegion}
                onChange={(e) => setConnRegion(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Host / Account Endpoint
            </label>
            <input
              type="text"
              required
              value={connHost}
              onChange={(e) => setConnHost(e.target.value)}
              placeholder="e.g. myorg-prod.us-east-1.snowflakecomputing.com"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
            />
          </div>
        </form>
      </Modal>

      {/* Create API Key Modal */}
      <Modal
        open={createKeyOpen}
        onClose={() => setCreateKeyOpen(false)}
        title="Create Service API Key"
        subtitle="Generate a new scoped token for automated data tooling."
        footer={
          <>
            <button
              type="button"
              onClick={() => setCreateKeyOpen(false)}
              className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="create-key-form"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white cursor-pointer"
            >
              Generate Token
            </button>
          </>
        }
      >
        <form id="create-key-form" onSubmit={handleCreateKeySubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Key Label
            </label>
            <input
              type="text"
              required
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder="e.g. dagster-prod-agent"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Permission Scope
            </label>
            <div className="relative">
              <select
                value={newKeyScope}
                onChange={(e) => setNewKeyScope(e.target.value as ApiKeyItem['scope'])}
                className="w-full appearance-none rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-8 py-2 text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                <option value="Orchestrator">Orchestrator (Trigger runs & emit lineage)</option>
                <option value="Read-Only">Read-Only (Catalog & metrics read)</option>
                <option value="CI/CD">CI/CD (Schema contract validation)</option>
                <option value="Admin">Admin (Full workspace control)</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
            </div>
          </div>
        </form>
      </Modal>

      {/* Regenerate API Key Confirmation Modal */}
      <Modal
        open={Boolean(confirmRegenId)}
        onClose={() => setConfirmRegenId(null)}
        title="Regenerate API Key?"
        subtitle="The existing token will be invalidated immediately and replaced with a freshly generated secret."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmRegenId(null)}
              className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirmRegenId) {
                  const fresh = generateApiSecret();
                  onRegenerateKey(confirmRegenId, fresh);
                  setRevealedIds((prev) => ({ ...prev, [confirmRegenId]: true }));
                }
                setConfirmRegenId(null);
              }}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
            >
              Confirm Regenerate
            </button>
          </>
        }
      >
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Make sure to update any orchestration workers or CI secrets referencing this token after rotating it.
        </p>
      </Modal>
    </div>
  );
};
