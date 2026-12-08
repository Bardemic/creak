import type { Deployment } from "../data";
import { Badge, Icon, StatusBadge, paths } from "../ui";
import { DeploymentRow, type DeployActions } from "./DeploymentsView";

const regions = [
  { code: "iad1", name: "Washington, D.C.", latency: "18 ms", share: 46 },
  { code: "sfo1", name: "San Francisco", latency: "24 ms", share: 22 },
  { code: "fra1", name: "Frankfurt", latency: "31 ms", share: 17 },
  { code: "sin1", name: "Singapore", latency: "38 ms", share: 9 },
  { code: "syd1", name: "Sydney", latency: "41 ms", share: 6 },
];
export const PROD_URL = "https://app-production-us-east.shipyard-cloud-edge.example.com";

export function Overview({ deployments, current, actions, onPromote, onRollbackPrev, onViewAll }: {
  deployments: Deployment[]; current: Deployment; actions: DeployActions;
  onPromote: () => void; onRollbackPrev: () => void; onViewAll: () => void;
}) {
  return (
    <div className="space-y-6">
      <section className="card" aria-label="Production deployment">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <div className="flex items-center gap-2"><h2 className="text-sm font-semibold">Production deployment</h2><StatusBadge status={current.status} /></div>
          <div className="flex flex-wrap gap-2">
            <a className="btn" href={PROD_URL} target="_blank" rel="noreferrer">Visit <Icon d={paths.external} className="h-3.5 w-3.5" /></a>
            <button className="btn" onClick={onPromote}>Promote</button>
            <button className="btn btn-danger" onClick={onRollbackPrev}>Rollback</button>
          </div>
        </div>
        <div className="grid gap-6 p-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-y-3 text-sm">
            <dt className="text-zinc-500 dark:text-zinc-400">Live URL</dt>
            <dd><a href={PROD_URL} target="_blank" rel="noreferrer" className="font-mono text-xs text-blue-600 [overflow-wrap:anywhere] hover:underline dark:text-blue-400">{PROD_URL}</a></dd>
            <dt className="text-zinc-500 dark:text-zinc-400">Commit</dt>
            <dd className="min-w-0 break-words">{current.message}<span className="ml-2 font-mono text-xs text-zinc-500 dark:text-zinc-400">{current.sha.slice(0, 7)}</span></dd>
            <dt className="text-zinc-500 dark:text-zinc-400">Branch</dt>
            <dd className="flex min-w-0 items-center gap-1.5 font-mono text-xs"><Icon d={paths.branch} className="h-3.5 w-3.5 shrink-0" /><span className="break-all">{current.branch}</span></dd>
            <dt className="text-zinc-500 dark:text-zinc-400">Build duration</dt><dd className="font-mono text-xs">{current.duration}</dd>
            <dt className="text-zinc-500 dark:text-zinc-400">Status</dt><dd><StatusBadge status={current.status} /></dd>
            <dt className="text-zinc-500 dark:text-zinc-400">Deployed</dt><dd className="text-sm">{current.age} by {current.author.name}</dd>
          </dl>
          <div>
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Region breakdown</h3>
            <ul className="space-y-2">
              {regions.map((r) => (
                <li key={r.code} className="text-xs">
                  <div className="flex justify-between"><span><span className="font-mono">{r.code}</span> <span className="text-zinc-500 dark:text-zinc-400">{r.name}</span></span><span className="font-mono text-zinc-500 dark:text-zinc-400">{r.latency} · {r.share}%</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${r.share * 2}%` }} /></div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Stats">
        {[["Deployments (7d)", "48"], ["Success rate", "93.8%"], ["Median build", "41s"], ["Bandwidth (30d)", "612 GB"]].map(([k, v]) => (
          <div key={k} className="card p-4"><p className="text-xs text-zinc-500 dark:text-zinc-400">{k}</p><p className="mt-1 text-xl font-semibold">{v}</p></div>
        ))}
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-semibold">Recent deployments <Badge>{Math.min(5, deployments.length)}</Badge></h2><button className="text-sm text-blue-600 hover:underline dark:text-blue-400" onClick={onViewAll}>View all</button></div>
        <ul className="card divide-y divide-zinc-200 overflow-hidden dark:divide-zinc-800">
          {deployments.slice(0, 5).map((d) => <DeploymentRow key={d.id} d={d} actions={actions} />)}
        </ul>
      </section>
    </div>
  );
}
