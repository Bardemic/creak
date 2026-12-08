import { useMemo, useState } from 'react';
import { Cpu, HardDrive, PauseCircle, PlayCircle, RefreshCw, Server } from 'lucide-react';
import { BuildRunner, RunnerStatus } from '../types';
import { RunnerStatusBadge } from './StatusBadge';

interface RunnersViewProps {
  runners: BuildRunner[];
  onToggleRunnerState: (runnerId: string) => void;
  onInspectRunId?: (runId: string) => void;
}

export function RunnersView({ runners, onToggleRunnerState, onInspectRunId }: RunnersViewProps) {
  const [providerFilter, setProviderFilter] = useState<'all' | 'self-hosted' | 'cloud'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | RunnerStatus>('all');

  const summary = useMemo(() => {
    const online = runners.filter((r) => r.status !== 'offline');
    const busy = runners.filter((r) => r.status === 'busy').length;
    const idle = runners.filter((r) => r.status === 'idle').length;
    const avgCpu =
      online.length > 0
        ? Math.round(online.reduce((acc, r) => acc + r.cpuPercent, 0) / online.length)
        : 0;
    return { total: runners.length, online: online.length, busy, idle, avgCpu };
  }, [runners]);

  const filtered = useMemo(() => {
    return runners.filter((r) => {
      if (providerFilter !== 'all' && r.provider !== providerFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      return true;
    });
  }, [runners, providerFilter, statusFilter]);

  const cpuBarColor = (pct: number, status: RunnerStatus) => {
    if (status === 'offline') return 'bg-slate-300 dark:bg-slate-700';
    if (pct >= 80) return 'bg-amber-500';
    if (pct >= 50) return 'bg-indigo-500';
    return 'bg-emerald-500';
  };

  return (
    <div className="space-y-6">
      {/* Fleet Summary */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Online Fleet
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white">
              {summary.online}/{summary.total}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">runners ready</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Active Leases
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-indigo-600 dark:text-indigo-400">
              {summary.busy}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">executing jobs</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Idle Capacity
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {summary.idle}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">warm &amp; standby</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Avg CPU Load
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-white">
              {summary.avgCpu}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">across online nodes</span>
          </div>
        </div>
      </section>

      {/* Filters */}
      <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'self-hosted', 'cloud'] as const).map((prov) => (
            <button
              key={prov}
              type="button"
              onClick={() => setProviderFilter(prov)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                providerFilter === prov
                  ? 'bg-slate-900 text-white dark:bg-indigo-600'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {prov === 'all' ? 'All Pools' : prov === 'self-hosted' ? 'Self-Hosted' : 'Cloud'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="runner-status-filter" className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Status:
          </label>
          <select
            id="runner-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | RunnerStatus)}
            className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="all">All statuses</option>
            <option value="busy">Busy</option>
            <option value="idle">Idle</option>
            <option value="draining">Draining</option>
            <option value="offline">Offline</option>
          </select>
        </div>
      </section>

      {/* Fleet Table / Cards */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        {/* Desktop & Tablet */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                <th className="px-4 py-3">Runner</th>
                <th className="px-4 py-3">OS / Arch</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">CPU Utilization</th>
                <th className="px-4 py-3">Memory</th>
                <th className="px-4 py-3">Current Job</th>
                <th className="px-4 py-3 text-right">Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.map((runner) => (
                <tr key={runner.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <Server className="h-4 w-4 shrink-0 text-slate-400" />
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                        {runner.name}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          runner.provider === 'self-hosted'
                            ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            : 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                        }`}
                      >
                        {runner.provider}
                      </span>
                    </div>
                    <div className="mt-1 pl-6 text-xs text-slate-500 dark:text-slate-400">
                      {runner.region} · up {runner.uptime}
                    </div>
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="font-mono text-xs text-slate-700 dark:text-slate-300">
                      {runner.osArch}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {runner.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <RunnerStatusBadge status={runner.status} />
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all ${cpuBarColor(
                            runner.cpuPercent,
                            runner.status
                          )}`}
                          style={{ width: `${runner.cpuPercent}%` }}
                        />
                      </div>
                      <span className="font-mono text-xs font-medium text-slate-700 dark:text-slate-200">
                        {runner.cpuPercent}%
                      </span>
                    </div>
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs text-slate-600 dark:text-slate-300">
                    {runner.memoryUsedGb.toFixed(1)} / {runner.memoryTotalGb} GB
                  </td>

                  <td className="px-4 py-3.5 whitespace-nowrap text-xs">
                    {runner.currentJob ? (
                      runner.currentRunId && onInspectRunId ? (
                        <button
                          type="button"
                          onClick={() => onInspectRunId(runner.currentRunId!)}
                          className="font-mono font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          {runner.currentJob}
                        </button>
                      ) : (
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {runner.currentJob}
                        </span>
                      )
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">Waiting for lease</span>
                    )}
                  </td>

                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onToggleRunnerState(runner.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {runner.status === 'offline' ? (
                        <>
                          <RefreshCw className="h-3.5 w-3.5" />
                          Reconnect
                        </>
                      ) : runner.status === 'draining' ? (
                        <>
                          <PlayCircle className="h-3.5 w-3.5" />
                          Resume
                        </>
                      ) : (
                        <>
                          <PauseCircle className="h-3.5 w-3.5" />
                          Drain
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-slate-200 dark:divide-slate-800 md:hidden">
          {filtered.map((runner) => (
            <div key={runner.id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                      {runner.name}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {runner.provider}
                    </span>
                  </div>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {runner.osArch}
                  </p>
                </div>
                <RunnerStatusBadge status={runner.status} />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                    <Cpu className="h-3.5 w-3.5" />
                    <span>CPU ({runner.cpuPercent}%)</span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full ${cpuBarColor(runner.cpuPercent, runner.status)}`}
                      style={{ width: `${runner.cpuPercent}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                    <HardDrive className="h-3.5 w-3.5" />
                    <span>Memory</span>
                  </div>
                  <p className="mt-1 font-mono text-slate-700 dark:text-slate-200">
                    {runner.memoryUsedGb.toFixed(1)} / {runner.memoryTotalGb} GB
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {runner.currentJob ? runner.currentJob : runner.region}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleRunnerState(runner.id)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {runner.status === 'offline'
                    ? 'Reconnect'
                    : runner.status === 'draining'
                      ? 'Resume'
                      : 'Drain'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
