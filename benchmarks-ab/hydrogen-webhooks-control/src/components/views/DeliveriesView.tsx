import { useMemo, useState } from 'react';
import {
  Clock,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { DeliveryStatusCategory, WebhookDelivery } from '../../types/hookforge';
import { formatRelativeTime, formatTimestamp } from '../../utils/format';
import { Badge, getHttpStatusVariant } from '../ui/Badge';
import { CopyButton } from '../ui/CopyButton';

interface DeliveriesViewProps {
  deliveries: WebhookDelivery[];
  onReplayDelivery: (delivery: WebhookDelivery) => WebhookDelivery;
}

export function DeliveriesView({ deliveries, onReplayDelivery }: DeliveriesViewProps) {
  const [search, setSearch] = useState('');
  const [statusCategory, setStatusCategory] = useState<DeliveryStatusCategory>('all');
  const [endpointFilter, setEndpointFilter] = useState<string>('all');
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<string | null>(null);
  const [replayingId, setReplayingId] = useState<string | null>(null);

  const endpointOptions = useMemo(() => {
    const names = Array.from(new Set(deliveries.map((d) => d.endpointName)));
    return names.sort();
  }, [deliveries]);

  const filteredDeliveries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deliveries.filter((d) => {
      if (statusCategory === '2xx' && (d.httpStatus < 200 || d.httpStatus >= 300)) return false;
      if (statusCategory === '4xx' && (d.httpStatus < 400 || d.httpStatus >= 500)) return false;
      if (statusCategory === '5xx' && d.httpStatus < 500) return false;
      if (endpointFilter !== 'all' && d.endpointName !== endpointFilter) return false;
      if (!q) return true;
      return (
        d.id.toLowerCase().includes(q) ||
        d.eventType.toLowerCase().includes(q) ||
        d.endpointName.toLowerCase().includes(q) ||
        String(d.httpStatus).includes(q)
      );
    });
  }, [deliveries, search, statusCategory, endpointFilter]);

  const selectedDelivery = useMemo(
    () => deliveries.find((d) => d.id === selectedDeliveryId) ?? null,
    [deliveries, selectedDeliveryId]
  );

  const handleReplay = (delivery: WebhookDelivery) => {
    setReplayingId(delivery.id);
    window.setTimeout(() => {
      const replayed = onReplayDelivery(delivery);
      setReplayingId(null);
      setSelectedDeliveryId(replayed.id);
    }, 350);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Delivery Logs
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Inspect outbound webhook attempts, request signatures, payloads, and replay failed events.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search event, ID, or status..."
              aria-label="Search deliveries"
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <select
            value={endpointFilter}
            onChange={(e) => setEndpointFilter(e.target.value)}
            aria-label="Filter by endpoint"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">All Endpoints</option>
            {endpointOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', '2xx', '4xx', '5xx'] as const).map((cat) => {
            const active = statusCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setStatusCategory(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium uppercase transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-indigo-600'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {cat === 'all' ? 'All Status' : cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900/80">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
            <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th scope="col" className="px-4 py-3.5">
                  Status
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Event Type
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Endpoint
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Duration
                </th>
                <th scope="col" className="px-4 py-3.5 text-right">
                  Timestamp
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredDeliveries.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    No deliveries match your filter criteria.
                  </td>
                </tr>
              ) : (
                filteredDeliveries.map((del) => {
                  const isSelected = del.id === selectedDeliveryId;
                  return (
                    <tr
                      key={del.id}
                      onClick={() => setSelectedDeliveryId(del.id)}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedDeliveryId(del.id);
                        }
                      }}
                      className={`cursor-pointer transition-colors focus-visible:bg-indigo-50/60 focus-visible:outline-none dark:focus-visible:bg-indigo-500/10 ${
                        isSelected
                          ? 'bg-indigo-50/70 dark:bg-indigo-500/10'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Badge variant={getHttpStatusVariant(del.httpStatus)}>
                            <span className="font-mono">{del.httpStatus}</span>
                          </Badge>
                          {del.replayedFromId && (
                            <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                              Replayed
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                          {del.eventType}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                          {del.id}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {del.endpointName}
                        </div>
                        <div className="max-w-xs truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {del.endpointUrl}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {del.durationMs} ms
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          {formatTimestamp(del.timestamp)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {formatRelativeTime(del.timestamp)}
                        </div>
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
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs"
            onClick={() => setSelectedDeliveryId(null)}
          />
          <div className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950">
            {/* Drawer Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant={getHttpStatusVariant(selectedDelivery.httpStatus)}>
                    <span className="font-mono">HTTP {selectedDelivery.httpStatus}</span>
                  </Badge>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {selectedDelivery.id}
                  </span>
                </div>
                <h2
                  id="delivery-drawer-title"
                  className="mt-2 font-mono text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  {selectedDelivery.eventType}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {selectedDelivery.endpointName} · Attempt {selectedDelivery.attempt} of{' '}
                  {selectedDelivery.maxAttempts}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedDeliveryId(null)}
                aria-label="Close delivery drawer"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              {/* Metadata bar */}
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900/70">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Latency</span>
                  <div className="mt-0.5 flex items-center gap-1.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    {selectedDelivery.durationMs} ms
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Delivered At</span>
                  <div className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                    {formatTimestamp(selectedDelivery.timestamp)}
                  </div>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500 dark:text-slate-400">Destination</span>
                  <div className="mt-0.5 truncate font-mono text-[11px] text-slate-700 dark:text-slate-300">
                    {selectedDelivery.endpointUrl}
                  </div>
                </div>
              </div>

              {/* Request Headers */}
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Request Headers
                  </h3>
                  <CopyButton
                    value={JSON.stringify(selectedDelivery.requestHeaders, null, 2)}
                    label="Copy"
                  />
                </div>
                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50 font-mono text-xs dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/70">
                  {Object.entries(selectedDelivery.requestHeaders).map(([key, val]) => (
                    <div key={key} className="flex flex-col gap-0.5 px-3.5 py-2 sm:flex-row sm:gap-3">
                      <span className="shrink-0 font-semibold text-slate-700 dark:text-slate-300 sm:w-44">
                        {key}
                      </span>
                      <span className="break-all text-slate-600 dark:text-slate-400">{val}</span>
                    </div>
                  ))}
                </div>
              </section>

              {/* JSON Payload */}
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    JSON Payload
                  </h3>
                  <CopyButton
                    value={JSON.stringify(selectedDelivery.payload, null, 2)}
                    label="Copy JSON"
                  />
                </div>
                <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100 dark:border-slate-800">
                  {JSON.stringify(selectedDelivery.payload, null, 2)}
                </pre>
              </section>

              {/* Response Body */}
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Response Body
                  </h3>
                  <CopyButton value={selectedDelivery.responseBody} label="Copy" />
                </div>
                <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-900 p-4 font-mono text-xs leading-relaxed text-emerald-300 dark:border-slate-800">
                  {selectedDelivery.responseBody}
                </pre>
              </section>
            </div>

            {/* Drawer Footer */}
            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/80">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {selectedDelivery.replayedFromId
                  ? `Replayed from ${selectedDelivery.replayedFromId}`
                  : 'Re-send with identical payload & fresh signature'}
              </span>
              <button
                type="button"
                disabled={replayingId === selectedDelivery.id}
                onClick={() => handleReplay(selectedDelivery)}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                {replayingId === selectedDelivery.id ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    Replaying...
                  </>
                ) : (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" />
                    Replay Delivery
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
