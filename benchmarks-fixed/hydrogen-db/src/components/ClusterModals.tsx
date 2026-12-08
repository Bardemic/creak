import React, { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  ChevronDown,
  Copy,
  Database,
  HardDrive,
  Network,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { TIER_OPTIONS } from '../data/seed';
import { Cluster, InstanceTier } from '../types';
import { ClusterStatusBadge } from './StatusBadge';

interface InspectClusterModalProps {
  cluster: Cluster | null;
  onClose: () => void;
  onScaleOpen: (cluster: Cluster) => void;
  onCopy: (text: string, label: string) => void;
}

export const InspectClusterModal: React.FC<InspectClusterModalProps> = ({
  cluster,
  onClose,
  onScaleOpen,
  onCopy,
}) => {
  const [copiedUri, setCopiedUri] = useState(false);

  useEffect(() => {
    setCopiedUri(false);
  }, [cluster?.id]);

  if (!cluster) return null;

  const uri = `postgresql://vault_admin:********@${cluster.host}:${cluster.port}/postgres?sslmode=require`;
  const storagePct = Math.round((cluster.storageUsedGb / cluster.storageTotalGb) * 100);
  const connPct = Math.round((cluster.activeConnections / cluster.maxConnections) * 100);
  const tierMeta = TIER_OPTIONS.find((t) => t.value === cluster.tier);

  const handleCopyUri = () => {
    onCopy(uri, 'Connection URI');
    setCopiedUri(true);
    setTimeout(() => setCopiedUri(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inspect-cluster-title"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="inspect-cluster-title"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate"
                >
                  {cluster.name}
                </h2>
                <ClusterStatusBadge status={cluster.status} />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                PostgreSQL {cluster.version} · {cluster.region} · {tierMeta?.specs ?? cluster.tier}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close inspector"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <div>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Connection URI (TLS Required)
            </p>
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2">
              <code
                title={uri}
                className="text-xs text-slate-700 dark:text-slate-300 truncate flex-1 font-mono"
              >
                {uri}
              </code>
              <button
                type="button"
                onClick={handleCopyUri}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0"
              >
                {copiedUri ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/60">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Queries / sec</p>
              <p className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {cluster.qps.toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/60">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">P99 Latency</p>
              <p className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {cluster.p99LatencyMs.toFixed(1)} ms
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/60">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Read Replicas</p>
              <p className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {cluster.replicas}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/60">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Created</p>
              <p className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {cluster.createdAt}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex justify-between gap-2 text-xs mb-1">
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 min-w-0">
                  <Activity className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  CPU / RAM Utilization
                </span>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                  CPU {cluster.cpuPercent}% · RAM {cluster.ramPercent}%
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      cluster.cpuPercent > 80 ? 'bg-rose-500' : 'bg-sky-500'
                    }`}
                    style={{ width: `${cluster.cpuPercent}%` }}
                  />
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      cluster.ramPercent > 80 ? 'bg-amber-500' : 'bg-indigo-500'
                    }`}
                    style={{ width: `${cluster.ramPercent}%` }}
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="flex justify-between gap-2 text-xs mb-1">
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 min-w-0">
                  <HardDrive className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  NVMe Storage
                </span>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                  {cluster.storageUsedGb} / {cluster.storageTotalGb} GB ({storagePct}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{ width: `${storagePct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between gap-2 text-xs mb-1">
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 min-w-0">
                  <Network className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                  PgBouncer Pooled Connections
                </span>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                  {cluster.activeConnections} / {cluster.maxConnections} ({connPct}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-violet-500"
                  style={{ width: `${connPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onScaleOpen(cluster);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-sky-600 hover:bg-sky-700 text-white"
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            Scale Cluster
          </button>
        </div>
      </div>
    </div>
  );
};

interface ScaleClusterModalProps {
  cluster: Cluster | null;
  onClose: () => void;
  onSave: (clusterId: string, tier: InstanceTier, storageTotalGb: number, replicas: number) => void;
}

export const ScaleClusterModal: React.FC<ScaleClusterModalProps> = ({
  cluster,
  onClose,
  onSave,
}) => {
  const [tier, setTier] = useState<InstanceTier>(cluster?.tier ?? 'db-standard-4');
  const [storageTotalGb, setStorageTotalGb] = useState<number>(cluster?.storageTotalGb ?? 500);
  const [replicas, setReplicas] = useState<number>(cluster?.replicas ?? 1);

  useEffect(() => {
    if (cluster) {
      setTier(cluster.tier);
      setStorageTotalGb(cluster.storageTotalGb);
      setReplicas(cluster.replicas);
    }
  }, [cluster]);

  if (!cluster) return null;

  const minStorage = Math.max(100, Math.ceil(cluster.storageUsedGb / 100) * 100);
  const selectedTier = TIER_OPTIONS.find((t) => t.value === tier) ?? TIER_OPTIONS[1];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(cluster.id, tier, storageTotalGb, replicas);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scale-cluster-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="scale-cluster-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Scale {cluster.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Zero-downtime compute & storage resize
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close scale modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
          <div>
            <label
              htmlFor="scale-tier-select"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Instance Tier
            </label>
            <div className="relative">
              <select
                id="scale-tier-select"
                value={tier}
                onChange={(e) => setTier(e.target.value as InstanceTier)}
                className="w-full appearance-none rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3 pr-8 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              >
                {TIER_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.value} ({t.vcpu}C · {t.ramGb}GB)
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              <label htmlFor="scale-storage-range">Allocated NVMe Storage</label>
              <span className="font-mono text-sky-600 dark:text-sky-400">{storageTotalGb} GB</span>
            </div>
            <input
              id="scale-storage-range"
              type="range"
              min={minStorage}
              max={6000}
              step={100}
              value={storageTotalGb}
              onChange={(e) => setStorageTotalGb(Number(e.target.value))}
              className="w-full accent-sky-600"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Currently used: {cluster.storageUsedGb} GB (online disk expansion only)
            </p>
          </div>

          <div>
            <label
              htmlFor="scale-replicas-select"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Read Replicas
            </label>
            <div className="relative">
              <select
                id="scale-replicas-select"
                value={replicas}
                onChange={(e) => setReplicas(Number(e.target.value))}
                className="w-full appearance-none rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3 pr-8 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              >
                {[0, 1, 2, 3, 4].map((count) => (
                  <option key={count} value={count}>
                    {count === 0 ? '0 replicas (Single node)' : `${count} read replica${count > 1 ? 's' : ''}`}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between text-xs">
            <span className="text-slate-600 dark:text-slate-400">New Max Connections</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {selectedTier.maxConnections.toLocaleString()} conns
            </span>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-sm font-medium bg-sky-600 hover:bg-sky-700 text-white"
            >
              Apply Scaling
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
