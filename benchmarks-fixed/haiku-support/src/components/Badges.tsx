import type { Priority, TicketStatus } from "../lib/types";
import { initials, slaState } from "../lib/format";

const PRIORITY_CLASS: Record<Priority, string> = {
  Low: "badge-low",
  Normal: "badge-normal",
  High: "badge-high",
  Urgent: "badge-urgent",
};

const STATUS_CLASS: Record<TicketStatus, string> = {
  Open: "badge-open",
  Pending: "badge-pending",
  Solved: "badge-solved",
};

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <span className={`badge ${PRIORITY_CLASS[priority]}`}>{priority}</span>;
}

export function StatusBadge({ status }: { status: TicketStatus }) {
  return <span className={`badge ${STATUS_CLASS[status]}`}>{status}</span>;
}

export function Avatar({ name }: { name: string }) {
  return (
    <span className="avatar" aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export function AssigneeCell({ name }: { name: string }) {
  if (name === "Unassigned") {
    return <span className="muted">Unassigned</span>;
  }
  return (
    <span className="assignee">
      <Avatar name={name} />
      <span className="assignee-name">{name}</span>
    </span>
  );
}

export function SlaText({
  createdAt,
  slaDueAt,
  firstResponseMinutes,
}: {
  createdAt: string;
  slaDueAt: string;
  firstResponseMinutes: number | null;
}) {
  const state = slaState(createdAt, slaDueAt, firstResponseMinutes);
  const className =
    state.kind === "met" ? "sla-met" : state.kind === "running" ? "sla-running" : "sla-breached";
  return <span className={`sla ${className}`}>{state.label}</span>;
}
