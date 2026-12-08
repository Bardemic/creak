import { useMemo, useState, useEffect, type FormEvent } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Plus,
  Search,
  Server,
  X,
} from 'lucide-react';
import type { EndpointStatus, EventSchema, WebhookEndpoint } from '../types';

interface EndpointsViewProps {
  endpoints: WebhookEndpoint[];
  eventCatalog: EventSchema[];
  onToggleEndpoint: (id: string) => void;
  onCreateEndpoint: (endpoint: Omit<WebhookEndpoint, 'id' | 'createdAt' | 'lastTriggeredAt' | 'deliveryRate' | 'deliveries24h' | 'avgLatencyMs' | 'secret' | 'status'>) => void;
  onNotify: (title: string, description?: string, tone?: 'success' | 'info' | 'warning') => void;
}

const STATUS_BADGE: Record<EndpointStatus, { label: string; classes: string; dot: string }> = {
  active: {
    label: 'Active',
    classes:
      'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30',
    dot: 'bg-emerald-500',
  },
  degraded: {
    label: 'Degraded',
    classes:
      'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30',
    dot: 'bg-amber-500',
  },
  disabled: {
    label: 'Disabled',
    classes:
      'bg-slate-100 text-slate-700 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/30',
    dot: 'bg-slate-400',
  },
};

