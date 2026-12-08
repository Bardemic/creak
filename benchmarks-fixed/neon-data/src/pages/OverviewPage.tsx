import React from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Clock,
  Cpu,
  Flame,
  Pause,
  Play,
  Server,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  DataIncident,
  TimeRange,
  WarehouseCluster,
} from '../types';
import { KPI_BY_RANGE, TELEMETRY_BY_RANGE } from '../data/mockData';
import { MiniSparkline } from '../components/charts/MiniSparkline';
import { QueryTelemetryChart } from '../components/charts/QueryTelemetryChart';
import { StatusBadge, getStatusTone } from '../components/ui/StatusBadge';

interface OverviewPageProps {
  timeRange: TimeRange;
  onTimeRangeChange: (range: TimeRange) => void;
  clusters: WarehouseCluster[];
  onToggleCluster: (clusterId: string) => void;
  incidents: DataIncident[];
  onUpdateIncidentStatus: (incidentId: string, nextStatus: 'acknowledged' | 'resolved') => void;
  onJumpToAsset: (assetName: string, assetType: 'table' | 'pipeline') => void;
  onGoToQueries: () => void;
}

const TIME_RANGES: TimeRange[] = ['1h', '6h', '24h', '7d', '30d'];

export const OverviewPage: React.FC<OverviewPageProps> = ({
  timeRange,
  onTimeRangeChange,
  clusters,
  onToggleCluster,
  incidents,
  onUpdateIncidentStatus,
  onJumpToAsset,
  onGoToQueries,
}) => {
  const kpis = KPI_BY_RANGE[timeRange];
  const telemetry = TELEMETRY_BY_RANGE[timeRange];

  const activeClustersCount = clusters.filter(
    (c) => c.state === 'running' || c.state === 'scaling'
  ).length;
  const totalBurnRate = clusters
    .filter((c) => c.state !== 'suspended')
    .reduce((acc, c) => acc + c.creditsPerHour, 0);

  return (
    <div className="space-y-6">
      {/* Header Controls Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse-dot" />
          <span>Live telemetry synced 4s ago</span>
          <span className="hidden sm:inline text-slate-300 dark:text-slate-700">·</span>
          <span className="hidden sm:inline font-mono">
            {activeClustersCount}/{clusters.length} clusters active ({totalBurnRate} cr/hr)
          </span>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
            Window:
          </span>
          <div
            className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] p-0.5"
            role="group"
            aria-label="Time range selector"
          >
            {TIME_RANGES.map((range) => {
              const active = timeRange === range;
              return (
                <button
                  key={range}
                  type="button"
                  onClick={() => onTimeRangeChange(range)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {range}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const iconMap: Record<string, React.ReactNode> = {
            credits: <Flame className="w-4 h-4 text-amber-500" />,
            queries: <Cpu className="w-4 h-4 text-sky-500" />,
            sla: <ShieldCheck className="w-4 h-4 text-emerald-500" />,
            freshness: <Clock className="w-4 h-4 text-indigo-500" />,
          };
          return (
            <div
              key={kpi.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] p-4 flex flex-col justify-between gap-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </span>
                <span className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80">
                  {iconMap[kpi.id]}
                </span>
              </div>

              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                    {kpi.value}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-0.5 text-[11px] font-mono font-semibold ${
                        kpi.deltaPositive
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {kpi.delta.startsWith('-') ? (
                        <TrendingDown className="w-3 h-3 shrink-0" />
                      ) : (
                        <TrendingUp className="w-3 h-3 shrink-0" />
                      )}
                      {kpi.delta}
                    </span>
                    <span
                      title={kpi.subtext}
                      className="text-[11px] text-slate-600 dark:text-slate-400 truncate"
                    >
                      {kpi.subtext}
                    </span>
                  </div>
                </div>
                <MiniSparkline data={kpi.sparkline} positive={kpi.deltaPositive} />
              </div>
            </div>
          );
        })}
      </section>

      {/* Main Query Telemetry Chart */}
      <QueryTelemetryChart data={telemetry} />

      {/* Bottom 2-Column Section: Warehouse Clusters + Data Quality Incidents */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Active Warehouse Clusters */}
        <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] overflow-hidden flex flex-col">
          <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 min-w-0">
              <Server className="w-4 h-4 text-sky-500 shrink-0" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Active Warehouse Clusters
              </h3>
            </div>
            <button
              type="button"
              onClick={onGoToQueries}
              className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              View queries
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {clusters.map((cluster) => {
              const badge = getStatusTone(cluster.state);
              const isSuspended = cluster.state === 'suspended';
              const utilBarColor =
                cluster.utilizationPct >= 85
                  ? 'bg-rose-500'
                  : cluster.utilizationPct >= 65
                  ? 'bg-amber-500'
                  : 'bg-sky-500';

              return (
                <div
                  key={cluster.id}
                  className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {cluster.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-300">
                        {cluster.tier}
                      </span>
                      <StatusBadge
                        label={badge.label}
                        tone={badge.tone}
                        pulse={badge.pulse}
                        size="xs"
                      />
                    </div>
                    <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums flex-wrap">
                      <span>
                        Nodes: <strong className="text-slate-700 dark:text-slate-200">{cluster.nodesActive}/{cluster.nodesMax}</strong>
                      </span>
                      <span>
                        Active: <strong className="text-slate-700 dark:text-slate-200">{cluster.activeQueries}</strong>
                      </span>
                      <span>
                        Queued:{' '}
                        <strong
                          className={
                            cluster.queuedQueries > 0
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-700 dark:text-slate-200'
                          }
                        >
                          {cluster.queuedQueries}
                        </strong>
                      </span>
                      <span>{cluster.creditsPerHour} cr/hr</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 sm:w-52 justify-between sm:justify-end">
                    <div className="flex-1 sm:w-28">
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400 mb-1">
                        <span>CPU/Mem</span>
                        <span>{cluster.utilizationPct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-[width] duration-300 ${utilBarColor}`}
                          style={{ width: `${cluster.utilizationPct}%` }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleCluster(cluster.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                        isSuspended
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      {isSuspended ? (
                        <>
                          <Play className="w-3 h-3 shrink-0" />
                          Resume
                        </>
                      ) : (
                        <>
                          <Pause className="w-3 h-3 shrink-0" />
                          Suspend
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Data Quality Incidents */}
        <div
          id="incidents-panel"
          className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] overflow-hidden flex flex-col"
        >
          <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent Data Quality Incidents
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
              {incidents.filter((i) => i.status !== 'resolved').length} active
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 flex-1">
            {incidents.map((inc) => {
              const sev = getStatusTone(inc.severity);
              const stat = getStatusTone(inc.status);
              return (
                <div
                  key={inc.id}
                  className="p-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                        {inc.id}
                      </span>
                      <StatusBadge label={sev.label} tone={sev.tone} size="xs" />
                      <StatusBadge label={stat.label} tone={stat.tone} size="xs" dot={false} />
                    </div>
                    <span className="text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap tabular-nums">
                      {inc.detectedAt}
                    </span>
                  </div>

                  <p className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {inc.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {inc.summary}
                  </p>

                  <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => onJumpToAsset(inc.asset, inc.assetType)}
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      {inc.asset}
                      <ArrowUpRight className="w-3 h-3 shrink-0" />
                    </button>

                    <div className="flex items-center gap-1.5">
                      {inc.status === 'open' && (
                        <button
                          type="button"
                          onClick={() => onUpdateIncidentStatus(inc.id, 'acknowledged')}
                          className="px-2 py-1 rounded-md text-[11px] font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          Acknowledge
                        </button>
                      )}
                      {inc.status !== 'resolved' && (
                        <button
                          type="button"
                          onClick={() => onUpdateIncidentStatus(inc.id, 'resolved')}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors cursor-pointer"
                        >
                          <Check className="w-3 h-3 shrink-0" />
                          Resolve
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
