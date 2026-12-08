import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Filter,
  GitBranch,
  Play,
  Plus,
  RefreshCw,
  Search,
  Terminal,
} from 'lucide-react';
import type { Pipeline, PipelineStatus } from '../types';
import { StatusBadge, getStatusTone } from '../components/ui/StatusBadge';
import { Drawer } from '../components/ui/Drawer';
import { Modal } from '../components/ui/Modal';
import { formatBytesFromMb, formatDuration, formatNumber } from '../utils/format';
import { useClipboard } from '../hooks/useClipboard';

interface PipelinesPageProps {
  pipelines: Pipeline[];
  selectedPipelineId: string | null;
  onSelectPipeline: (id: string | null) => void;
  onTriggerSync: (pipelineIds: string[], mode: 'Incremental' | 'Full Refresh' | 'Backfill 7d') => void;
  onCreatePipeline: (pipeline: Omit<Pipeline, 'id' | 'lastRunAt' | 'lastRunId' | 'durationSec' | 'rowsProcessed' | 'bytesProcessedMb' | 'creditsUsed' | 'stages' | 'logs'>) => void;
  compactTables: boolean;
  newModalOpen: boolean;
  onSetNewModalOpen: (open: boolean) => void;
  syncModalOpen: boolean;
  onSetSyncModalOpen: (open: boolean) => void;
  onNotify: (title: string, description?: string, variant?: 'default' | 'success' | 'warning' | 'error') => void;
}

const STATUS_FILTERS: Array<{ id: PipelineStatus | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'succeeded', label: 'Succeeded' },
  { id: 'running', label: 'Running' },
  { id: 'warning', label: 'Warning' },
  { id: 'failed', label: 'Failed' },
  { id: 'paused', label: 'Paused' },
];

