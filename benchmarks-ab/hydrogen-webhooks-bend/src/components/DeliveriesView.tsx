import { useMemo, useState, useEffect } from 'react';
import { ChevronDown, Copy, RefreshCw, Search, X, ArrowUpRight } from 'lucide-react';
import type { DeliveryAttempt, DeliveryStatusCategory, WebhookEndpoint } from '../types';

interface DeliveriesViewProps {
  deliveries: DeliveryAttempt[];
  endpoints: WebhookEndpoint[];
  onReplayDelivery: (delivery: DeliveryAttempt) => DeliveryAttempt;
  onNotify: (title: string, description?: string, tone?: 'success' | 'info' | 'warning') => void;
}

function getStatusClasses(status: number): string {
  if (status >= 200 && status < 300) {
    return 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30';
  }
  if (status >= 400 && status < 500) {
    return 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30';
  }
  return 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30';
}

export function DeliveriesView({
  deliveries,
  endpoints,
  onReplayDelivery,
  onNotify,
}: DeliveriesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusCategory, setStatusCategory] = useState<DeliveryStatusCategory>('all');
  const [endpointFilter, setEndpointFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selectedDelivery = useMemo(
    () => deliveries.find((d) => d.id === selectedId) ?? null,
    [deliveries, selectedId]
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedId) {
        setSelectedId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedId]);

  const filteredDeliveries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deliveries.filter((d) => {
      if (statusCategory === '2xx' && (d.httpStatus < 200 || d.httpStatus >= 300)) return false;
      if (statusCategory === '4xx' && (d.httpStatus < 400 || d.httpStatus >= 500)) return false;
      if (statusCategory === '5xx' && d.httpStatus < 500) return false;
      if (endpointFilter !== 'all' && d.endpointId !== endpointFilter) return false;
      if (!q) return true;
      return (
        d.id.toLowerCase().includes(q) ||
        d.eventType.toLowerCase().includes(q) ||
        d.endpointName.toLowerCase().includes(q) ||
        String(d.httpStatus).includes(q)
      );
    });
  }, [deliveries, searchQuery, statusCategory, endpointFilter]);

  const handleCopyPayload = async (payload: Record<string, unknown>) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
    } catch {
      // Ignore clipboard permission errors in restricted contexts
    }
    onNotify('Payload copied', 'Formatted JSON payload copied to clipboard', 'info');
  };

  const handleReplay = (delivery: DeliveryAttempt) => {
    const replayed = onReplayDelivery(delivery);
    setSelectedId(replayed.id);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
          Delivery Logs
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Inspect real-time webhook attempts, headers, payloads, and replay failed deliveries.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 xl:flex-row xl:items-center xl:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:min-w-[240px] sm:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ID, event, or endpoint..."
              aria-label="Search delivery logs"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-600 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:bg-slate-900"
            />
          </div>

          <div className="relative">
            <select
              value={endpointFilter}
              onChange={(e) => setEndpointFilter(e.target.value)}
              aria-label="Filter by endpoint"
              className="w-full appearance-none rounded-lg border border-slate-200 bg-slate-50 py-2 pr-9 pl-3 text-sm text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:bg-slate-900"
            >
              <option value="all">All Endpoints</option>
              {endpoints.map((ep) => (
                <option key={ep.id} value={ep.id}>
                  {ep.name}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by HTTP status">
          {(['all', '2xx', '4xx', '5xx'] as const).map((cat) => {
            const active = statusCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setStatusCategory(cat)}
                aria-pressed={active}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium uppercase transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {cat === 'all' ? 'All Statuses' : cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Delivery Log Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto py-1">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm lg:min-w-0">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Event Type</th>
                <th className="px-3 py-3">Endpoint</th>
                <th className="px-3 py-3">Duration</th>
                <th className="px-3 py-3">Timestamp</th>
                <th className="px-3 py-3 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredDeliveries.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    No delivery attempts match your current filters.
                  </td>
                </tr>
              ) : (
                filteredDeliveries.map((dlv) => {
                  const isSelected = dlv.id === selectedId;
                  return (
                    <tr
                      key={dlv.id}
                      onClick={() => setSelectedId(dlv.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-indigo-50/70 dark:bg-indigo-500/10'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`tabular-nums inline-flex items-center rounded-md px-2 py-0.5 font-mono text-xs font-semibold ring-1 ring-inset ${getStatusClasses(
                              dlv.httpStatus
                            )}`}
                          >
                            {dlv.httpStatus}
                          </span>
                          <span className="tabular-nums text-xs text-slate-500 dark:text-slate-400">
                            #{dlv.attempt}/{dlv.maxAttempts}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                          {dlv.eventType}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {dlv.id}
                          {dlv.replayedFromId ? ` (replayed from ${dlv.replayedFromId})` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {dlv.endpointName}
                        </div>
                      </td>
                      <td className="tabular-nums px-4 py-3.5 font-mono text-xs text-slate-700 dark:text-slate-300">
                        {dlv.durationMs} ms
                      </td>
                      <td className="tabular-nums px-4 py-3.5 text-xs text-slate-600 dark:text-slate-400">
                        {dlv.timestamp}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedId(dlv.id);
                          }}
                          aria-label={`Inspect delivery ${dlv.id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <span>Details</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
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

      {/* Delivery Detail Drawer */}
      {selectedDelivery && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delivery-drawer-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setSelectedId(null)}
          />
          <div className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div className="min-w-0 pr-4">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`tabular-nums inline-flex items-center rounded-md px-2 py-0.5 font-mono text-xs font-semibold ring-1 ring-inset ${getStatusClasses(
                      selectedDelivery.httpStatus
                    )}`}
                  >
                    HTTP {selectedDelivery.httpStatus}
                  </span>
                  <h2
                    id="delivery-drawer-title"
                    title={selectedDelivery.eventType}
                    className="truncate font-mono text-base font-semibold text-slate-900 dark:text-white"
                  >
                    {selectedDelivery.eventType}
                  </h2>
                </div>
                <p
                  title={`${selectedDelivery.id} · ${selectedDelivery.endpointUrl}`}
                  className="mt-1 truncate font-mono text-xs text-slate-500 dark:text-slate-400"
                >
                  {selectedDelivery.id} &middot; {selectedDelivery.endpointUrl}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close delivery drawer"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              {/* Metadata summary */}
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                  <span className="block text-slate-500 dark:text-slate-400">Endpoint</span>
                  <span className="mt-0.5 block font-medium text-slate-900 dark:text-slate-100">
                    {selectedDelivery.endpointName}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500 dark:text-slate-400">Duration</span>
                  <span className="tabular-nums mt-0.5 block font-mono font-medium text-slate-900 dark:text-slate-100">
                    {selectedDelivery.durationMs} ms
                  </span>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <span className="block text-slate-500 dark:text-slate-400">Attempt</span>
                  <span className="tabular-nums mt-0.5 block font-medium text-slate-900 dark:text-slate-100">
                    {selectedDelivery.attempt} of {selectedDelivery.maxAttempts}
                  </span>
                </div>
              </div>

              {/* Request Headers */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Request Headers
                </h3>
                <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200 bg-slate-950 p-4 text-xs text-slate-100 dark:border-slate-800">
                  <dl className="space-y-1.5 font-mono">
                    {Object.entries(selectedDelivery.requestHeaders).map(([key, val]) => (
                      <div key={key} className="flex flex-col gap-0.5 sm:flex-row sm:gap-2">
                        <dt className="shrink-0 text-indigo-300">{key}:</dt>
                        <dd className="break-all text-slate-200">{val}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>

              {/* JSON Payload */}
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    JSON Payload
                  </h3>
                  <button
                    type="button"
                    onClick={() => handleCopyPayload(selectedDelivery.payload)}
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/10"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy JSON</span>
                  </button>
                </div>
                <pre className="mt-2 overflow-x-auto rounded-xl border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-emerald-300 dark:border-slate-800">
                  {JSON.stringify(selectedDelivery.payload, null, 2)}
                </pre>
              </div>

              {/* Response Body */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Response Body
                </h3>
                <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-200 dark:border-slate-800">
                  {selectedDelivery.responseBody}
                </pre>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4 dark:border-slate-800">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {selectedDelivery.timestamp}
              </span>
              <button
                type="button"
                onClick={() => handleReplay(selectedDelivery)}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-500"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Replay Delivery</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
