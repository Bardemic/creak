import React, { useState } from 'react';
import { CalendarClock, CheckCircle2, ChevronDown, HardDriveDownload, Plus, RotateCcw, Shield, X } from 'lucide-react';
import { BackupSnapshot, Cluster, SnapshotSchedule } from '../types';

interface BackupsViewProps {
  schedules: SnapshotSchedule[];
  snapshots: BackupSnapshot[];
  clusters: Cluster[];
  onToggleSchedule: (scheduleId: string) => void;
  onCreateSnapshot: (clusterId: string) => void;
  onRestoreSnapshot: (snapshotId: string, mode: 'clone' | 'inplace') => void;
}

export const BackupsView: React.FC<BackupsViewProps> = ({
  schedules,
  snapshots,
  clusters,
  onToggleSchedule,
  onCreateSnapshot,
  onRestoreSnapshot,
}) => {
  const [selectedClusterId, setSelectedClusterId] = useState<string>(clusters[0]?.id ?? '');
  const [restoreTarget, setRestoreTarget] = useState<{
    id: string;
    label: string;
    timestamp: string;
    sizeGb: number;
  } | null>(null);
  const [restoreMode, setRestoreMode] = useState<'clone' | 'inplace'>('clone');

  const handleConfirmRestore = (e: React.FormEvent) => {
    e.preventDefault();
    if (!restoreTarget) return;
    onRestoreSnapshot(restoreTarget.id, restoreMode);
    setRestoreTarget(null);
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Continuous WAL Archiving & Snapshots
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              AES-256 encrypted snapshots stored in immutable cross-region object storage
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative min-w-0">
            <select
              value={selectedClusterId}
              onChange={(e) => setSelectedClusterId(e.target.value)}
              aria-label="Select cluster for manual snapshot"
              className="appearance-none truncate rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-2.5 pr-8 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40 max-w-[180px]"
            >
              {clusters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
          <button
            type="button"
            onClick={() => selectedClusterId && onCreateSnapshot(selectedClusterId)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-sky-600 hover:bg-sky-700 text-white whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            Take Snapshot
          </button>
        </div>
      </div>

      {/* Automated Snapshot Schedules List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2 min-w-0">
            <CalendarClock className="w-4 h-4 text-sky-500 shrink-0" />
            Automated Snapshot Schedules
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
            {schedules.filter((s) => s.enabled).length} of {schedules.length} active
          </span>
        </div>

        {/* Desktop & Tablet Table for Automated Schedules */}
        <div className="hidden md:block rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Schedule Policy</th>
                  <th className="py-3 px-4">Cadence & Retention</th>
                  <th className="py-3 px-4">Last Size</th>
                  <th className="py-3 px-4">Last Timestamp</th>
                  <th className="py-3 px-4">Enabled</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {schedules.map((sch) => (
                  <tr
                    key={sch.id}
                    className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {sch.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {sch.clusterScope}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        {sch.cadence}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {sch.retention}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      {sch.lastSizeGb.toFixed(1)} GB
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {sch.lastTimestamp}
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={sch.enabled}
                        aria-label={`Toggle ${sch.name}`}
                        onClick={() => onToggleSchedule(sch.id)}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                          sch.enabled ? 'bg-sky-600' : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                            sch.enabled ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          setRestoreTarget({
                            id: sch.latestSnapshotId,
                            label: sch.name,
                            timestamp: sch.lastTimestamp,
                            sizeGb: sch.lastSizeGb,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Mobile Cards for Automated Schedules (< 768px) */}
        <div className="grid grid-cols-1 gap-3 md:hidden">
          {schedules.map((sch) => (
            <div
              key={sch.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {sch.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{sch.clusterScope}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={sch.enabled}
                  aria-label={`Toggle ${sch.name}`}
                  onClick={() => onToggleSchedule(sch.id)}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    sch.enabled ? 'bg-sky-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      sch.enabled ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                {sch.cadence} · {sch.retention}
              </div>
              <div className="flex items-center justify-between pt-1 text-xs">
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {sch.lastSizeGb.toFixed(1)} GB · {sch.lastTimestamp}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setRestoreTarget({
                      id: sch.latestSnapshotId,
                      label: sch.name,
                      timestamp: sch.lastTimestamp,
                      sizeGb: sch.lastSizeGb,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Snapshots Archive */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2 min-w-0">
            <HardDriveDownload className="w-4 h-4 text-indigo-500 shrink-0" />
            Verified Recovery Snapshots
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
            {snapshots.length} snapshots available
          </span>
        </div>

        <div className="hidden md:block rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-2.5 xl:px-4">Snapshot ID</th>
                  <th className="py-3 px-2.5 xl:px-4">Cluster</th>
                  <th className="py-3 px-2.5 xl:px-4 hidden xl:table-cell">Type</th>
                  <th className="py-3 px-2.5 xl:px-4 hidden xl:table-cell">Size</th>
                  <th className="py-3 px-2.5 xl:px-4">Timestamp</th>
                  <th className="py-3 px-2.5 xl:px-4">Status</th>
                  <th className="py-3 px-2.5 xl:px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {snapshots.map((snap) => (
                  <tr
                    key={snap.id}
                    className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-2.5 xl:px-4 font-mono text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {snap.id}
                    </td>
                    <td className="py-3 px-2.5 xl:px-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100 text-xs">
                        {snap.clusterName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {snap.scheduleName}
                        <span className="xl:hidden tabular-nums"> · {snap.type} · {snap.sizeGb.toFixed(1)} GB</span>
                      </div>
                    </td>
                    <td className="py-3 px-2.5 xl:px-4 whitespace-nowrap hidden xl:table-cell">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium ${
                          snap.type === 'Manual'
                            ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {snap.type}
                      </span>
                    </td>
                    <td className="py-3 px-2.5 xl:px-4 font-mono tabular-nums text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap hidden xl:table-cell">
                      {snap.sizeGb.toFixed(1)} GB
                    </td>
                    <td className="py-3 px-2.5 xl:px-4 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {snap.timestamp}
                    </td>
                    <td className="py-3 px-2.5 xl:px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-medium ${
                          snap.status === 'Restoring'
                            ? 'text-sky-600 dark:text-sky-400'
                            : snap.status === 'Archived'
                              ? 'text-slate-500 dark:text-slate-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        {snap.status}
                      </span>
                    </td>
                    <td className="py-3 px-2.5 xl:px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          setRestoreTarget({
                            id: snap.id,
                            label: `${snap.clusterName} (${snap.id})`,
                            timestamp: snap.timestamp,
                            sizeGb: snap.sizeGb,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-700"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:hidden">
          {snapshots.map((snap) => (
            <div
              key={snap.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {snap.id}
                </span>
                <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  {snap.status}
                </span>
              </div>
              <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                {snap.clusterName} · {snap.type}
              </p>
              <div className="flex items-center justify-between pt-1 text-xs">
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {snap.sizeGb.toFixed(1)} GB · {snap.timestamp}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setRestoreTarget({
                      id: snap.id,
                      label: `${snap.clusterName} (${snap.id})`,
                      timestamp: snap.timestamp,
                      sizeGb: snap.sizeGb,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-900 text-white dark:bg-sky-600"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Restore Confirmation Modal */}
      {restoreTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restore-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3
                  id="restore-modal-title"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  Restore Snapshot
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {restoreTarget.label} · {restoreTarget.sizeGb.toFixed(1)} GB
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                aria-label="Close restore modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmRestore} className="p-6 space-y-4">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                Recovery point: <strong className="font-mono">{restoreTarget.timestamp}</strong>
              </div>

              <div className="space-y-2">
                <label className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <input
                    type="radio"
                    name="restoreMode"
                    checked={restoreMode === 'clone'}
                    onChange={() => setRestoreMode('clone')}
                    className="mt-0.5 shrink-0 accent-sky-600"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Clone into new isolated cluster (Recommended)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Zero impact to live traffic. Verifies data before cutover.
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <input
                    type="radio"
                    name="restoreMode"
                    checked={restoreMode === 'inplace'}
                    onChange={() => setRestoreMode('inplace')}
                    className="mt-0.5 shrink-0 accent-sky-600"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      In-place point-in-time recovery
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Replaces primary volume and replays WAL logs to snapshot checkpoint.
                    </p>
                  </div>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setRestoreTarget(null)}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-sky-600 hover:bg-sky-700 text-white"
                >
                  Start Restore
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
