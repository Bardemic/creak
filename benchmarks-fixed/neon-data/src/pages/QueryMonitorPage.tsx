import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  Clock,
  HardDrive,
  Radio,
  RefreshCw,
  Search,
  StopCircle,
  Terminal,
  Zap,
} from 'lucide-react';
import type { QueryRecord, QueryStatus, WarehouseTier } from '../types';
import { StatusBadge, getStatusTone } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { SqlBlock } from '../components/ui/SqlBlock';
import { formatBytesFromMb, formatMs, formatNumber } from '../utils/format';

interface QueryMonitorPageProps {
  queries: QueryRecord[];
  onCancelQuery: (queryId: string) => void;
  onSimulateNewQuery: () => void;
  livePulse: boolean;
  onToggleLivePulse: () => void;
  sqlFontSize: string;
  compactTables: boolean;
  onNotify: (title: string, description?: string, variant?: 'default' | 'success' | 'warning' | 'error') => void;
}

const STATUS_OPTIONS: Array<QueryStatus | 'all'> = [
  'all',
  'running',
  'queued',
  'succeeded',
  'failed',
];

const TIER_OPTIONS: Array<WarehouseTier | 'all'> = [
  'all',
  'Small',
  'Medium',
  'Large',
  'X-Large',
  '2X-Large',
];

