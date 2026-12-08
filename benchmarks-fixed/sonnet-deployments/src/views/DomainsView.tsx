import { useState } from "react";
import { initialDomains, type Domain } from "../data";
import { Badge, Icon, paths } from "../ui";

const sslTone = { valid: "emerald", pending: "amber", error: "red" } as const;
const sslLabel = { valid: "SSL valid", pending: "SSL pending", error: "SSL error" } as const;

export function DomainsView({ toast }: { toast: (m: string) => void }) {
  const [domains, setDomains] = useState<Domain[]>(initialDomains);
  const [name, setName] = useState("");
  const valid = /^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(name.trim());
  const add = () => {
    const n = name.trim().toLowerCase();
    setDomains([{ id: String(Date.now()), name: n, ssl: "pending", target: "Production", records: [{ type: "CNAME", name: n.split(".")[0], value: "cname.shipyard-cloud-edge.example.com" }] }, ...domains]);
    toast(`Added ${n}. Waiting for DNS verification.`);
    setName("");
  };
  return (
    <section className="space-y-4" aria-label="Domains">
      <form className="flex max-w-xl gap-2" onSubmit={(e) => { e.preventDefault(); if (valid) add(); }}>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="example.com" aria-label="Domain name" />
        <button className="btn btn-primary shrink-0" disabled={!valid}>Add domain</button>
      </form>
      <ul className="space-y-3">
        {domains.map((d) => (
          <li key={d.id} className="card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold [overflow-wrap:anywhere]">{d.name}</p>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">Assigned to {d.target}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={sslTone[d.ssl]}>{sslLabel[d.ssl]}</Badge>
                <button className="btn btn-danger !px-2 !py-1 text-xs" onClick={() => { setDomains(domains.filter((x) => x.id !== d.id)); toast(`Removed ${d.name}`); }}><Icon d={paths.trash} className="h-3.5 w-3.5" />Remove</button>
              </div>
            </div>
            <div className="mt-3 overflow-x-auto rounded-md bg-zinc-100 dark:bg-zinc-800/60">
              <table className="w-full min-w-[28rem] text-left font-mono text-xs">
                <thead className="text-zinc-500 dark:text-zinc-400"><tr><th className="px-3 py-1.5 font-medium">Type</th><th className="px-3 py-1.5 font-medium">Name</th><th className="px-3 py-1.5 font-medium">Value</th></tr></thead>
                <tbody>{d.records.map((r, i) => <tr key={i} className="border-t border-zinc-200 dark:border-zinc-700"><td className="px-3 py-1.5">{r.type}</td><td className="break-all px-3 py-1.5">{r.name}</td><td className="break-all px-3 py-1.5">{r.value}</td></tr>)}</tbody>
              </table>
            </div>
            {d.ssl === "error" && <p className="mt-2 text-xs text-red-600 dark:text-red-400">Certificate issuance failed: CAA record blocks the issuing authority. Update DNS and retry.</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
