import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, Copy, Sparkles, Terminal, X } from 'lucide-react';
import { Cluster, IndexHintSeverity, SlowQuery } from '../types';
import { IndexHintBadge } from './StatusBadge';

interface QueryInsightsViewProps {
  queries: SlowQuery[];
  clusters: Cluster[];
  onApplyRecommendation: (queryId: string) => void;
  onCopy: (text: string, label: string) => void;
}

export const QueryInsightsView: React.FC<QueryInsightsViewProps> = ({
  queries,
  clusters,
  onApplyRecommendation,
  onCopy,
}) => {
  const [clusterFilter, setClusterFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | IndexHintSeverity>('all');
  const [selectedQuery, setSelectedQuery] = useState<SlowQuery | null>(null);
  const [copiedDdl, setCopiedDdl] = useState(false);

  const filteredQueries = useMemo(() => {
    return queries.filter((q) => {
      const matchesCluster = clusterFilter === 'all' || q.clusterName === clusterFilter;
      const matchesSeverity = severityFilter === 'all' || q.hintSeverity === severityFilter;
      return matchesCluster && matchesSeverity;
    });
  }, [queries, clusterFilter, severityFilter]);

  const summary = useMemo(() => {
    const actionable = queries.filter((q) => q.hintSeverity !== 'optimal').length;
    const avgLatency =
      queries.length > 0
        ? (queries.reduce((acc, q) => acc + q.avgLatencyMs, 0) / queries.length).toFixed(1)
        : '0.0';
    const totalCallsPerMin = queries.reduce((acc, q) => acc + q.callsPerMin, 0);
    return { actionable, avgLatency, totalCallsPerMin };
  }, [queries]);

  const handleCopyDdl = (ddl: string) => {
    onCopy(ddl, 'Suggested DDL');
    setCopiedDdl(true);
    setTimeout(() => setCopiedDdl(false), 1600);
  };

  return (
    <div className="space-y-6">
      {/* Summary strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Actionable Index Hints
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {summary.actionable}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Detected via pg_stat_statements
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Mean Slow Query Latency
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {summary.avgLatency} ms
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Threshold: &gt; 40 ms execution
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Sampled Throughput
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {summary.totalCallsPerMin.toLocaleString()}{' '}
            <span className="text-sm font-normal text-slate-500 dark:text-slate-400">calls/min</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Rolling 15-minute window
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
          <Terminal className="w-4 h-4 text-sky-500" />
          <span>Slow Query Digest ({filteredQueries.length})</span>
        </div>
        <div className="grid grid-cols-2 sm:flex items-center gap-2.5">
          <div className="relative">
            <select
              value={clusterFilter}
              onChange={(e) => setClusterFilter(e.target.value)}
              aria-label="Filter queries by cluster"
              className="w-full sm:w-auto appearance-none truncate rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-3 pr-8 py-1.5 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            >
              <option value="all">All Clusters</option>
              {clusters.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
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
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as 'all' | IndexHintSeverity)}
              aria-label="Filter queries by index hint severity"
              className="w-full sm:w-auto appearance-none truncate rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-3 pr-8 py-1.5 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            >
              <option value="all">All Hints</option>
              <option value="critical">Critical</option>
              <option value="warning">Warning</option>
              <option value="info">Advisory</option>
              <option value="optimal">Optimal</option>
            </select>
            <ChevronDown
              className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      {/* Desktop & Tablet Table */}
      <div className="hidden md:block rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3 px-2.5 xl:px-4">Query Snippet</th>
                <th className="py-3 px-2.5 xl:px-4">Cluster</th>
                <th className="py-3 px-2.5 xl:px-4 text-right">Avg Latency</th>
                <th className="py-3 px-2.5 xl:px-4 text-right hidden xl:table-cell">Calls / min</th>
                <th className="py-3 px-2.5 xl:px-4">Index Hint</th>
                <th className="py-3 px-2.5 xl:px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              {filteredQueries.map((q) => (
                <tr
                  key={q.id}
                  className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3.5 px-2.5 xl:px-4 max-w-[200px] xl:max-w-md">
                    <code className="block font-mono text-xs text-slate-800 dark:text-slate-200 bg-slate-100/80 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md px-2.5 py-1.5 line-clamp-2 [overflow-wrap:anywhere]">
                      {q.querySnippet}
                    </code>
                  </td>
                  <td className="py-3.5 px-2.5 xl:px-4 whitespace-nowrap">
                    <div className="font-medium text-slate-900 dark:text-slate-100 text-xs">
                      {q.clusterName}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      db: {q.database}
                    </div>
                  </td>
                  <td className="py-3.5 px-2.5 xl:px-4 text-right whitespace-nowrap font-mono tabular-nums">
                    <span
                      className={`text-sm font-semibold ${
                        q.avgLatencyMs > 300
                          ? 'text-rose-600 dark:text-rose-400'
                          : q.avgLatencyMs > 120
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {q.avgLatencyMs.toFixed(1)} ms
                    </span>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      p95 {q.p95LatencyMs.toFixed(0)}ms
                      <span className="xl:hidden"> · {q.callsPerMin}/m</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-2.5 xl:px-4 text-right whitespace-nowrap font-mono tabular-nums text-slate-700 dark:text-slate-200 hidden xl:table-cell">
                    {q.callsPerMin}
                  </td>
                  <td className="py-3.5 px-2.5 xl:px-4 whitespace-nowrap">
                    <IndexHintBadge label={q.indexHint} severity={q.hintSeverity} />
                  </td>
                  <td className="py-3.5 px-2.5 xl:px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setSelectedQuery(q)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                      Explain
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Cards (< 768px) */}
      <div className="grid grid-cols-1 gap-3 md:hidden">
        {filteredQueries.map((q) => (
          <div
            key={q.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {q.clusterName}
                </p>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {q.database}
                </p>
              </div>
              <IndexHintBadge label={q.indexHint} severity={q.hintSeverity} />
            </div>

            <code className="block font-mono text-[11px] text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 [overflow-wrap:anywhere]">
              {q.querySnippet}
            </code>

            <div className="flex items-center justify-between text-xs pt-1">
              <div className="flex items-center gap-4 font-mono tabular-nums">
                <span>
                  <strong className="text-slate-900 dark:text-slate-100">
                    {q.avgLatencyMs.toFixed(1)} ms
                  </strong>{' '}
                  <span className="text-slate-500 dark:text-slate-400">avg</span>
                </span>
                <span>
                  <strong className="text-slate-900 dark:text-slate-100">{q.callsPerMin}</strong>{' '}
                  <span className="text-slate-500 dark:text-slate-400">calls/min</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedQuery(q)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-500" />
                Explain
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Explain / Index Recommendation Modal */}
      {selectedQuery && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="query-explain-title"
        >
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3
                  id="query-explain-title"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  Query Plan & Index Recommendation
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedQuery.clusterName} · {selectedQuery.database}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedQuery(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Close query detail"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <IndexHintBadge
                  label={selectedQuery.indexHint}
                  severity={selectedQuery.hintSeverity}
                />
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  Avg rows scanned: {selectedQuery.rowsScannedAvg.toLocaleString()}
                </span>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Normalized SQL Statement
                </p>
                <pre className="text-xs font-mono whitespace-pre-wrap break-words rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-slate-800 dark:text-slate-200">
                  {selectedQuery.querySnippet}
                </pre>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Recommended Non-Blocking Index DDL
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopyDdl(selectedQuery.suggestedDdl)}
                    className="inline-flex items-center gap-1 text-xs text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    {copiedDdl ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy DDL
                      </>
                    )}
                  </button>
                </div>
                <pre className="text-xs font-mono whitespace-pre-wrap break-words rounded-lg border border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/30 p-3 text-sky-900 dark:text-sky-200">
                  {selectedQuery.suggestedDdl}
                </pre>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40">
              <button
                type="button"
                onClick={() => setSelectedQuery(null)}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
              >
                Close
              </button>
              {selectedQuery.hintSeverity !== 'optimal' && (
                <button
                  type="button"
                  onClick={() => {
                    onApplyRecommendation(selectedQuery.id);
                    setSelectedQuery(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-sky-600 hover:bg-sky-700 text-white"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  Apply Index Concurrently
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
