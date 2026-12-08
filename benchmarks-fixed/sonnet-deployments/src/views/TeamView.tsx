import { useState } from "react";
import { initialMembers, type Member, type Role } from "../data";
import { Avatar, Badge, Icon, paths } from "../ui";

const ROLES: Role[] = ["Owner", "Admin", "Developer", "Viewer"];
const tone = { Owner: "blue", Admin: "violet", Developer: "emerald", Viewer: "zinc" } as const;
const palette = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6"];

export function TeamView({ toast }: { toast: (m: string) => void }) {
  const [members, setMembers] = useState<Member[]>(initialMembers);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("Developer");
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !members.some((m) => m.email === email);
  const invite = () => {
    const local = email.split("@")[0];
    const name = local.split(/[._-]+/).map((p) => p[0]?.toUpperCase() + p.slice(1)).join(" ");
    setMembers([...members, { id: String(Date.now()), name, email, role, color: palette[members.length % palette.length], status: "invited" }]);
    toast(`Invitation sent to ${email}`);
    setEmail("");
  };
  return (
    <section className="space-y-4" aria-label="Team and access">
      <form className="card flex flex-wrap items-end gap-3 p-4" onSubmit={(e) => { e.preventDefault(); if (valid) invite(); }}>
        <label className="min-w-[14rem] flex-1 text-sm font-medium">Invite member<input className="input mt-1" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="teammate@company.com" /></label>
        <label className="text-sm font-medium">Role<div className="relative mt-1"><select className="input appearance-none pr-9" value={role} onChange={(e) => setRole(e.target.value as Role)}>{ROLES.filter((r) => r !== "Owner").map((r) => <option key={r}>{r}</option>)}</select><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500 dark:text-zinc-400"><path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" /></svg></div></label>
        <button className="btn btn-primary" disabled={!valid}>Send invite</button>
      </form>
      <ul className="card divide-y divide-zinc-200 overflow-hidden dark:divide-zinc-800">
        {members.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <Avatar name={m.name} color={m.color} size={36} />
            <div className="min-w-0 flex-1 basis-56">
              <p className="flex items-center gap-2 text-sm font-medium"><span className="truncate">{m.name}</span>{m.status === "invited" && <Badge tone="amber">Invited</Badge>}</p>
              <p className="text-xs text-zinc-500 [overflow-wrap:anywhere] dark:text-zinc-400">{m.email}</p>
            </div>
            <Badge tone={tone[m.role]}>{m.role}</Badge>
            <button className="btn btn-danger !px-2 !py-1 text-xs" disabled={m.role === "Owner"} onClick={() => { setMembers(members.filter((x) => x.id !== m.id)); toast(`Removed ${m.name}`); }}><Icon d={paths.x} className="h-3.5 w-3.5" />Remove</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
