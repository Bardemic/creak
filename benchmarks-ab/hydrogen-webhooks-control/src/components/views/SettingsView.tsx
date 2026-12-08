import { useState } from 'react';
import { Bell, Check, KeyRound, Plus, ShieldAlert, Sliders, Trash2 } from 'lucide-react';
import { ApiKeyRecord, GatewaySettings, RetryBackoffPolicy } from '../../types/hookforge';
import { formatRelativeTime, generateDemoApiKey } from '../../utils/format';
import { Badge } from '../ui/Badge';
import { CopyButton } from '../ui/CopyButton';
import { Switch } from '../ui/Switch';

interface SettingsViewProps {
  settings: GatewaySettings;
  onUpdateSettings: (next: GatewaySettings) => void;
  apiKeys: ApiKeyRecord[];
  onRevokeKey: (id: string) => void;
  onCreateKey: (key: ApiKeyRecord) => void;
}

const RETRY_POLICIES: {
  id: RetryBackoffPolicy;
  label: string;
  description: string;
  schedulePreview: string;
}[] = [
  {
    id: 'exponential',
    label: 'Exponential Backoff',
    description: 'Doubles delay each attempt with +/-15% jitter to prevent thundering herds.',
    schedulePreview: '15s -> 30s -> 1m -> 2m -> 4m',
  },
  {
    id: 'fibonacci',
    label: 'Fibonacci Backoff',
    description: 'Gradual ramp-up ideal for downstream services recovering from bursts.',
    schedulePreview: '15s -> 15s -> 30s -> 45s -> 75s',
  },
  {
    id: 'linear',
    label: 'Linear Backoff',
    description: 'Adds a constant interval after each failed delivery attempt.',
    schedulePreview: '15s -> 30s -> 45s -> 60s -> 75s',
  },
  {
    id: 'fixed',
    label: 'Fixed Interval',
    description: 'Retries on a deterministic cadence regardless of attempt count.',
    schedulePreview: '15s -> 15s -> 15s -> 15s -> 15s',
  },
];

