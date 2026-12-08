import { useState } from "react";
import { initialEnvVars, type EnvVar } from "../data";
import { Badge, Empty, Icon, SearchInput, paths } from "../ui";

type Target = EnvVar["targets"][number];
const TARGETS: Target[] = ["Production", "Preview", "Development"];
const tone = { Production: "blue", Preview: "violet", Development: "amber" } as const;

function Row({ v, onDelete, toast }: { v: EnvVar; onDelete: () => void; toast: (m: string) => void }) {
  const [show, setShow] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(v.value); } catch { /* clipboard may be unavailable */ }
    toast(`Copied ${v.key}`);
  };
  return (
    <li className="grid gap-2 px-4 py-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_236px_auto] lg:items-center">
      <div className="min-w-0">
        <p className="font-mono text-sm font-medium [overflow-wrap:anywhere]">{v.key}</p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">Updated {v.updated}</p>
      </div>
      <code className="min-w-0 truncate rounded bg-zinc-100 px-2 py-1 font-mono text-xs dark:bg-zinc-800" title={show ? v.value : "Hidden"}>
        {show ? v.value : "•".repeat(Math.min(24, Math.max(8, v.value.length)))}
      </code>
      <div className="flex flex-wrap gap-1">{v.targets.map((t) => <Badge key={t} tone={tone[t]}>{t}</Badge>)}</div>
      <div className="flex items-center gap-1 lg:justify-end">
        <button className="btn !p-1.5" onClick={() => setShow(!show)} aria-label={show ? `Hide ${v.key}` : `Reveal ${v.key}`}><Icon d={show ? paths.eyeOff : paths.eye} /></button>
        <button className="btn !p-1.5" onClick={copy} aria-label={`Copy ${v.key}`}><Icon d={paths.copy} /></button>
        {confirm ? (
          <>
            <button className="btn btn-danger !px-2 !py-1 text-xs" onClick={onDelete}>Delete</button>
            <button className="btn !px-2 !py-1 text-xs" onClick={() => setConfirm(false)}>Keep</button>
          </>
        ) : <button className="btn btn-danger !p-1.5" onClick={() => setConfirm(true)} aria-label={`Delete ${v.key}`}><Icon d={paths.trash} /></button>}
      </div>
    </li>
  );
}

export function EnvVarsView({ toast }: { toast: (m: string) => void }) {
  const [vars, setVars] = useState(initialEnvVars);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [targets, setTargets] = useState<Target[]>(["Production", "Preview", "Development"]);
  const keyValid = /^[A-Z_][A-Z0-9_]*$/i.test(key);
  const dup = vars.some((v) => v.key === key);
  const error = key && !keyValid ? "Use letters, numbers, and underscores only." : dup ? "A variable with this key already exists." : targets.length === 0 ? "Select at least one environment." : "";
  const canSave = keyValid && !dup && value.length > 0 && targets.length > 0;

  const save = () => {
    setVars([{ id: String(Date.now()), key, value, targets, updated: "just now" }, ...vars]);
    toast(`Added ${key}`);
    setKey(""); setValue(""); setAdding(false);
  };
  const rows = vars.filter((v) => v.key.toLowerCase().includes(q.toLowerCase()));

  return (
    <section aria-label="Environment variables" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SearchInput value={q} onChange={setQ} placeholder="Search variables…" className="w-full max-w-md" />
        <button className="btn btn-primary" onClick={() => setAdding(!adding)}><Icon d={paths.plus} />Add Environment Variable</button>
      </div>
      {adding && (
        <form className="card space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); if (canSave) save(); }}>
          <div className="grid gap-3 lg:grid-cols-2">
            <label className="block text-sm font-medium">Key<input className="input mt-1 font-mono" value={key} onChange={(e) => setKey(e.target.value)} placeholder="EXAMPLE_API_KEY" /></label>
            <label className="block text-sm font-medium">Value<textarea className="input mt-1 min-h-[2.25rem] font-mono" rows={2} value={value} onChange={(e) => setValue(e.target.value)} placeholder="Paste a value or multi-line secret" /></label>
          </div>
          <fieldset className="flex flex-wrap items-center gap-4 text-sm">
            <legend className="sr-only">Environments</legend>
            {TARGETS.map((t) => (
              <label key={t} className="flex items-center gap-2"><input type="checkbox" checked={targets.includes(t)} onChange={() => setTargets(targets.includes(t) ? targets.filter((x) => x !== t) : [...targets, t])} />{t}</label>
            ))}
          </fieldset>
          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
          <div className="flex gap-2"><button type="submit" className="btn btn-primary" disabled={!canSave}>Save</button><button type="button" className="btn" onClick={() => setAdding(false)}>Cancel</button></div>
        </form>
      )}
      <div className="card overflow-hidden">
        {rows.length === 0 ? <Empty>No environment variables found.</Empty> : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {rows.map((v) => <Row key={v.id} v={v} toast={toast} onDelete={() => { setVars(vars.filter((x) => x.id !== v.id)); toast(`Deleted ${v.key}`); }} />)}
          </ul>
        )}
      </div>
    </section>
  );
}
