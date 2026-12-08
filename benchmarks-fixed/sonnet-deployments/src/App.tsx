import { useCallback, useEffect, useState } from "react";
import { initialDeployments, projects, type Deployment } from "./data";
import { Icon, SearchInput, paths } from "./ui";
import { DeploymentsView, type DeployActions } from "./views/DeploymentsView";
import { Drawer } from "./views/Drawer";
import { Overview } from "./views/Overview";
import { EnvVarsView } from "./views/EnvVarsView";
import { DomainsView } from "./views/DomainsView";
import { TeamView } from "./views/TeamView";

const TABS = ["Overview", "Deployments", "Environment Variables", "Domains", "Team & Access"] as const;
type Tab = (typeof TABS)[number];

export default function App() {
  const [dark, setDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  const [tab, setTab] = useState<Tab>("Overview");
  const [project, setProject] = useState(projects[0]);
  const [menu, setMenu] = useState(false);
  const [branchQ, setBranchQ] = useState("");
  const [deployments, setDeployments] = useState<Deployment[]>(initialDeployments);
  const [open, setOpen] = useState<Deployment | null>(null);
  const [toastMsg, setToastMsg] = useState("");

  useEffect(() => { document.documentElement.classList.toggle("dark", dark); }, [dark]);
  useEffect(() => { if (!toastMsg) return; const t = setTimeout(() => setToastMsg(""), 2800); return () => clearTimeout(t); }, [toastMsg]);
  const toast = useCallback((m: string) => setToastMsg(m), []);

  const current = deployments.find((d) => d.current) ?? deployments[0];
  const visible = branchQ.trim() ? deployments.filter((d) => d.branch.toLowerCase().includes(branchQ.trim().toLowerCase())) : deployments;

  const rollback = (d: Deployment) => {
    setDeployments((ds) => ds.map((x) => ({ ...x, current: x.id === d.id })));
    setOpen(null);
    toast(`Rolled back production to ${d.sha.slice(0, 7)}`);
  };
  const redeploy = (d: Deployment) => {
    const n: Deployment = { ...d, id: `dpl_re${Date.now().toString(36)}`, status: "building", age: "just now", duration: "0s", current: false };
    setDeployments((ds) => [n, ...ds]);
    toast(`Redeploying ${d.sha.slice(0, 7)}…`);
    setTimeout(() => setDeployments((ds) => ds.map((x) => (x.id === n.id ? { ...x, status: "ready", duration: d.duration === "0s" ? "35s" : d.duration } : x))), 4000);
  };
  const actions: DeployActions = { inspect: setOpen, redeploy, rollback: (d) => setOpen(d) };

  const promote = () => {
    const c = deployments.find((d) => d.env === "preview" && d.status === "ready");
    if (!c) return toast("No Ready preview deployment to promote.");
    rollback(c);
    toast(`Promoted ${c.branch.slice(0, 32)} to production`);
  };
  const rollbackPrev = () => {
    const p = deployments.find((d) => d.env === "production" && d.status === "ready" && !d.current);
    if (!p) return toast("No previous production deployment available.");
    rollback(p);
  };

  return (
    <div className="min-h-dvh">
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
          <div className="flex items-center gap-2 font-semibold">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3L22 20H2z" fill="currentColor" /></svg>
            Shipyard
          </div>
          <span className="text-zinc-300 dark:text-zinc-700">/</span>
          <div className="relative">
            <button className="btn" onClick={() => setMenu(!menu)} aria-haspopup="listbox" aria-expanded={menu}>{project}<Icon d={paths.chevron} className="h-3.5 w-3.5" /></button>
            {menu && (
              <ul role="listbox" className="absolute left-0 top-full z-30 mt-1 w-56 rounded-md border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
                {projects.map((p) => (
                  <li key={p}><button role="option" aria-selected={p === project} className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800" onClick={() => { setProject(p); setMenu(false); toast(`Switched to ${p}`); }}>{p}{p === project && <Icon d={paths.check} className="h-3.5 w-3.5" />}</button></li>
                ))}
              </ul>
            )}
          </div>
          <div className="ml-auto flex w-full items-center gap-2 sm:w-auto">
            <SearchInput value={branchQ} onChange={(v) => { setBranchQ(v); if (v && tab !== "Deployments") setTab("Deployments"); }} placeholder="Search branches…" className="flex-1 sm:w-56 sm:flex-none" />
            <button className="btn !p-2" onClick={() => setDark(!dark)} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}><Icon d={dark ? paths.sun : paths.moon} /></button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4" aria-label="Project">
          {TABS.map((t) => (
            <button key={t} onClick={() => setTab(t)} aria-current={tab === t ? "page" : undefined}
              className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm ${tab === t ? "border-zinc-900 font-medium dark:border-zinc-100" : "border-transparent text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"}`}>{t}</button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        {tab === "Overview" && <Overview deployments={visible} current={current} actions={actions} onPromote={promote} onRollbackPrev={rollbackPrev} onViewAll={() => setTab("Deployments")} />}
        {tab === "Deployments" && <DeploymentsView deployments={visible} actions={actions} />}
        {tab === "Environment Variables" && <EnvVarsView toast={toast} />}
        {tab === "Domains" && <DomainsView toast={toast} />}
        {tab === "Team & Access" && <TeamView toast={toast} />}
      </main>

      {open && <Drawer d={open} onClose={() => setOpen(null)} onRollback={rollback} onRedeploy={(d) => { redeploy(d); setOpen(null); }} />}
      {toastMsg && <div role="status" className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-md bg-zinc-900 px-4 py-2 text-sm text-white shadow-lg dark:bg-zinc-100 dark:text-zinc-900">{toastMsg}</div>}
    </div>
  );
}
