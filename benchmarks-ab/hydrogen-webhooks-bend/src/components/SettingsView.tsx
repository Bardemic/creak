import { useState } from 'react';
import { Bell, Copy, Key, RotateCcw, Save, ShieldAlert, Sliders } from 'lucide-react';
import type { ApiKey, GatewaySettings, RetryPolicy } from '../types';

interface SettingsViewProps {
  settings: GatewaySettings;
  apiKeys: ApiKey[];
  onSaveSettings: (next: GatewaySettings) => void;
  onToggleRevokeKey: (id: string) => void;
  onNotify: (title: string, description?: string, tone?: 'success' | 'info' | 'warning') => void;
}

const RETRY_POLICIES: Array<{
  id: RetryPolicy;
  label: string;
  description: string;
}> = [
  {
    id: 'exponential',
    label: 'Exponential Backoff',
    description: 'Doubles delay between attempts (15s, 30s, 60s, 120s, 240s) with jitter.',
  },
  {
    id: 'linear',
    label: 'Linear Backoff',
    description: 'Increases delay by a fixed step (15s, 30s, 45s, 60s, 75s).',
  },
  {
    id: 'fixed',
    label: 'Fixed Interval',
    description: 'Retries at a constant interval regardless of attempt count.',
  },
];

export function SettingsView({
  settings,
  apiKeys,
  onSaveSettings,
  onToggleRevokeKey,
  onNotify,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<GatewaySettings>(settings);

  const handleCopyKey = async (key: ApiKey) => {
    try {
      await navigator.clipboard.writeText(key.token);
    } catch {
      // Ignore clipboard permission errors in restricted contexts
    }
    onNotify('API key copied', `Copied token for "${key.name}"`, 'success');
  };

  const handleSave = () => {
    onSaveSettings(draft);
    onNotify('Gateway settings saved', 'Retry policy, rate limits, and alerts updated.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Gateway Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Configure retry backoff policies, outbound rate limits, alerts, and API keys.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-500"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          <span>Save Changes</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Retry Backoff Policy */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <RotateCcw className="h-4 w-4 text-indigo-500" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Retry Backoff Policy
            </h2>
          </div>

          <div className="mt-4 space-y-2.5" role="radiogroup" aria-label="Retry backoff policy">
            {RETRY_POLICIES.map((policy) => {
              const selected = draft.retryPolicy === policy.id;
              return (
                <label
                  key={policy.id}
                  className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors ${
                    selected
                      ? 'border-indigo-500 bg-indigo-50/60 dark:border-indigo-400 dark:bg-indigo-500/10'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="retry-policy"
                    value={policy.id}
                    checked={selected}
                    onChange={() => setDraft((prev) => ({ ...prev, retryPolicy: policy.id }))}
                    className="mt-1 h-4 w-4 shrink-0 border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="block text-sm font-medium text-slate-900 dark:text-white">
                      {policy.label}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-600 dark:text-slate-400">
                      {policy.description}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                value={draft.maxRetries}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    maxRetries: Math.max(1, Math.min(12, Number(e.target.value) || 1)),
                  }))
                }
                className="tabular-nums mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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
                value={draft.initialDelaySeconds}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    initialDelaySeconds: Math.max(5, Math.min(300, Number(e.target.value) || 5)),
                  }))
                }
                className="tabular-nums mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>
        </section>

        {/* Rate Limits */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <Sliders className="h-4 w-4 text-indigo-500" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Outbound Rate Limits
            </h2>
          </div>

          <div className="mt-4 space-y-5">
            <div>
              <div className="flex items-center justify-between text-xs font-medium">
                <label htmlFor="rate-rps-range" className="text-slate-700 dark:text-slate-300">
                  Sustained Rate (requests / sec)
                </label>
                <span className="tabular-nums font-mono text-indigo-600 dark:text-indigo-400">
                  {draft.rateLimitRps} req/s
                </span>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <input
                  id="rate-rps-range"
                  type="range"
                  min={25}
                  max={1000}
                  step={25}
                  value={draft.rateLimitRps}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, rateLimitRps: Number(e.target.value) }))
                  }
                  className="min-h-6 flex-1 cursor-pointer accent-indigo-600"
                />
                <input
                  type="number"
                  aria-label="Sustained rate requests per second"
                  min={25}
                  max={1000}
                  value={draft.rateLimitRps}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      rateLimitRps: Math.max(25, Math.min(1000, Number(e.target.value) || 25)),
                    }))
                  }
                  className="tabular-nums w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-medium">
                <label htmlFor="burst-range" className="text-slate-700 dark:text-slate-300">
                  Burst Capacity (token bucket)
                </label>
                <span className="tabular-nums font-mono text-indigo-600 dark:text-indigo-400">
                  {draft.burstLimit} events
                </span>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <input
                  id="burst-range"
                  type="range"
                  min={100}
                  max={2000}
                  step={50}
                  value={draft.burstLimit}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, burstLimit: Number(e.target.value) }))
                  }
                  className="min-h-6 flex-1 cursor-pointer accent-indigo-600"
                />
                <input
                  type="number"
                  aria-label="Burst capacity events"
                  min={100}
                  max={2000}
                  value={draft.burstLimit}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      burstLimit: Math.max(100, Math.min(2000, Number(e.target.value) || 100)),
                    }))
                  }
                  className="tabular-nums w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="timeout-ms"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Delivery Request Timeout (ms)
              </label>
              <input
                id="timeout-ms"
                type="number"
                min={1000}
                max={30000}
                step={500}
                value={draft.timeoutMs}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    timeoutMs: Math.max(1000, Math.min(30000, Number(e.target.value) || 5000)),
                  }))
                }
                className="tabular-nums mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>
        </section>
      </div>

      {/* Alert Notifications */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
          <Bell className="h-4 w-4 text-indigo-500" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Alert Notifications
          </h2>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-3">
            {(
              [
                {
                  key: 'endpointDegraded',
                  label: 'Endpoint Degraded',
                  desc: 'Notify when an endpoint drops below 95% delivery rate.',
                },
                {
                  key: 'highFailureRate',
                  label: 'Consecutive 5xx Failures',
                  desc: 'Trigger alert after 10 consecutive 5xx responses.',
                },
                {
                  key: 'rateLimitExceeded',
                  label: 'Rate Limit Throttling',
                  desc: 'Warn when outbound queue exceeds burst capacity.',
                },
                {
                  key: 'weeklyDigest',
                  label: 'Weekly Health Digest',
                  desc: 'Send Monday summary of volume, p95 latency, and retries.',
                },
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
              >
                <input
                  type="checkbox"
                  checked={draft.alerts[item.key]}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      alerts: { ...prev.alerts, [item.key]: e.target.checked },
                    }))
                  }
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <div>
                  <span className="block text-sm font-medium text-slate-900 dark:text-white">
                    {item.label}
                  </span>
                  <span className="block text-xs text-slate-600 dark:text-slate-400">
                    {item.desc}
                  </span>
                </div>
              </label>
            ))}
          </div>

          <div className="space-y-4">
            <div>
              <label
                htmlFor="alert-slack"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Slack Destination Channel
              </label>
              <input
                id="alert-slack"
                type="text"
                value={draft.alerts.slackChannel}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    alerts: { ...prev.alerts, slackChannel: e.target.value },
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="alert-email"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                On-Call Escalation Email
              </label>
              <input
                id="alert-email"
                type="email"
                value={draft.alerts.alertEmail}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    alerts: { ...prev.alerts, alertEmail: e.target.value },
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>
        </div>
      </section>

      {/* API Keys Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Key className="h-4 w-4 text-indigo-500" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Gateway API Keys
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {apiKeys.filter((k) => !k.revoked).length} active keys
          </span>
        </div>

        <div className="overflow-x-auto py-1">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm lg:min-w-0">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <th className="px-4 py-3">Key Name</th>
                <th className="px-4 py-3">Token Prefix</th>
                <th className="px-4 py-3">Scope</th>
                <th className="px-4 py-3">Last Used</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {apiKeys.map((key) => (
                <tr
                  key={key.id}
                  className={
                    key.revoked
                      ? 'bg-slate-50/60 dark:bg-slate-900/60'
                      : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                  }
                >
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-white">
                      <span className={key.revoked ? 'text-slate-500 dark:text-slate-400' : ''}>
                        {key.name}
                      </span>
                      {key.revoked && (
                        <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-medium text-rose-800 dark:bg-rose-500/20 dark:text-rose-200">
                          Revoked
                        </span>
                      )}
                    </div>
                    <div className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                      Created {key.createdAt}
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <code className="rounded bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {key.prefix}••••
                    </code>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {key.scope}
                    </span>
                  </td>
                  <td className="tabular-nums px-4 py-3.5 text-xs text-slate-600 dark:text-slate-400">
                    {key.lastUsedAt}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        disabled={key.revoked}
                        onClick={() => handleCopyKey(key)}
                        aria-label={`Copy API key ${key.name}`}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleRevokeKey(key.id)}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                          key.revoked
                            ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                            : 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20'
                        }`}
                      >
                        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{key.revoked ? 'Restore' : 'Revoke'}</span>
                      </button>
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
