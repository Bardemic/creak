import { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Eye,
  EyeOff,
  Gauge,
  Plus,
  Search,
  Webhook,
} from 'lucide-react';
import { EndpointStatus, WebhookEndpoint } from '../../types/hookforge';
import { formatNumber, maskSecret } from '../../utils/format';
import { Badge } from '../ui/Badge';
import { CopyButton } from '../ui/CopyButton';
import { Switch } from '../ui/Switch';
import { NewEndpointModal } from './NewEndpointModal';

interface EndpointsViewProps {
  endpoints: WebhookEndpoint[];
  onToggleEndpoint: (id: string, enabled: boolean) => void;
  onAddEndpoint: (endpoint: WebhookEndpoint) => void;
}

export function EndpointsView({
  endpoints,
  onToggleEndpoint,
  onAddEndpoint,
}: EndpointsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EndpointStatus>('all');
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({});
  const [modalOpen, setModalOpen] = useState(false);

  const kpis = useMemo(() => {
    const totalDeliveries = endpoints.reduce((acc, ep) => acc + ep.deliveries24h, 0);
    const activeList = endpoints.filter((ep) => ep.enabled);
    const avgSuccess =
      activeList.length > 0
        ? activeList.reduce((acc, ep) => acc + ep.deliveryRate, 0) / activeList.length
        : 0;
    const avgLatency =
      activeList.length > 0
        ? Math.round(
            activeList.reduce((acc, ep) => acc + ep.avgLatencyMs, 0) / activeList.length
          )
        : 0;

    return {
      totalDeliveries,
      avgSuccess,
      avgLatency,
      activeCount: activeList.length,
      totalCount: endpoints.length,
    };
  }, [endpoints]);

  const filteredEndpoints = useMemo(() => {
    const q = search.trim().toLowerCase();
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
  }, [endpoints, search, statusFilter]);

  const toggleReveal = (id: string) => {
    setRevealedSecrets((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Webhook Endpoints
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage outbound webhook destinations, signing secrets, and event subscriptions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 transition-colors"
        >
          <Plus className="h-4 w-4" />
          New Endpoint
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Deliveries (24h)
            </span>
            <Activity className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {formatNumber(kpis.totalDeliveries)}
            </span>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              +12.4%
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Success Rate
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {kpis.avgSuccess.toFixed(2)}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">SLA 99.5%</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Avg Latency
            </span>
            <Gauge className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {kpis.avgLatency} ms
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">p95: 340 ms</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Active Endpoints
            </span>
            <Webhook className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {kpis.activeCount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              of {kpis.totalCount} configured
            </span>
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search endpoints, URLs, or events..."
            aria-label="Search endpoints"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'active', 'degraded', 'disabled'] as const).map((status) => {
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-indigo-600'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {status}
              </button>
            );
          })}
        </div>
      </div>

      {/* Endpoints Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900/80">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
            <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th scope="col" className="px-4 py-3.5">
                  Endpoint
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Subscribed Events
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Delivery Rate
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Signing Secret
                </th>
                <th scope="col" className="px-4 py-3.5 text-right">
                  Enabled
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredEndpoints.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    No webhook endpoints match your current filters.
                  </td>
                </tr>
              ) : (
                filteredEndpoints.map((ep) => {
                  const isRevealed = Boolean(revealedSecrets[ep.id]);
                  const badgeVariant =
                    ep.status === 'active'
                      ? 'success'
                      : ep.status === 'degraded'
                        ? 'warning'
                        : 'neutral';

                  return (
                    <tr
                      key={ep.id}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-4 align-top">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {ep.name}
                          </span>
                          <Badge variant={badgeVariant} className="capitalize">
                            {ep.status}
                          </Badge>
                        </div>
                        <div className="mt-1 max-w-xs truncate font-mono text-xs text-slate-500 dark:text-slate-400">
                          {ep.url}
                        </div>
                      </td>

                      <td className="px-4 py-4 align-top">
                        <div className="flex max-w-xs flex-wrap gap-1.5">
                          {ep.events.slice(0, 3).map((ev) => (
                            <span
                              key={ev}
                              className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            >
                              {ev}
                            </span>
                          ))}
                          {ep.events.length > 3 && (
                            <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                              +{ep.events.length - 3} more
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-4 align-top whitespace-nowrap">
                        <div className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {ep.deliveryRate.toFixed(2)}%
                        </div>
                        <div className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {ep.avgLatencyMs} ms · {formatNumber(ep.deliveries24h)}/24h
                        </div>
                      </td>

                      <td className="px-4 py-4 align-top">
                        <div className="flex items-center gap-1.5">
                          <code className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {isRevealed ? ep.signingSecret : maskSecret(ep.signingSecret)}
                          </code>
                          <button
                            type="button"
                            onClick={() => toggleReveal(ep.id)}
                            aria-label={isRevealed ? 'Hide signing secret' : 'Reveal signing secret'}
                            title={isRevealed ? 'Hide secret' : 'Reveal secret'}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                          >
                            {isRevealed ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <CopyButton value={ep.signingSecret} label="Copy" />
                        </div>
                      </td>

                      <td className="px-4 py-4 align-top text-right">
                        <div className="inline-flex justify-end">
                          <Switch
                            checked={ep.enabled}
                            onChange={(checked) => onToggleEndpoint(ep.id, checked)}
                            label={`Toggle ${ep.name}`}
                          />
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

      <NewEndpointModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreate={onAddEndpoint}
      />
    </div>
  );
}
