import React, { useMemo, useState } from 'react';
import {
  Activity,
  Check,
  ChevronDown,
  Copy,
  Database,
  Eye,
  Gauge,
  HardDrive,
  Search,
  Server,
  SlidersHorizontal,
} from 'lucide-react';
import { REGION_OPTIONS } from '../data/seed';
import { Cluster, ClusterStatus, Region } from '../types';
import { ClusterStatusBadge } from './StatusBadge';

interface ClustersViewProps {
  clusters: Cluster[];
  onInspect: (cluster: Cluster) => void;
  onScale: (cluster: Cluster) => void;
  onCopy: (text: string, label: string) => void;
  onOpenCreate: () => void;
}

export const ClustersView: React.FC<ClustersViewProps> = ({
  clusters,
  onInspect,
  onScale,
  onCopy,
  onOpenCreate,
}) => {
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState<'all' | Region>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ClusterStatus>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const kpis = useMemo(() => {
    const activeCount = clusters.filter((c) => c.status !== 'Maintenance').length;
    const totalUsedGb = clusters.reduce((sum, c) => sum + c.storageUsedGb, 0);
    const totalAllocGb = clusters.reduce((sum, c) => sum + c.storageTotalGb, 0);
    const totalQps = clusters.reduce((sum, c) => sum + c.qps, 0);
    const avgP99 =
      clusters.length > 0
        ? clusters.reduce((sum, c) => sum + c.p99LatencyMs, 0) / clusters.length
        : 0;

    return {
      activeCount,
      totalClusters: clusters.length,
      totalUsedTb: (totalUsedGb / 1024).toFixed(2),
      totalAllocTb: (totalAllocGb / 1024).toFixed(1),
      totalQps,
      avgP99: avgP99.toFixed(1),
    };
  }, [clusters]);

  const filteredClusters = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clusters.filter((c) => {
      const matchesSearch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.host.toLowerCase().includes(q) ||
        c.tier.toLowerCase().includes(q);
      const matchesRegion = regionFilter === 'all' || c.region === regionFilter;
      const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
      return matchesSearch && matchesRegion && matchesStatus;
    });
  }, [clusters, search, regionFilter, statusFilter]);

  const handleCopyHost = (cluster: Cluster) => {
    onCopy(`${cluster.host}:${cluster.port}`, 'Connection host');
    setCopiedId(cluster.id);
    setTimeout(() => setCopiedId((prev) => (prev === cluster.id ? null : prev)), 1500);
  };

  const resetFilters = () => {
    setSearch('');
    setRegionFilter('all');
    setStatusFilter('all');
  };

  return (
    <div className="space-y-6">
      {/* Fleet KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Active Clusters
            </span>
            <span className="w-8 h-8 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Server className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {kpis.activeCount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              / {kpis.totalClusters} total
            </span>
          </div>
          <p className="mt-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
            99.98% multi-AZ availability
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Storage
            </span>
            <span className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <HardDrive className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {kpis.totalUsedTb} TB
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              / {kpis.totalAllocTb} TB
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            NVMe SSD · AES-256 encrypted
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Queries/sec
            </span>
            <span className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {kpis.totalQps.toLocaleString()}
            </span>
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">+6.4%</span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Across primary & read replicas
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              P99 Latency
            </span>
            <span className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Gauge className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {kpis.avgP99} ms
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">fleet avg</span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            PgBouncer pooling active
          </p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 sm:p-3.5 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search clusters by name, host URL, or tier..."
            aria-label="Search clusters"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-600 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
          />
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2.5">
          <div className="relative">
            <select
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value as 'all' | Region)}
              aria-label="Filter by region"
              className="w-full sm:w-auto appearance-none rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-3 pr-8 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            >
              <option value="all">All Regions</option>
              {REGION_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.value}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>

          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ClusterStatus)}
              aria-label="Filter by status"
              className="w-full sm:w-auto appearance-none rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-3 pr-8 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            >
              <option value="all">All Statuses</option>
              <option value="Healthy">Healthy</option>
              <option value="Degraded">Degraded</option>
              <option value="Scaling">Scaling</option>
              <option value="Maintenance">Maintenance</option>
            </select>
            <ChevronDown
              className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      {/* Clusters List */}
      {filteredClusters.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center">
          <Database className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No matching Postgres clusters
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Try clearing your filters or provision a new cluster.
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={resetFilters}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Reset Filters
            </button>
            <button
              type="button"
              onClick={onOpenCreate}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-sky-600 hover:bg-sky-700 text-white"
            >
              Create Cluster
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop & Tablet Multi-Column Table (md and up) */}
          <div className="hidden md:block rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-2">Cluster</th>
                    <th className="py-3 px-2">Host URL</th>
                    <th className="py-3 px-2 hidden xl:table-cell">Version</th>
                    <th className="py-3 px-2 hidden xl:table-cell">Region</th>
                    <th className="py-3 px-2">CPU / RAM</th>
                    <th className="py-3 px-2">Status</th>
                    <th className="py-3 px-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                  {filteredClusters.map((cluster) => (
                    <tr
                      key={cluster.id}
                      className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-2">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {cluster.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 xl:whitespace-nowrap">
                          {cluster.tier} · {cluster.replicas} replica{cluster.replicas === 1 ? '' : 's'}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 xl:hidden">
                          PG {cluster.version} · {cluster.region}
                        </div>
                      </td>

                      <td className="py-3 px-2 max-w-[110px] xl:max-w-[135px]">
                        <div className="flex items-center gap-1 min-w-0">
                          <code
                            title={`${cluster.host}:${cluster.port}`}
                            className="text-xs font-mono text-slate-600 dark:text-slate-300 truncate"
                          >
                            {cluster.host}:{cluster.port}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleCopyHost(cluster)}
                            className="p-1.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                            title="Copy host URL"
                            aria-label={`Copy host URL for ${cluster.name}`}
                          >
                            {copiedId === cluster.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="py-3 px-2 whitespace-nowrap hidden xl:table-cell">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                          PG {cluster.version}
                        </span>
                      </td>

                      <td className="py-3 px-2 whitespace-nowrap hidden xl:table-cell">
                        <span className="text-xs font-mono text-slate-600 dark:text-slate-300">
                          {cluster.region}
                        </span>
                      </td>

                      <td className="py-3 px-2 min-w-[115px]">
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums">
                            <span className="w-6 text-slate-500 dark:text-slate-400">CPU</span>
                            <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  cluster.cpuPercent > 80 ? 'bg-rose-500' : 'bg-sky-500'
                                }`}
                                style={{ width: `${cluster.cpuPercent}%` }}
                              />
                            </div>
                            <span className="w-7 text-right text-slate-700 dark:text-slate-300">
                              {cluster.cpuPercent}%
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums">
                            <span className="w-6 text-slate-500 dark:text-slate-400">RAM</span>
                            <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  cluster.ramPercent > 80 ? 'bg-amber-500' : 'bg-indigo-500'
                                }`}
                                style={{ width: `${cluster.ramPercent}%` }}
                              />
                            </div>
                            <span className="w-7 text-right text-slate-700 dark:text-slate-300">
                              {cluster.ramPercent}%
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-2 whitespace-nowrap">
                        <ClusterStatusBadge status={cluster.status} />
                      </td>

                      <td className="py-3 px-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onInspect(cluster)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5 shrink-0" />
                            Inspect
                          </button>
                          <button
                            type="button"
                            onClick={() => onScale(cluster)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-700 transition-colors"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                            Scale
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Responsive Cards (< 768px) */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredClusters.map((cluster) => (
              <div
                key={cluster.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3
                      title={cluster.name}
                      className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate"
                    >
                      {cluster.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {cluster.tier} · {cluster.region}
                    </p>
                  </div>
                  <ClusterStatusBadge status={cluster.status} />
                </div>

                <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5">
                  <code
                    title={`${cluster.host}:${cluster.port}`}
                    className="text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate"
                  >
                    {cluster.host}:{cluster.port}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopyHost(cluster)}
                    className="relative text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 p-1.5 after:absolute after:-inset-2"
                    aria-label={`Copy host URL for ${cluster.name}`}
                  >
                    {copiedId === cluster.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md font-mono font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    PG {cluster.version}
                  </span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {cluster.qps.toLocaleString()} QPS · {cluster.p99LatencyMs}ms P99
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 mb-1">
                      <span>CPU</span>
                      <span>{cluster.cpuPercent}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          cluster.cpuPercent > 80 ? 'bg-rose-500' : 'bg-sky-500'
                        }`}
                        style={{ width: `${cluster.cpuPercent}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 mb-1">
                      <span>RAM</span>
                      <span>{cluster.ramPercent}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          cluster.ramPercent > 80 ? 'bg-amber-500' : 'bg-indigo-500'
                        }`}
                        style={{ width: `${cluster.ramPercent}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onInspect(cluster)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Inspect
                  </button>
                  <button
                    type="button"
                    onClick={() => onScale(cluster)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Scale
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
