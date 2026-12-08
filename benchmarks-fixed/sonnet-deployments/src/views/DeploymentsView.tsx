import { useMemo, useState } from "react";
import type { Deployment, Env, Status } from "../data";
import { Avatar, Badge, Empty, Icon, Pills, SearchInput, StatusBadge, paths } from "../ui";

const ENVS = ["All", "Production", "Preview"] as const;
const STATUSES = ["All", "Ready", "Building", "Error", "Canceled"] as const;

export interface DeployActions {
  inspect: (d: Deployment) => void;
  redeploy: (d: Deployment) => void;
  rollback: (d: Deployment) => void;
}

export function DeploymentRow({ d, actions }: { d: Deployment; actions: DeployActions }) {
  return (
    <li className="grid grid-cols-1 gap-3 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/40 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_minmax(0,1.3fr)_344px] lg:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => actions.inspect(d)} className="truncate font-mono text-xs text-zinc-500 hover:underline dark:text-zinc-400">{d.id}</button>
          <Badge tone={d.env === "production" ? "blue" : "violet"}>{d.env === "production" ? "Production" : "Preview"}</Badge>
          {d.current && <Badge tone="emerald">Current</Badge>}
          <StatusBadge status={d.status} />
        </div>
        <a href={d.url} onClick={(e) => e.preventDefault()} title={d.url} className="mt-1 block truncate font-mono text-xs text-blue-600 hover:underline dark:text-blue-400">{d.url.replace("https://", "")}</a>
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm" title={d.message}>{d.message}</p>
        <p className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
          <Icon d={paths.branch} className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate font-mono" title={d.branch}>{d.branch}</span>
          <span className="shrink-0 font-mono">· {d.sha.slice(0, 7)}</span>
        </p>
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <Avatar name={d.author.name} color={d.author.color} />
        <div className="min-w-0 text-xs">
          <p className="truncate font-medium">{d.author.name}</p>
          <p className="truncate text-zinc-500 dark:text-zinc-400" title={d.author.email}>{d.author.email}</p>
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3 lg:justify-end">
        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 sm:block sm:text-right">
          <p className="font-mono text-zinc-700 dark:text-zinc-300">{d.duration}</p>
          <p className="whitespace-nowrap">{d.age}</p>
        </div>
        <div className="flex flex-wrap gap-1.5 sm:flex-nowrap sm:gap-1">
          <button className="btn !px-2 !py-1 text-xs" onClick={() => actions.inspect(d)}>Inspect Logs</button>
          <button className="btn !px-2 !py-1 text-xs" onClick={() => actions.redeploy(d)}>Redeploy</button>
          <button className="btn !px-2 !py-1 text-xs" disabled={d.current || d.status !== "ready"} onClick={() => actions.rollback(d)}>Rollback</button>
        </div>
      </div>
    </li>
  );
}

export function DeploymentsView({ deployments, actions }: { deployments: Deployment[]; actions: DeployActions }) {
  const [q, setQ] = useState("");
  const [env, setEnv] = useState<(typeof ENVS)[number]>("All");
  const [status, setStatus] = useState<(typeof STATUSES)[number]>("All");

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return deployments.filter((d) => {
      if (env !== "All" && d.env !== (env.toLowerCase() as Env)) return false;
      if (status !== "All" && d.status !== (status.toLowerCase() as Status)) return false;
      if (!needle) return true;
      return [d.branch, d.message, d.sha, d.author.name, d.author.email, d.url, d.id].some((s) => s.toLowerCase().includes(needle));
    });
  }, [deployments, q, env, status]);

  return (
    <section aria-label="Deployments">
      <div className="mb-4 flex flex-col gap-3">
        <SearchInput value={q} onChange={setQ} placeholder="Search by branch, commit, author, or URL…" className="max-w-md" />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex items-center gap-2"><span className="text-xs text-zinc-500 dark:text-zinc-400">Environment</span><Pills options={ENVS} value={env} onChange={setEnv} /></div>
          <div className="flex items-center gap-2"><span className="text-xs text-zinc-500 dark:text-zinc-400">Status</span><Pills options={STATUSES} value={status} onChange={setStatus} /></div>
        </div>
      </div>
      <div className="card overflow-hidden">
        <div className="border-b border-zinc-200 px-4 py-2 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">{rows.length} of {deployments.length} deployments</div>
        {rows.length === 0 ? <Empty>No deployments match your filters.</Empty> : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {rows.map((d) => <DeploymentRow key={d.id} d={d} actions={actions} />)}
          </ul>
        )}
      </div>
    </section>
  );
}
