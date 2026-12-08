import React, { useMemo, useState } from 'react';
import { ChevronDown, Database, Globe, Server, ShieldCheck, X } from 'lucide-react';
import { REGION_OPTIONS, TIER_OPTIONS, VERSION_OPTIONS } from '../data/seed';
import { Cluster, InstanceTier, PostgresVersion, Region } from '../types';

interface CreateClusterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (cluster: Cluster) => void;
}

export const CreateClusterModal: React.FC<CreateClusterModalProps> = ({
  isOpen,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [region, setRegion] = useState<Region>('us-east-1');
  const [tier, setTier] = useState<InstanceTier>('db-standard-4');
  const [version, setVersion] = useState<PostgresVersion>('17.2');
  const [storageTotalGb, setStorageTotalGb] = useState<number>(500);
  const [haReplicas, setHaReplicas] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  const selectedTierMeta = useMemo(
    () => TIER_OPTIONS.find((t) => t.value === tier) ?? TIER_OPTIONS[1],
    [tier],
  );

  const sanitizedSlug = useMemo(() => {
    const cleaned = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return cleaned || 'new-postgres-cluster';
  }, [name]);

  if (!isOpen) return null;

  const estimatedMonthly =
    selectedTierMeta.monthlyUsd * (haReplicas ? 1.85 : 1) + Math.round(storageTotalGb * 0.12);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 3) {
      setError('Cluster name must be at least 3 characters.');
      return;
    }

    const newCluster: Cluster = {
      id: `cls-${Date.now().toString().slice(-4)}`,
      name: sanitizedSlug,
      host: `pg-${sanitizedSlug}.${region}.vaultsql.cloud`,
      port: 5432,
      version,
      region,
      tier,
      cpuPercent: 14,
      ramPercent: 26,
      storageUsedGb: 12,
      storageTotalGb,
      qps: 180,
      p99LatencyMs: 4.9,
      activeConnections: 18,
      maxConnections: selectedTierMeta.maxConnections,
      replicas: haReplicas ? 2 : 0,
      status: 'Scaling',
      createdAt: '2026-12-06',
    };

    onCreate(newCluster);
    setName('');
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-cluster-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 shrink-0 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Database className="w-4 h-4 shrink-0" />
            </div>
            <div className="min-w-0">
              <h2
                id="create-cluster-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Create Postgres Cluster
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Provision a managed, TLS-enforced PostgreSQL cluster
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 shrink-0 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto">
          <div>
            <label
              htmlFor="cluster-name-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Cluster Name
            </label>
            <input
              id="cluster-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. prod-payments-v2"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-600 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
              autoFocus
            />
            {error ? (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{error}</p>
            ) : (
              <p
                title={`Host: pg-${sanitizedSlug}.${region}.vaultsql.cloud:5432`}
                className="mt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate"
              >
                Host: pg-{sanitizedSlug}.{region}.vaultsql.cloud:5432
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="cluster-region-select"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                <Globe className="w-3.5 h-3.5 text-slate-400" />
                Region
              </label>
              <div className="relative">
                <select
                  id="cluster-region-select"
                  value={region}
                  onChange={(e) => setRegion(e.target.value as Region)}
                  className="w-full appearance-none rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3 pr-8 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
                >
                  {REGION_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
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
              <label
                htmlFor="cluster-version-select"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                Postgres Version
              </label>
              <div className="relative">
                <select
                  id="cluster-version-select"
                  value={version}
                  onChange={(e) => setVersion(e.target.value as PostgresVersion)}
                  className="w-full appearance-none rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3 pr-8 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
                >
                  {VERSION_OPTIONS.map((v) => (
                    <option key={v.value} value={v.value}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="cluster-tier-select"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              <Server className="w-3.5 h-3.5 text-slate-400" />
              Instance Tier
            </label>
            <div className="relative">
              <select
                id="cluster-tier-select"
                value={tier}
                onChange={(e) => setTier(e.target.value as InstanceTier)}
                className="w-full appearance-none rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3 pr-8 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
              >
                {TIER_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.value} ({t.vcpu}C · {t.ramGb}GB) — ${t.monthlyUsd}/mo
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                <label htmlFor="cluster-storage-range">NVMe Storage</label>
                <span className="font-mono text-sky-600 dark:text-sky-400">{storageTotalGb} GB</span>
              </div>
              <input
                id="cluster-storage-range"
                type="range"
                min={100}
                max={4000}
                step={100}
                value={storageTotalGb}
                onChange={(e) => setStorageTotalGb(Number(e.target.value))}
                className="w-full accent-sky-600"
              />
            </div>

            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 bg-slate-50 dark:bg-slate-950/60">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  Multi-AZ HA Replicas
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">2 synchronous standbys</p>
              </div>
              <input
                type="checkbox"
                checked={haReplicas}
                onChange={(e) => setHaReplicas(e.target.checked)}
                aria-label="Enable Multi-AZ HA Replicas"
                className="h-4 w-4 shrink-0 rounded accent-sky-600"
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Estimated Monthly Run-Rate
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {selectedTierMeta.specs} · up to {selectedTierMeta.maxConnections} conns
              </p>
            </div>
            <div className="text-right">
              <span className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
                ${Math.round(estimatedMonthly)}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">/mo</span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-sm font-medium bg-sky-600 hover:bg-sky-700 text-white shadow-xs transition-colors"
            >
              Provision Cluster
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
