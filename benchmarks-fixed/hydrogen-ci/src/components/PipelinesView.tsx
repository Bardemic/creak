import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  GitBranch,
  GitCommitHorizontal,
  RotateCcw,
  Search,
  Server,
  X,
} from 'lucide-react';
import { PipelineRun, RunStatus } from '../types';
import { formatDuration } from '../utils/format';
import { RunStatusBadge } from './StatusBadge';

interface PipelinesViewProps {
  runs: PipelineRun[];
  activeRunnersCount: number;
  totalRunnersCount: number;
  onInspectRun: (run: PipelineRun) => void;
  onRerun: (run: PipelineRun) => void;
}

const STATUS_FILTERS: Array<{ value: 'all' | RunStatus; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'running', label: 'Running' },
  { value: 'succeeded', label: 'Succeeded' },
  { value: 'failed', label: 'Failed' },
  { value: 'canceled', label: 'Canceled' },
];

export function PipelinesView({
  runs,
  activeRunnersCount,
  totalRunnersCount,
  onInspectRun,
  onRerun,
}: PipelinesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | RunStatus>('all');
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(max-width: 639px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 639px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobileViewport(e.matches);
    setIsMobileViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const branches = useMemo(() => {
    const unique = Array.from(new Set(runs.map((r) => r.branch)));
    return unique.sort();
  }, [runs]);

  const kpis = useMemo(() => {
    const baseRunsToday = 134 + (runs.length - 8);
    const completed = runs.filter((r) => r.status === 'succeeded' || r.status === 'failed');
    const succeeded = runs.filter((r) => r.status === 'succeeded').length;
    const passRate = completed.length > 0 ? ((succeeded / completed.length) * 100).toFixed(1) : '94.2';

    const durations = runs
      .map((r) => r.durationSec)
      .filter((d) => d > 0)
      .sort((a, b) => a - b);
    const medianSec =
      durations.length > 0 ? durations[Math.floor(durations.length / 2)] : 152;

    return {
      runsToday: baseRunsToday,
      passRate: `${passRate}%`,
      medianBuildTime: formatDuration(medianSec),
      activeRunners: `${activeRunnersCount} / ${totalRunnersCount}`,
    };
  }, [runs, activeRunnersCount, totalRunnersCount]);

  const filteredRuns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return runs.filter((run) => {
      if (branchFilter !== 'all' && run.branch !== branchFilter) return false;
      if (statusFilter !== 'all' && run.status !== statusFilter) return false;
      if (!q) return true;
      return (
        `#${run.runNumber}`.includes(q) ||
        run.workflow.toLowerCase().includes(q) ||
        run.commitMessage.toLowerCase().includes(q) ||
        run.branch.toLowerCase().includes(q) ||
        run.sha.toLowerCase().includes(q) ||
        run.authorName.toLowerCase().includes(q) ||
        run.authorEmail.toLowerCase().includes(q)
      );
    });
  }, [runs, searchQuery, branchFilter, statusFilter]);

  const hasActiveFilters = searchQuery !== '' || branchFilter !== 'all' || statusFilter !== 'all';

  return (
    <div className="space-y-6">
      {/* 4 CI KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="CI Metrics">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Runs Today
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
              <Activity className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
              {kpis.runsToday}
            </span>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              +14% vs yesterday
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Pass Rate
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
              {kpis.passRate}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">main &amp; PR checks</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Median Build Time
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
              {kpis.medianBuildTime}
            </span>
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              -18s vs 7d avg
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active Runners
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
              <Server className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">
              {kpis.activeRunners}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">online capacity</span>
          </div>
        </div>
      </section>

      {/* Search & Filter Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isMobileViewport
                    ? 'Search runs, SHA, or author...'
                    : 'Search run ID, commit message, SHA, or author...'
                }
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-8 pl-9 text-sm text-slate-900 placeholder:text-slate-600 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 dark:focus:bg-slate-900"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="relative sm:w-52">
              <label htmlFor="branch-filter" className="sr-only">
                Filter by branch
              </label>
              <select
                id="branch-filter"
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="h-9 w-full appearance-none rounded-lg border border-slate-200 bg-slate-50 pl-3 pr-8 text-sm text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:focus:bg-slate-900"
              >
                <option value="all">All branches</option>
                {branches.map((branch) => (
                  <option key={branch} value={branch}>
                    {branch}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_FILTERS.map((item) => {
              const active = statusFilter === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setStatusFilter(item.value)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-indigo-600 dark:text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setBranchFilter('all');
                  setStatusFilter('all');
                }}
                className="ml-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Pipeline Runs List */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        {filteredRuns.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <Activity className="h-10 w-10 text-slate-300 dark:text-slate-700" />
            <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
              No pipeline runs match your filters
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Try clearing your search query or switching branch and status filters.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                    <th className="px-2 py-3">Run</th>
                    <th className="px-2 py-3">Commit</th>
                    <th className="hidden px-2 py-3 xl:table-cell">Branch &amp; SHA</th>
                    <th className="hidden px-2 py-3 xl:table-cell">Author</th>
                    <th className="px-2 py-3">Duration / Age</th>
                    <th className="px-2 py-3">Status</th>
                    <th className="px-2 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredRuns.map((run) => (
                    <tr
                      key={run.id}
                      onClick={() => onInspectRun(run)}
                      className="cursor-pointer transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/40"
                    >
                      <td className="max-w-[115px] px-2 py-3 whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                          #{run.runNumber}
                        </div>
                        <div
                          title={run.workflow}
                          className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400"
                        >
                          {run.workflow}
                        </div>
                      </td>

                      <td className="max-w-[155px] px-2 py-3">
                        <p
                          title={run.commitMessage}
                          className="truncate font-medium text-slate-800 dark:text-slate-100"
                        >
                          {run.commitMessage}
                        </p>
                        <p
                          title={`Runner: ${run.runnerName} · ${run.branch} (${run.sha})`}
                          className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400"
                        >
                          Runner: <span className="font-mono">{run.runnerName}</span>
                          <span className="xl:hidden"> · <span className="font-mono">{run.branch}</span></span>
                        </p>
                      </td>

                      <td className="hidden px-2 py-3 whitespace-nowrap xl:table-cell">
                        <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          <GitBranch className="h-3 w-3 shrink-0 text-slate-400" />
                          <span title={run.branch} className="max-w-[95px] truncate">{run.branch}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          <GitCommitHorizontal className="h-3 w-3 shrink-0" />
                          {run.sha}
                        </div>
                      </td>

                      <td className="hidden max-w-[115px] px-2 py-3 xl:table-cell">
                        <div
                          title={run.authorName}
                          className="truncate text-sm font-medium text-slate-800 dark:text-slate-200"
                        >
                          {run.authorName}
                        </div>
                        <div
                          title={run.authorEmail}
                          className="truncate text-xs text-slate-500 dark:text-slate-400"
                        >
                          {run.authorEmail}
                        </div>
                      </td>

                      <td className="px-2 py-3 whitespace-nowrap">
                        <div className="font-mono text-xs font-medium tabular-nums text-slate-800 dark:text-slate-200">
                          {formatDuration(run.durationSec)}
                        </div>
                        <div className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {run.ageLabel}
                        </div>
                      </td>

                      <td className="px-2 py-3 whitespace-nowrap">
                        <RunStatusBadge status={run.status} />
                      </td>

                      <td
                        className="px-2 py-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onInspectRun(run)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            <Eye className="h-3.5 w-3.5 shrink-0" />
                            Inspect
                          </button>
                          <button
                            type="button"
                            onClick={() => onRerun(run)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                            Rerun
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List (< 768px) */}
            <div className="divide-y divide-slate-200 dark:divide-slate-800 md:hidden">
              {filteredRuns.map((run) => (
                <div
                  key={run.id}
                  onClick={() => onInspectRun(run)}
                  className="cursor-pointer space-y-3 p-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                          #{run.runNumber}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {run.workflow}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium text-slate-800 dark:text-slate-100">
                        {run.commitMessage}
                      </p>
                    </div>
                    <RunStatusBadge status={run.status} />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex max-w-full min-w-0 items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      <GitBranch className="h-3 w-3 shrink-0" />
                      <span title={run.branch} className="truncate">{run.branch}</span>
                    </span>
                    <span className="font-mono">{run.sha}</span>
                    <span>·</span>
                    <span className="tabular-nums">{formatDuration(run.durationSec)}</span>
                    <span>·</span>
                    <span className="tabular-nums">{run.ageLabel}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-slate-700 dark:text-slate-300">
                        {run.authorName}
                      </div>
                      <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {run.authorEmail}
                      </div>
                    </div>

                    <div
                      className="flex shrink-0 items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onInspectRun(run)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Eye className="h-3.5 w-3.5 shrink-0" />
                        Inspect
                      </button>
                      <button
                        type="button"
                        onClick={() => onRerun(run)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                        Rerun
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