export function SettingsView({
  settings,
  onUpdateSettings,
  apiKeys,
  onRevokeKey,
  onCreateKey,
}: SettingsViewProps) {
  const [savedNotice, setSavedNotice] = useState(false);
  const [newKeyLabel, setNewKeyLabel] = useState('');

  const handleSave = () => {
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleCreateDemoKey = () => {
    const label = newKeyLabel.trim() || `Gateway Token ${apiKeys.length + 1}`;
    const generated = generateDemoApiKey('demo_key_live');
    const now = new Date().toISOString();
    onCreateKey({
      id: `key_${Date.now().toString(36)}`,
      label,
      prefix: generated.prefix,
      maskedValue: generated.maskedValue,
      scopes: ['endpoints:read', 'deliveries:read', 'deliveries:replay'],
      createdAt: now,
      lastUsedAt: now,
      revoked: false,
    });
    setNewKeyLabel('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Gateway Settings
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Configure retry backoff policies, outbound rate limits, alerting, and API credentials.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 transition-colors"
        >
          {savedNotice ? (
            <>
              <Check className="h-4 w-4" />
              Settings Saved
            </>
          ) : (
            'Save Changes'
          )}
        </button>
      </div>

      {/* Retry Policy */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-indigo-500" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Retry Backoff Policy
          </h2>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Choose how HookForge schedules automatic retries on non-2xx responses or timeouts.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {RETRY_POLICIES.map((policy) => {
            const selected = settings.retryPolicy === policy.id;
            return (
              <button
                key={policy.id}
                type="button"
                onClick={() => onUpdateSettings({ ...settings, retryPolicy: policy.id })}
                className={`rounded-xl border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  selected
                    ? 'border-indigo-500 bg-indigo-50/70 dark:border-indigo-500 dark:bg-indigo-500/10'
                    : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {policy.label}
                  </span>
                  <span
                    className={`h-4 w-4 rounded-full border-2 ${
                      selected
                        ? 'border-indigo-600 bg-indigo-600 ring-2 ring-indigo-500/30 dark:border-indigo-400 dark:bg-indigo-400'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                </div>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {policy.description}
                </p>
                <div className="mt-2.5 font-mono text-[11px] text-indigo-700 dark:text-indigo-300">
                  {policy.schedulePreview}
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2 dark:border-slate-800">
          <div>
            <label
              htmlFor="max-retries"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Max Retry Attempts
            </label>
            <input
              id="max-retries"
              type="number"
              min={1}
              max={12}
              value={settings.maxRetries}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  maxRetries: Math.min(12, Math.max(1, Number(e.target.value) || 1)),
                })
              }
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="initial-delay"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Initial Delay (seconds)
            </label>
            <input
              id="initial-delay"
              type="number"
              min={5}
              max={300}
              value={settings.initialDelaySeconds}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  initialDelaySeconds: Math.min(300, Math.max(5, Number(e.target.value) || 5)),
                })
              }
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>
      </section>

      {/* Rate Limiting & Alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Rate Limits */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-indigo-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Rate Limiting &amp; Timeouts
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Protect downstream consumers with token-bucket throughput caps.
          </p>

          <div className="mt-5 space-y-5">
            <div>
              <div className="flex items-center justify-between text-xs font-medium">
                <label htmlFor="rps-range" className="text-slate-700 dark:text-slate-300">
                  Sustained Throughput (RPS)
                </label>
                <span className="font-mono text-indigo-600 dark:text-indigo-400">
                  {settings.rateLimitRps} req/s
                </span>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <input
                  id="rps-range"
                  type="range"
                  min={50}
                  max={2000}
                  step={50}
                  value={settings.rateLimitRps}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, rateLimitRps: Number(e.target.value) })
                  }
                  className="h-2 flex-1 cursor-pointer appearance-none rounded-lg bg-slate-200 accent-indigo-600 dark:bg-slate-800"
                />
                <input
                  type="number"
                  min={50}
                  max={2000}
                  value={settings.rateLimitRps}
                  aria-label="Sustained Throughput RPS numeric"
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      rateLimitRps: Math.min(2000, Math.max(50, Number(e.target.value) || 50)),
                    })
                  }
                  className="w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-right font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-medium">
                <label htmlFor="burst-range" className="text-slate-700 dark:text-slate-300">
                  Burst Capacity
                </label>
                <span className="font-mono text-indigo-600 dark:text-indigo-400">
                  {settings.burstCapacity} events
                </span>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <input
                  id="burst-range"
                  type="range"
                  min={100}
                  max={5000}
                  step={100}
                  value={settings.burstCapacity}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, burstCapacity: Number(e.target.value) })
                  }
                  className="h-2 flex-1 cursor-pointer appearance-none rounded-lg bg-slate-200 accent-indigo-600 dark:bg-slate-800"
                />
                <input
                  type="number"
                  min={100}
                  max={5000}
                  value={settings.burstCapacity}
                  aria-label="Burst Capacity numeric"
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      burstCapacity: Math.min(5000, Math.max(100, Number(e.target.value) || 100)),
                    })
                  }
                  className="w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-right font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-medium">
                <label htmlFor="timeout-range" className="text-slate-700 dark:text-slate-300">
                  Delivery Timeout
                </label>
                <span className="font-mono text-indigo-600 dark:text-indigo-400">
                  {settings.timeoutMs} ms
                </span>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <input
                  id="timeout-range"
                  type="range"
                  min={1000}
                  max={30000}
                  step={500}
                  value={settings.timeoutMs}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, timeoutMs: Number(e.target.value) })
                  }
                  className="h-2 flex-1 cursor-pointer appearance-none rounded-lg bg-slate-200 accent-indigo-600 dark:bg-slate-800"
                />
                <input
                  type="number"
                  min={1000}
                  max={30000}
                  value={settings.timeoutMs}
                  aria-label="Delivery Timeout numeric"
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      timeoutMs: Math.min(30000, Math.max(1000, Number(e.target.value) || 1000)),
                    })
                  }
                  className="w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-right font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Alert Notifications */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-indigo-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Alert Notifications
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Route operational anomalies to Slack or PagerDuty incidents.
          </p>

          <div className="mt-4 space-y-3">
            {[
              {
                key: 'endpointDegraded' as const,
                title: 'Endpoint Degraded',
                desc: 'Alert when success rate drops below 95% over a 10m window.',
              },
              {
                key: 'consecutiveFailures' as const,
                title: 'Consecutive 5xx Failures',
                desc: 'Trigger alert after 10 consecutive failed deliveries.',
              },
              {
                key: 'latencySpike' as const,
                title: 'p95 Latency Spike',
                desc: 'Notify when endpoint p95 response time exceeds 1,500 ms.',
              },
              {
                key: 'dailyDigest' as const,
                title: 'Daily Throughput Digest',
                desc: 'Send a morning summary of 24h volume and top failure reasons.',
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border border-slate-200/80 p-3 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
              >
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {item.desc}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.alerts[item.key]}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      alerts: { ...settings.alerts, [item.key]: e.target.checked },
                    })
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
            ))}

            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex-1">
                <label
                  htmlFor="slack-channel"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Slack Channel
                </label>
                <input
                  id="slack-channel"
                  type="text"
                  value={settings.alerts.slackChannel}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      alerts: { ...settings.alerts, slackChannel: e.target.value },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-between gap-3 sm:pt-5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  PagerDuty Escalation
                </span>
                <Switch
                  checked={settings.alerts.pagerDutyEnabled}
                  onChange={(checked) =>
                    onUpdateSettings({
                      ...settings,
                      alerts: { ...settings.alerts, pagerDutyEnabled: checked },
                    })
                  }
                  label="Toggle PagerDuty escalation"
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* API Keys Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-indigo-500" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                API Keys
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Authenticate programmatic access to the HookForge control plane.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newKeyLabel}
              onChange={(e) => setNewKeyLabel(e.target.value)}
              placeholder="New key label..."
              aria-label="New API key label"
              className="w-40 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none sm:w-48 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={handleCreateDemoKey}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Key
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
            <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Label
                </th>
                <th scope="col" className="px-4 py-3">
                  Token
                </th>
                <th scope="col" className="px-4 py-3">
                  Scopes
                </th>
                <th scope="col" className="px-4 py-3">
                  Last Used
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {apiKeys.map((key) => (
                <tr
                  key={key.id}
                  className={key.revoked ? 'opacity-60' : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'}
                >
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {key.label}
                      </span>
                      {key.revoked && <Badge variant="danger">Revoked</Badge>}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <code className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {key.maskedValue}
                    </code>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap gap-1">
                      {key.scopes.map((scope) => (
                        <span
                          key={scope}
                          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        >
                          {scope}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                    {formatRelativeTime(key.lastUsedAt)}
                  </td>
                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <CopyButton value={key.maskedValue} label="Copy" />
                      {!key.revoked && (
                        <button
                          type="button"
                          onClick={() => onRevokeKey(key.id)}
                          aria-label={`Revoke ${key.label}`}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Revoke</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