export function EndpointsView({
  endpoints,
  eventCatalog,
  onToggleEndpoint,
  onCreateEndpoint,
  onNotify,
}: EndpointsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EndpointStatus>('all');
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({});
  const [modalOpen, setModalOpen] = useState(false);

  // New Endpoint form state
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>(['invoice.paid', 'order.created']);
  const [enabledByDefault, setEnabledByDefault] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && modalOpen) {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen]);

  const kpis = useMemo(() => {
    const totalDeliveries = endpoints.reduce((sum, ep) => sum + ep.deliveries24h, 0);
    const activeCount = endpoints.filter((ep) => ep.enabled).length;
    const enabledList = endpoints.filter((ep) => ep.enabled);
    const avgSuccess =
      enabledList.length > 0
        ? enabledList.reduce((sum, ep) => sum + ep.deliveryRate, 0) / enabledList.length
        : 0;
    const avgLatency =
      enabledList.length > 0
        ? Math.round(
            enabledList.reduce((sum, ep) => sum + ep.avgLatencyMs, 0) / enabledList.length
          )
        : 0;

    return {
      totalDeliveries,
      activeCount,
      totalCount: endpoints.length,
      avgSuccess: avgSuccess.toFixed(1),
      avgLatency,
    };
  }, [endpoints]);

  const filteredEndpoints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return endpoints.filter((ep) => {
      const matchesStatus = statusFilter === 'all' || ep.status === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        ep.name.toLowerCase().includes(q) ||
        ep.url.toLowerCase().includes(q) ||
        ep.events.some((ev) => ev.toLowerCase().includes(q))
      );
    });
  }, [endpoints, searchQuery, statusFilter]);

  const toggleReveal = (id: string) => {
    setRevealedSecrets((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopySecret = async (secret: string, endpointName: string) => {
    try {
      await navigator.clipboard.writeText(secret);
    } catch {
      // Fallback ignored in restricted environments; toast still confirms action
    }
    onNotify('Signing secret copied', `Copied secret for ${endpointName}`, 'success');
  };

  const handleToggleEvent = (eventName: string) => {
    setSelectedEvents((prev) =>
      prev.includes(eventName) ? prev.filter((e) => e !== eventName) : [...prev, eventName]
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedUrl = url.trim();
    if (!trimmedName) {
      setFormError('Endpoint name is required.');
      return;
    }
    if (!/^https:\/\/.+/.test(trimmedUrl)) {
      setFormError('Destination URL must start with https://');
      return;
    }
    if (selectedEvents.length === 0) {
      setFormError('Select at least one subscribed event.');
      return;
    }

    onCreateEndpoint({
      name: trimmedName,
      url: trimmedUrl,
      description: description.trim() || 'Custom webhook consumer endpoint.',
      events: selectedEvents,
      enabled: enabledByDefault,
    });

    setName('');
    setUrl('');
    setDescription('');
    setSelectedEvents(['invoice.paid', 'order.created']);
    setEnabledByDefault(true);
    setFormError(null);
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Webhook Endpoints
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage destination URLs, event subscriptions, and HMAC signing secrets.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New Endpoint</span>
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Deliveries (24h)
            </span>
            <Activity className="h-4 w-4 text-indigo-500" aria-hidden="true" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {kpis.totalDeliveries.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
            +12.4% vs previous 24h
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Success Rate
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {kpis.avgSuccess}%
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Across enabled endpoints
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Avg Latency
            </span>
            <Clock className="h-4 w-4 text-amber-500" aria-hidden="true" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {kpis.avgLatency} ms
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            p95 edge dispatch 310 ms
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active Endpoints
            </span>
            <Server className="h-4 w-4 text-sky-500" aria-hidden="true" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {kpis.activeCount} / {kpis.totalCount}
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {endpoints.filter((e) => e.status === 'degraded').length} degraded,{' '}
            {endpoints.filter((e) => !e.enabled).length} disabled
          </p>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="relative flex-1 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search endpoints, URLs, or events..."
            aria-label="Search webhook endpoints"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:bg-slate-900"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
          {(['all', 'active', 'degraded', 'disabled'] as const).map((status) => {
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                aria-pressed={active}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {status}
              </button>
            );
          })}
        </div>
      </div>

      {/* Endpoints Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto py-1">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm lg:min-w-0">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <th className="px-3 py-3">Endpoint</th>
                <th className="hidden px-3 py-3 xl:table-cell">Subscribed Events</th>
                <th className="px-3 py-3">Status &amp; Rate</th>
                <th className="px-3 py-3">Signing Secret</th>
                <th className="px-3 py-3 text-right">Enabled</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredEndpoints.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No endpoints match your current search or status filter.
                  </td>
                </tr>
              ) : (
                filteredEndpoints.map((ep) => {
                  const badge = STATUS_BADGE[ep.status];
                  const isRevealed = Boolean(revealedSecrets[ep.id]);
                  const maskedSecret = `${ep.secret.slice(0, 10)}••••`;

                  return (
                    <tr
                      key={ep.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="max-w-[220px] px-3 py-3.5 align-top">
                        <div title={ep.name} className="truncate font-medium text-slate-900 dark:text-white">
                          {ep.name}
                        </div>
                        <div
                          title={ep.url}
                          className="mt-0.5 truncate font-mono text-xs text-slate-600 dark:text-slate-400"
                        >
                          {ep.url}
                        </div>
                        <div className="tabular-nums mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Last triggered {ep.lastTriggeredAt}
                        </div>
                      </td>

                      <td className="hidden px-3 py-3.5 align-top xl:table-cell">
                        <div className="flex flex-wrap gap-1">
                          {ep.events.slice(0, 2).map((ev) => (
                            <span
                              key={ev}
                              className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            >
                              {ev}
                            </span>
                          ))}
                          {ep.events.length > 2 && (
                            <span
                              title={ep.events.slice(2).join(', ')}
                              className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                            >
                              +{ep.events.length - 2} more
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="hidden px-3 py-3.5 align-top xl:table-cell">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${badge.classes}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} aria-hidden="true" />
                            {badge.label}
                          </span>
                        </div>
                        <div className="tabular-nums mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                          {ep.deliveryRate.toFixed(1)}% &middot; {ep.avgLatencyMs} ms
                        </div>
                      </td>

                      <td className="hidden px-3 py-3.5 align-top xl:table-cell">
                        <div className="flex items-center gap-1">
                          <code
                            title={ep.secret}
                            className="max-w-[140px] truncate rounded bg-slate-100 px-2 py-1 font-mono text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          >
                            {isRevealed ? ep.secret : maskedSecret}
                          </code>
                          <button
                            type="button"
                            onClick={() => toggleReveal(ep.id)}
                            aria-label={isRevealed ? `Hide secret for ${ep.name}` : `Reveal secret for ${ep.name}`}
                            className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            {isRevealed ? (
                              <EyeOff className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopySecret(ep.secret, ep.name)}
                            aria-label={`Copy secret for ${ep.name}`}
                            className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            <Copy className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>

                      <td className="px-3 py-3.5 text-right align-top">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={ep.enabled}
                          aria-label={`Toggle ${ep.name}`}
                          onClick={() => onToggleEndpoint(ep.id)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-offset-[-2px] ${
                            ep.enabled ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                              ep.enabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Endpoint Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-endpoint-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setModalOpen(false)}
          />
          <div className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h2
                  id="new-endpoint-title"
                  className="text-lg font-semibold text-slate-900 dark:text-white"
                >
                  Create Webhook Endpoint
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  HookForge generates a unique HMAC-SHA256 signing secret automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
                >
                  {formError}
                </div>
              )}

              <div>
                <label
                  htmlFor="ep-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Endpoint Name
                </label>
                <input
                  id="ep-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Revenue Telemetry Sink"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400"
                />
              </div>

              <div>
                <label
                  htmlFor="ep-url"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Destination URL (HTTPS)
                </label>
                <input
                  id="ep-url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://api.acme.io/hooks"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400"
                />
              </div>

              <div>
                <label
                  htmlFor="ep-desc"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Description (optional)
                </label>
                <input
                  id="ep-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short note on this consumer"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-600 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Subscribed Events ({selectedEvents.length} selected)
                </span>
                <div className="mt-1.5 grid max-h-44 grid-cols-1 gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2.5 sm:grid-cols-2 dark:border-slate-700">
                  {eventCatalog.map((ev) => {
                    const checked = selectedEvents.includes(ev.name);
                    return (
                      <label
                        key={ev.id}
                        className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs transition-colors ${
                          checked
                            ? 'bg-indigo-50 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-200'
                            : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleEvent(ev.name)}
                          className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span className="truncate font-mono">{ev.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={enabledByDefault}
                  onChange={(e) => setEnabledByDefault(e.target.checked)}
                  className="h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Enable endpoint immediately upon creation</span>
              </label>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
                >
                  Create Endpoint
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