export const QueryMonitorPage: React.FC<QueryMonitorPageProps> = ({
  queries,
  onCancelQuery,
  onSimulateNewQuery,
  livePulse,
  onToggleLivePulse,
  sqlFontSize,
  compactTables,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<QueryStatus | 'all'>('all');
  const [tierFilter, setTierFilter] = useState<WarehouseTier | 'all'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'slowest' | 'bytes'>('recent');
  const [selectedQueryId, setSelectedQueryId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = queries.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (tierFilter !== 'all' && item.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.sql.toLowerCase().includes(q) ||
        item.user.toLowerCase().includes(q) ||
        item.warehouse.toLowerCase().includes(q) ||
        item.clientApp.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'slowest') {
      return [...list].sort((a, b) => b.executionMs - a.executionMs);
    }
    if (sortBy === 'bytes') {
      return [...list].sort((a, b) => b.bytesScannedMb - a.bytesScannedMb);
    }
    return list;
  }, [queries, search, statusFilter, tierFilter, sortBy]);

  const selectedQuery = useMemo(
    () => queries.find((q) => q.id === selectedQueryId) ?? null,
    [queries, selectedQueryId]
  );

  const summary = useMemo(() => {
    const active = queries.filter((q) => q.status === 'running' || q.status === 'queued').length;
    const failed = queries.filter((q) => q.status === 'failed').length;
    const totalMb = queries.reduce((sum, q) => sum + q.bytesScannedMb, 0);
    const avgMs =
      queries.reduce((sum, q) => sum + q.executionMs, 0) / Math.max(queries.length, 1);
    return { active, failed, totalMb, avgMs };
  }, [queries]);

  const cellPad = compactTables ? 'py-2.5 px-2.5' : 'py-3 px-3';

  return (
    <div className="space-y-5">
      {/* Live Telemetry Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'Active / Queued',
            val: `${summary.active} queries`,
            icon: <Radio className="w-4 h-4 text-sky-500" />,
          },
          {
            label: 'Avg Execution Time',
            val: formatMs(summary.avgMs),
            icon: <Clock className="w-4 h-4 text-indigo-500" />,
          },
          {
            label: 'Total Bytes Scanned',
            val: formatBytesFromMb(summary.totalMb),
            icon: <HardDrive className="w-4 h-4 text-emerald-500" />,
          },
          {
            label: 'Failed in Window',
            val: `${summary.failed} errors`,
            icon: <AlertCircle className="w-4 h-4 text-rose-500" />,
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] p-3.5 flex items-center justify-between gap-3"
          >
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {card.label}
              </div>
              <div className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {card.val}
              </div>
            </div>
            <span className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800/80">
              {card.icon}
            </span>
          </div>
        ))}
      </div>

      {/* Filters & Live Stream Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_OPTIONS.map((st) => {
            const active = statusFilter === st;
            const count =
              st === 'all'
                ? queries.length
                : queries.filter((q) => q.status === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-white dark:bg-[#0f1623] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="capitalize">{st}</span>
                <span
                  className={`font-mono text-[10px] px-1.5 rounded ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onToggleLivePulse}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              livePulse
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] text-slate-600 dark:text-slate-400'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                livePulse ? 'bg-emerald-500 animate-pulse-dot' : 'bg-slate-400'
              }`}
            />
            {livePulse ? 'Live Tail On' : 'Live Tail Paused'}
          </button>

          <button
            type="button"
            onClick={onSimulateNewQuery}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-sky-500" />
            Poll Latest
          </button>
        </div>
      </div>

      {/* Search + Tier + Sort Row */}
      <div className="flex flex-col lg:flex-row gap-2.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SQL, query ID, user, or warehouse…"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-600 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
          <div className="relative sm:w-44">
            <select
              aria-label="Filter by warehouse tier"
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value as WarehouseTier | 'all')}
              className="w-full appearance-none rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] pl-3 pr-8 py-2 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40 cursor-pointer"
            >
              {TIER_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {t === 'all' ? 'All Warehouse Tiers' : `Tier: ${t}`}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>

          <div className="relative sm:w-44">
            <select
              aria-label="Sort queries"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'recent' | 'slowest' | 'bytes')}
              className="w-full appearance-none rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] pl-3 pr-8 py-2 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40 cursor-pointer"
            >
              <option value="recent">Sort: Most Recent</option>
              <option value="slowest">Sort: Slowest First</option>
              <option value="bytes">Sort: Most Bytes Scanned</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>
        </div>
      </div>

      {/* Queries Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                <th className="py-3 px-3">Query & SQL Preview</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 text-right">Duration</th>
                <th className="py-3 px-3 text-right">Scanned</th>
                <th className="py-3 px-3">Warehouse</th>
                <th className="py-3 px-3 hidden xl:table-cell">User</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center text-slate-600 dark:text-slate-400"
                  >
                    No warehouse queries match your current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((q) => {
                  const tone = getStatusTone(q.status);
                  const oneLineSql = q.sql.replace(/\s+/g, ' ').trim();
                  const isSlow = q.executionMs >= 10_000;
                  return (
                    <tr
                      key={q.id}
                      onClick={() => setSelectedQueryId(q.id)}
                      className="hover:bg-slate-50/90 dark:hover:bg-slate-800/35 transition-colors cursor-pointer group"
                    >
                      <td className={`${cellPad} max-w-[210px] xl:max-w-[280px]`}>
                        <div className="flex items-center gap-2">
                          <Terminal className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 group-hover:text-sky-500 shrink-0" />
                          <span className="font-mono text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                            {q.id}
                          </span>
                          <span className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            {q.startedAt}
                          </span>
                        </div>
                        <div
                          title={oneLineSql}
                          className="mt-1 font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate"
                        >
                          {oneLineSql}
                        </div>
                      </td>

                      <td className={cellPad}>
                        <StatusBadge
                          label={tone.label}
                          tone={tone.tone}
                          pulse={tone.pulse}
                        />
                      </td>

                      <td className={`${cellPad} text-right font-mono tabular-nums whitespace-nowrap`}>
                        <span
                          className={`font-semibold ${
                            isSlow
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {formatMs(q.executionMs)}
                        </span>
                        <div className="text-[10px] text-slate-600 dark:text-slate-400">
                          {q.credits.toFixed(4)} cr
                        </div>
                      </td>

                      <td className={`${cellPad} text-right font-mono tabular-nums whitespace-nowrap`}>
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {formatBytesFromMb(q.bytesScannedMb)}
                        </div>
                        <div className="text-[10px] text-slate-600 dark:text-slate-400">
                          {formatNumber(q.rowsReturned)} rows
                        </div>
                      </td>

                      <td className={cellPad}>
                        <div className="font-mono text-[11px] font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {q.warehouse}
                        </div>
                        <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-300">
                          {q.tier}
                        </span>
                      </td>

                      <td className={`${cellPad} max-w-[140px] hidden xl:table-cell`}>
                        <div
                          title={q.user}
                          className="text-slate-800 dark:text-slate-200 font-medium truncate"
                        >
                          {q.user}
                        </div>
                        <div
                          title={q.clientApp}
                          className="text-[11px] text-slate-600 dark:text-slate-400 truncate tabular-nums"
                        >
                          {q.clientApp}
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

      {/* SQL Preview & Execution Profile Modal */}
      <Modal
        open={Boolean(selectedQuery)}
        onClose={() => setSelectedQueryId(null)}
        title={selectedQuery ? `Query Inspector · ${selectedQuery.id}` : ''}
        subtitle={
          selectedQuery
            ? `${selectedQuery.warehouse} (${selectedQuery.tier}) · Executed by ${selectedQuery.user} via ${selectedQuery.clientApp}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
        footer={
          selectedQuery && (
            <div className="w-full flex items-center justify-between gap-2">
              <div>
                {(selectedQuery.status === 'running' || selectedQuery.status === 'queued') && (
                  <button
                    type="button"
                    onClick={() => {
                      onCancelQuery(selectedQuery.id);
                      setSelectedQueryId(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                  >
                    <StopCircle className="w-3.5 h-3.5" />
                    Cancel Query
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedQueryId(null)}
                className="px-4 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>
          )
        }
      >
        {selectedQuery && (
          <div className="space-y-5">
            {/* Error Banner if Failed */}
            {selectedQuery.errorMessage && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Execution Failed</div>
                  <div className="mt-0.5 font-mono text-[11px]">
                    {selectedQuery.errorMessage}
                  </div>
                </div>
              </div>
            )}

            {/* Key Profile Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Duration', val: formatMs(selectedQuery.executionMs) },
                { label: 'Bytes Scanned', val: formatBytesFromMb(selectedQuery.bytesScannedMb) },
                {
                  label: 'Partition Pruning',
                  val:
                    selectedQuery.partitionsTotal > 0
                      ? `${selectedQuery.partitionsScanned}/${selectedQuery.partitionsTotal}`
                      : 'N/A',
                },
                { label: 'Result Cache Hit', val: `${selectedQuery.cacheHitPct}%` },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3"
                >
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {stat.label}
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {stat.val}
                  </div>
                </div>
              ))}
            </div>

            {/* Execution Timing Breakdown */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-2 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 min-w-0">
                  <Zap className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  Execution Profile Breakdown
                </span>
                <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                  {selectedQuery.credits.toFixed(4)} credits consumed
                </span>
              </div>

              {(() => {
                const b = selectedQuery.breakdown;
                const total = Math.max(
                  b.compileMs + b.queueMs + b.ioMs + b.computeMs + b.transferMs,
                  1
                );
                const segments = [
                  { label: 'Compile', ms: b.compileMs, color: 'bg-slate-400' },
                  { label: 'Queue Wait', ms: b.queueMs, color: 'bg-amber-500' },
                  { label: 'Remote I/O', ms: b.ioMs, color: 'bg-indigo-500' },
                  { label: 'Compute', ms: b.computeMs, color: 'bg-sky-500' },
                  { label: 'Transfer', ms: b.transferMs, color: 'bg-emerald-500' },
                ];
                return (
                  <div className="space-y-2">
                    <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
                      {segments.map((seg) =>
                        seg.ms > 0 ? (
                          <div
                            key={seg.label}
                            className={`${seg.color} h-full`}
                            style={{ width: `${(seg.ms / total) * 100}%` }}
                            title={`${seg.label}: ${formatMs(seg.ms)}`}
                          />
                        ) : null
                      )}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {segments.map((seg) => (
                        <span key={seg.label} className="inline-flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${seg.color}`} />
                          {seg.label}:{' '}
                          <strong className="text-slate-700 dark:text-slate-200">
                            {formatMs(seg.ms)}
                          </strong>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Full SQL Statement */}
            <SqlBlock
              sql={selectedQuery.sql}
              fontSize={sqlFontSize}
              title={`Statement · ${selectedQuery.id}`}
              onCopied={() =>
                onNotify('Query SQL copied', `Copied ${selectedQuery.id}`, 'success')
              }
            />
          </div>
        )}
      </Modal>
    </div>
  );
};