export const PipelinesPage: React.FC<PipelinesPageProps> = ({
  pipelines,
  selectedPipelineId,
  onSelectPipeline,
  onTriggerSync,
  onCreatePipeline,
  compactTables,
  newModalOpen,
  onSetNewModalOpen,
  syncModalOpen,
  onSetSyncModalOpen,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<PipelineStatus | 'all'>('all');
  const [engineFilter, setEngineFilter] = useState<string>('all');

  // Run Inspector local log filter
  const [logLevel, setLogLevel] = useState<'ALL' | 'INFO' | 'WARN' | 'ERROR'>('ALL');
  const [logSearch, setLogSearch] = useState('');
  const { copiedKey, copy } = useClipboard();

  // New Pipeline form state
  const [newName, setNewName] = useState('');
  const [newSource, setNewSource] = useState('Postgres CDC (Orders)');
  const [newDestination, setNewDestination] = useState('raw.orders_cdc');
  const [newEngine, setNewEngine] = useState<Pipeline['engine']>('Fivetran');
  const [newSchedule, setNewSchedule] = useState('Every 15 min');
  const [newWarehouse, setNewWarehouse] = useState('WH_INGEST_S');
  const [newOwner, setNewOwner] = useState('Maya Lin');

  // Trigger Sync modal state
  const [selectedSyncIds, setSelectedSyncIds] = useState<string[]>(['pipe-salesforce-crm']);
  const [syncMode, setSyncMode] = useState<'Incremental' | 'Full Refresh' | 'Backfill 7d'>('Incremental');

  const engines = useMemo(
    () => Array.from(new Set(pipelines.map((p) => p.engine))),
    [pipelines]
  );

  const countsByStatus = useMemo(() => {
    const map: Record<string, number> = { all: pipelines.length };
    for (const p of pipelines) {
      map[p.status] = (map[p.status] ?? 0) + 1;
    }
    return map;
  }, [pipelines]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pipelines.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (engineFilter !== 'all' && p.engine !== engineFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.source.toLowerCase().includes(q) ||
        p.destination.toLowerCase().includes(q) ||
        p.owner.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [pipelines, search, statusFilter, engineFilter]);

  const selectedPipeline = useMemo(
    () => pipelines.find((p) => p.id === selectedPipelineId) ?? null,
    [pipelines, selectedPipelineId]
  );

  const filteredLogs = useMemo(() => {
    if (!selectedPipeline) return [];
    const q = logSearch.trim().toLowerCase();
    return selectedPipeline.logs.filter((l) => {
      if (logLevel !== 'ALL' && l.level !== logLevel) return false;
      if (!q) return true;
      return (
        l.message.toLowerCase().includes(q) ||
        l.stage.toLowerCase().includes(q)
      );
    });
  }, [selectedPipeline, logLevel, logSearch]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    if (!cleaned) {
      onNotify('Pipeline name required', 'Enter a valid pipeline identifier.', 'warning');
      return;
    }
    const initials = newOwner
      .split(' ')
      .map((s) => s[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);

    const cronMap: Record<string, string> = {
      'Every 15 min': '*/15 * * * *',
      'Hourly at :00': '0 * * * *',
      'Every 6 hours': '0 */6 * * *',
      'Daily at 02:00 UTC': '0 2 * * *',
    };

    onCreatePipeline({
      name: cleaned,
      source: newSource.trim() || 'Custom API',
      destination: newDestination.trim() || `raw.${cleaned}`,
      engine: newEngine,
      status: 'running',
      schedule: newSchedule,
      cron: cronMap[newSchedule] ?? '0 * * * *',
      owner: newOwner,
      ownerInitials: initials || 'ML',
      warehouse: newWarehouse,
      slaTargetMins: 20,
      tags: ['custom', newEngine.toLowerCase().replace(/\s+/g, '-')],
    });
    setNewName('');
    onSetNewModalOpen(false);
  };

  const toggleSyncSelection = (id: string) => {
    setSelectedSyncIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleConfirmSync = () => {
    if (selectedSyncIds.length === 0) {
      onNotify('Select at least one pipeline', undefined, 'warning');
      return;
    }
    onTriggerSync(selectedSyncIds, syncMode);
    onSetSyncModalOpen(false);
  };

  const cellPad = compactTables ? 'py-2.5 px-2.5' : 'py-3 px-3';

  return (
    <div className="space-y-5">
      {/* Top Action & Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.id;
            const count = countsByStatus[f.id] ?? 0;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-white dark:bg-[#0f1623] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <span>{f.label}</span>
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.2 rounded ${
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

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onSetSyncModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f1623] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-sky-500" />
            Trigger Sync
          </button>
          <button
            type="button"
            onClick={() => onSetNewModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Pipeline
          </button>
        </div>
      </div>

      {/* Search + Engine Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by name, source, owner, or tag…"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-600 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          />
        </div>
        <div className="relative sm:w-44">
          <Filter className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            aria-label="Filter by engine"
            value={engineFilter}
            onChange={(e) => setEngineFilter(e.target.value)}
            className="w-full appearance-none rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] pl-8 pr-8 py-2 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40 cursor-pointer"
          >
            <option value="all">All Engines</option>
            {engines.map((eng) => (
              <option key={eng} value={eng}>
                {eng}
              </option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
        </div>
      </div>

      {/* Pipelines Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1623] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                <th className="py-3 px-3">Pipeline / Flow</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 hidden xl:table-cell">Schedule</th>
                <th className="py-3 px-3">Duration</th>
                <th className="py-3 px-3 text-right">Rows</th>
                <th className="py-3 px-3 hidden xl:table-cell">Owner</th>
                <th className="py-3 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-slate-600 dark:text-slate-400"
                  >
                    No pipelines match the active filters.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const tone = getStatusTone(p.status);
                  const flowLabel = `${p.source} → ${p.destination}`;
                  return (
                    <tr
                      key={p.id}
                      onClick={() => onSelectPipeline(p.id)}
                      className="hover:bg-slate-50/90 dark:hover:bg-slate-800/35 transition-colors cursor-pointer group"
                    >
                      <td className={`${cellPad} max-w-[205px] xl:max-w-[260px]`}>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <GitBranch className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 group-hover:text-sky-500 transition-colors shrink-0" />
                          <span
                            title={p.name}
                            className="font-mono font-semibold text-slate-900 dark:text-slate-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 truncate"
                          >
                            {p.name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-slate-600 dark:text-slate-300 shrink-0">
                            {p.engine}
                          </span>
                        </div>
                        <div
                          title={flowLabel}
                          className="mt-1 flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400 font-mono min-w-0"
                        >
                          <span className="truncate">{p.source}</span>
                          <ArrowRight className="w-3 h-3 shrink-0 text-slate-500 dark:text-slate-400" />
                          <span className="truncate text-slate-700 dark:text-slate-300">
                            {p.destination}
                          </span>
                        </div>
                      </td>

                      <td className={cellPad}>
                        <StatusBadge
                          label={tone.label}
                          tone={tone.tone}
                          pulse={tone.pulse}
                        />
                        <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {p.lastRunAt}
                        </div>
                      </td>

                      <td className={`${cellPad} hidden xl:table-cell`}>
                        <div className="text-slate-700 dark:text-slate-200 font-medium whitespace-nowrap">
                          {p.schedule}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap tabular-nums">
                          {p.cron}
                        </div>
                      </td>

                      <td className={`${cellPad} font-mono tabular-nums whitespace-nowrap`}>
                        <div className="text-slate-800 dark:text-slate-200 font-medium">
                          {formatDuration(p.durationSec)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                          {p.creditsUsed.toFixed(2)} cr
                        </div>
                      </td>

                      <td className={`${cellPad} text-right font-mono tabular-nums whitespace-nowrap`}>
                        <div className="text-slate-800 dark:text-slate-200 font-medium">
                          {formatNumber(p.rowsProcessed)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                          {formatBytesFromMb(p.bytesProcessedMb)}
                        </div>
                      </td>

                      <td className={`${cellPad} hidden xl:table-cell`}>
                        <div className="flex items-center gap-1.5">
                          <span className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-[10px] font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                            {p.ownerInitials}
                          </span>
                          <span className="text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {p.owner}
                          </span>
                        </div>
                      </td>

                      <td
                        className={`${cellPad} text-right`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={p.status === 'running'}
                          onClick={() => onTriggerSync([p.id], 'Incremental')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-sky-900/30 hover:border-sky-500/40 hover:text-sky-600 dark:hover:text-sky-300 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3 h-3 shrink-0" />
                          Run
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

      {/* Run Inspector Slide-Over Drawer */}
      <Drawer
        open={Boolean(selectedPipeline)}
        onClose={() => onSelectPipeline(null)}
        title={selectedPipeline?.name ?? ''}
        subtitle={
          selectedPipeline
            ? `${selectedPipeline.lastRunId} · ${selectedPipeline.source} → ${selectedPipeline.destination}`
            : undefined
        }
        badge={
          selectedPipeline ? (
            <StatusBadge
              label={getStatusTone(selectedPipeline.status).label}
              tone={getStatusTone(selectedPipeline.status).tone}
              pulse={getStatusTone(selectedPipeline.status).pulse}
            />
          ) : null
        }
        headerActions={
          selectedPipeline && (
            <button
              type="button"
              disabled={selectedPipeline.status === 'running'}
              onClick={() => onTriggerSync([selectedPipeline.id], 'Incremental')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white transition-colors cursor-pointer"
            >
              <Play className="w-3 h-3" />
              Trigger Run
            </button>
          )
        }
      >
        {selectedPipeline && (
          <div className="space-y-6">
            {/* Run Summary Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Duration', val: formatDuration(selectedPipeline.durationSec) },
                { label: 'Rows Processed', val: formatNumber(selectedPipeline.rowsProcessed) },
                { label: 'Data Volume', val: formatBytesFromMb(selectedPipeline.bytesProcessedMb) },
                { label: 'Compute Cost', val: `${selectedPipeline.creditsUsed.toFixed(2)} cr` },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3"
                >
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {m.label}
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {m.val}
                  </div>
                </div>
              ))}
            </div>

            {/* Stage Timeline Gantt */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-sky-500" />
                  Stage Execution Timeline
                </h4>
                <span className="text-[11px] font-mono text-slate-400">
                  Warehouse: {selectedPipeline.warehouse}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
                {selectedPipeline.stages.map((st) => {
                  const totalDur = Math.max(selectedPipeline.durationSec, 1);
                  const leftPct = Math.min(92, (st.offsetSec / totalDur) * 100);
                  const widthPct = Math.max(
                    st.durationSec > 0 ? (st.durationSec / totalDur) * 100 : 3,
                    4
                  );
                  const stTone = getStatusTone(st.status);
                  const barColor =
                    st.status === 'failed'
                      ? 'bg-rose-500'
                      : st.status === 'warning'
                      ? 'bg-amber-500'
                      : st.status === 'running'
                      ? 'bg-sky-500 animate-pulse'
                      : st.status === 'pending'
                      ? 'bg-slate-300 dark:bg-slate-700'
                      : 'bg-emerald-500';

                  return (
                    <div key={st.id} className="p-3 bg-white dark:bg-[#0f1623]">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {st.name}
                          </span>
                          <StatusBadge
                            label={stTone.label}
                            tone={stTone.tone}
                            pulse={stTone.pulse}
                            size="xs"
                          />
                        </div>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                          {st.durationSec > 0 ? formatDuration(st.durationSec) : '—'}
                        </span>
                      </div>

                      <div className="mt-2 h-2 rounded-full bg-slate-100 dark:bg-slate-800/90 relative overflow-hidden">
                        <div
                          className={`absolute top-0 bottom-0 rounded-full ${barColor}`}
                          style={{
                            left: `${leftPct}%`,
                            width: `${Math.min(100 - leftPct, widthPct)}%`,
                          }}
                        />
                      </div>

                      <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {st.detail}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Execution Logs */}
            <div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-sky-500" />
                  Run Execution Logs
                </h4>
                <div className="flex items-center gap-1.5">
                  {(['ALL', 'INFO', 'WARN', 'ERROR'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setLogLevel(lvl)}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold cursor-pointer ${
                        logLevel === lvl
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={async () => {
                      const raw = filteredLogs
                        .map((l) => `[${l.timestamp}] ${l.level} (${l.stage}): ${l.message}`)
                        .join('\n');
                      const ok = await copy(raw, 'logs');
                      if (ok) onNotify('Logs copied to clipboard');
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {copiedKey === 'logs' ? (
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
                </div>
              </div>

              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Search log messages or stage names…"
                className="w-full mb-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-600 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-200 p-3 font-mono text-[11px] leading-relaxed space-y-1.5 max-h-64 overflow-y-auto">
                {filteredLogs.length === 0 ? (
                  <div className="text-slate-500 text-center py-4">
                    No matching log lines.
                  </div>
                ) : (
                  filteredLogs.map((entry, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="text-slate-500 shrink-0 tabular-nums">
                        {entry.timestamp}
                      </span>
                      <span
                        className={`shrink-0 font-semibold w-11 ${
                          entry.level === 'ERROR'
                            ? 'text-rose-400'
                            : entry.level === 'WARN'
                            ? 'text-amber-400'
                            : 'text-sky-400'
                        }`}
                      >
                        {entry.level}
                      </span>
                      <span className="text-slate-400 shrink-0">[{entry.stage}]</span>
                      <span className="text-slate-200 break-words">{entry.message}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* New Pipeline Modal */}
      <Modal
        open={newModalOpen}
        onClose={() => onSetNewModalOpen(false)}
        title="Create New Pipeline"
        subtitle="Register an ETL/ELT sync job with automated schema contract validation."
        footer={
          <>
            <button
              type="button"
              onClick={() => onSetNewModalOpen(false)}
              className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="new-pipeline-form"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white cursor-pointer"
            >
              Create & Start Sync
            </button>
          </>
        }
      >
        <form id="new-pipeline-form" onSubmit={handleCreateSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Pipeline Identifier
            </label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. postgres_orders_cdc"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Source Connector
              </label>
              <input
                type="text"
                value={newSource}
                onChange={(e) => setNewSource(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target Warehouse Table
              </label>
              <input
                type="text"
                value={newDestination}
                onChange={(e) => setNewDestination(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Engine
              </label>
              <div className="relative">
                <select
                  value={newEngine}
                  onChange={(e) => setNewEngine(e.target.value as Pipeline['engine'])}
                  className="w-full appearance-none rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-8 py-2 text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <option value="Fivetran">Fivetran</option>
                  <option value="dbt Cloud">dbt Cloud</option>
                  <option value="Airflow">Airflow</option>
                  <option value="Spark">Spark</option>
                  <option value="StrataSync">StrataSync</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Schedule
              </label>
              <div className="relative">
                <select
                  value={newSchedule}
                  onChange={(e) => setNewSchedule(e.target.value)}
                  className="w-full appearance-none rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-8 py-2 text-xs text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <option value="Every 15 min">Every 15 min</option>
                  <option value="Hourly at :00">Hourly at :00</option>
                  <option value="Every 6 hours">Every 6 hours</option>
                  <option value="Daily at 02:00 UTC">Daily at 02:00 UTC</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Warehouse
              </label>
              <div className="relative">
                <select
                  value={newWarehouse}
                  onChange={(e) => setNewWarehouse(e.target.value)}
                  className="w-full appearance-none rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-8 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  <option value="WH_INGEST_S">WH_INGEST_S</option>
                  <option value="WH_BI_REPORTING_M">WH_BI_REPORTING_M</option>
                  <option value="WH_TRANSFORM_L">WH_TRANSFORM_L</option>
                  <option value="WH_ANALYTICS_XL">WH_ANALYTICS_XL</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Owner
            </label>
            <input
              type="text"
              value={newOwner}
              onChange={(e) => setNewOwner(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
        </form>
      </Modal>

      {/* Trigger Manual Sync Modal */}
      <Modal
        open={syncModalOpen}
        onClose={() => onSetSyncModalOpen(false)}
        title="Trigger Pipeline Sync"
        subtitle="Dispatch an immediate on-demand run across one or more pipelines."
        footer={
          <>
            <button
              type="button"
              onClick={() => onSetSyncModalOpen(false)}
              className="px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmSync}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Dispatch {selectedSyncIds.length} Sync{selectedSyncIds.length === 1 ? '' : 's'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Sync Strategy
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['Incremental', 'Full Refresh', 'Backfill 7d'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setSyncMode(mode)}
                  className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    syncMode === mode
                      ? 'border-sky-500 bg-sky-500/12 text-sky-700 dark:text-sky-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
              Select Pipelines
            </label>
            <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
              {pipelines.map((p) => {
                const checked = selectedSyncIds.includes(p.id);
                const tone = getStatusTone(p.status);
                return (
                  <label
                    key={p.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSyncSelection(p.id)}
                        className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                      />
                      <div className="min-w-0">
                        <div
                          title={p.name}
                          className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100 truncate"
                        >
                          {p.name}
                        </div>
                        <div
                          title={p.destination}
                          className="text-[11px] text-slate-600 dark:text-slate-400 truncate"
                        >
                          {p.destination}
                        </div>
                      </div>
                    </div>
                    <StatusBadge label={tone.label} tone={tone.tone} size="xs" />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
};
