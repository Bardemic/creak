import { useEffect, useState } from "react";
import { logSteps, type Deployment } from "../data";
import { Avatar, Badge, Icon, Spinner, StatusBadge, paths } from "../ui";

export function Drawer({ d, onClose, onRollback, onRedeploy }: { d: Deployment; onClose: () => void; onRollback: (d: Deployment) => void; onRedeploy: (d: Deployment) => void }) {
  const [confirm, setConfirm] = useState(false);
  const steps = logSteps(d);
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  const canRollback = d.status === "ready" && !d.current;
  const summary =
    d.status === "error" ? "Build failed. 1 error found during type checking. No output was deployed."
    : d.status === "building" ? "Build in progress. Logs update as steps finish."
    : d.status === "canceled" ? "Build canceled before completion. No output was deployed."
    : "Build completed. 184 files (6.2 MB) deployed to 5 regions. 0 errors, 2 warnings.";

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label="Deployment details">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-950">
        <header className="flex items-start justify-between gap-3 border-b border-zinc-200 p-4 dark:border-zinc-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-mono text-sm font-semibold">{d.id}</h2>
              <StatusBadge status={d.status} />
              <Badge tone={d.env === "production" ? "blue" : "violet"}>{d.env === "production" ? "Production" : "Preview"}</Badge>
            </div>
            <p className="mt-1 break-words text-sm text-zinc-600 dark:text-zinc-400">{d.message}</p>
          </div>
          <button className="btn !p-1.5" onClick={onClose} aria-label="Close drawer"><Icon d={paths.x} /></button>
        </header>

        <div className="space-y-5 p-4">
          <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-y-2 text-sm">
            <dt className="text-zinc-500 dark:text-zinc-400">Branch</dt><dd className="break-all font-mono text-xs leading-5">{d.branch}</dd>
            <dt className="text-zinc-500 dark:text-zinc-400">Commit</dt><dd className="font-mono text-xs leading-5">{d.sha}</dd>
            <dt className="text-zinc-500 dark:text-zinc-400">URL</dt><dd className="break-all font-mono text-xs leading-5 text-blue-600 dark:text-blue-400">{d.url}</dd>
            <dt className="text-zinc-500 dark:text-zinc-400">Author</dt>
            <dd className="flex min-w-0 items-center gap-2"><Avatar name={d.author.name} color={d.author.color} size={20} /><span className="truncate">{d.author.name}</span></dd>
            <dt className="text-zinc-500 dark:text-zinc-400">Duration</dt><dd className="font-mono text-xs leading-5">{d.duration} · {d.age}</dd>
          </dl>

          <div>
            <h3 className="mb-2 text-sm font-semibold">Build steps</h3>
            <ol className="card divide-y divide-zinc-200 dark:divide-zinc-800">
              {steps.map((s, i) => (
                <li key={i} className="flex gap-3 px-3 py-2.5 text-sm">
                  <span className="w-10 shrink-0 pt-0.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">{s.t}</span>
                  <span className="mt-1 shrink-0">
                    {s.state === "running" ? <Spinner /> : <span className={`block h-2.5 w-2.5 rounded-full ${s.state === "ok" ? "bg-emerald-500" : s.state === "error" ? "bg-red-500" : "bg-zinc-400"}`} />}
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium">{s.name}</p>
                    <p className={`break-words font-mono text-xs ${s.state === "error" ? "text-red-600 dark:text-red-400" : "text-zinc-500 dark:text-zinc-400"}`}>{s.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold">Output summary</h3>
            <p className="rounded-md bg-zinc-100 p-3 font-mono text-xs leading-5 dark:bg-zinc-900">{summary}</p>
          </div>

          <div className="card p-3">
            <h3 className="text-sm font-semibold">Rollback</h3>
            {!confirm ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button className="btn btn-danger" disabled={!canRollback} onClick={() => setConfirm(true)}>Rollback to this deployment</button>
                <button className="btn" onClick={() => onRedeploy(d)}>Redeploy</button>
                {!canRollback && <span className="text-xs text-zinc-500 dark:text-zinc-400">{d.current ? "This deployment is already live." : "Only Ready deployments can be promoted."}</span>}
              </div>
            ) : (
              <div className="mt-2 rounded-md border border-red-300 bg-red-50 p-3 text-sm dark:border-red-900 dark:bg-red-950/40">
                <p>Production traffic will switch to <span className="font-mono">{d.sha.slice(0, 7)}</span>. Continue?</p>
                <div className="mt-2 flex gap-2">
                  <button className="btn btn-primary" onClick={() => { onRollback(d); setConfirm(false); }}>Confirm rollback</button>
                  <button className="btn" onClick={() => setConfirm(false)}>Cancel</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
