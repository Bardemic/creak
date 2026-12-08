import { useMemo, useState } from "react";
import { formatDuration, slaTargetMinutes } from "../lib/format";
import { computeMetrics } from "../lib/metrics";
import type { Priority, Ticket, TicketStatus } from "../lib/types";
import { AssigneeCell, PriorityBadge, SlaText, StatusBadge } from "./Badges";
import { SearchIcon } from "./Icons";
import { TicketDrawer } from "./TicketDrawer";

const PRIORITIES: Priority[] = ["Urgent", "High", "Normal", "Low"];
const STATUSES: TicketStatus[] = ["Open", "Pending", "Solved"];

interface TicketsViewProps {
  tickets: Ticket[];
  onUpdateTicket: (id: string, patch: Partial<Ticket>) => void;
  onAddReply: (id: string, body: string) => void;
}

export function TicketsView({ tickets, onUpdateTicket, onAddReply }: TicketsViewProps) {
  const [query, setQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<"All" | Priority>("All");
  const [statusFilter, setStatusFilter] = useState<"All" | TicketStatus>("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const metrics = useMemo(() => computeMetrics(tickets), [tickets]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return tickets.filter((t) => {
      if (priorityFilter !== "All" && t.priority !== priorityFilter) return false;
      if (statusFilter !== "All" && t.status !== statusFilter) return false;
      if (!needle) return true;
      return [t.id, t.subject, t.customerEmail, t.assignee].some((field) =>
        field.toLowerCase().includes(needle),
      );
    });
  }, [tickets, query, priorityFilter, statusFilter]);

  const selected = tickets.find((t) => t.id === selectedId) ?? null;

  const compliance = metrics.slaCompliancePct;

  return (
    <>
      <section className="kpi-grid" aria-label="Key performance indicators">
        <div className="card kpi">
          <span className="kpi-label">Open tickets</span>
          <span className="kpi-value">{metrics.openCount}</span>
          <span className="kpi-foot">
            {metrics.urgentOpenCount} urgent, {metrics.highOpenCount} high priority
          </span>
        </div>

        <div className="card kpi">
          <span className="kpi-label">Median first response</span>
          <span className="kpi-value">
            {metrics.medianFirstResponse === null ? "—" : formatDuration(metrics.medianFirstResponse)}
          </span>
          <span className="kpi-foot">Across all replied tickets</span>
        </div>

        <div className="card kpi">
          <span className="kpi-label">SLA compliance</span>
          <span className="kpi-value">{compliance === null ? "—" : `${compliance}%`}</span>
          <div className="kpi-bar" aria-hidden="true">
            <span style={{ width: `${compliance ?? 0}%` }} />
          </div>
          <span className="kpi-foot">
            {metrics.slaMetCount} of {metrics.slaTotalCount} first replies on time
          </span>
        </div>

        <div className="card kpi">
          <span className="kpi-label">CSAT</span>
          <span className="kpi-value">
            {metrics.csatAverage === null ? "—" : `${metrics.csatAverage.toFixed(1)} / 5`}
          </span>
          <div className="kpi-bar" aria-hidden="true">
            <span style={{ width: `${((metrics.csatAverage ?? 0) / 5) * 100}%` }} />
          </div>
          <span className="kpi-foot">{metrics.csatResponses} survey responses</span>
        </div>
      </section>

      <section className="card" aria-label="Ticket queue">
        <div className="filter-bar">
          <div className="search">
            <SearchIcon />
            <input
              className="input"
              type="search"
              placeholder="Search by ID, subject, email, or agent"
              aria-label="Search tickets"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>

          <select
            className="select"
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(event) => setPriorityFilter(event.target.value as "All" | Priority)}
          >
            <option value="All">All priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            className="select"
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as "All" | TicketStatus)}
          >
            <option value="All">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <span className="muted">
            {visible.length} of {tickets.length} tickets
          </span>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Ticket</th>
                <th scope="col">Subject</th>
                <th scope="col" className="hide-laptop">Customer</th>
                <th scope="col">Priority</th>
                <th scope="col" className="hide-tablet">Status</th>
                <th scope="col">Assignee</th>
                <th scope="col">SLA</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((t) => (
                <tr
                  key={t.id}
                  tabIndex={0}
                  aria-selected={t.id === selectedId}
                  onClick={() => setSelectedId(t.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedId(t.id);
                    }
                  }}
                >
                  <td className="mono">{t.id}</td>
                  <td>
                    <div className="cell-subject">
                      <strong title={t.subject}>{t.subject}</strong>
                      <span className="muted truncate">{t.category}</span>
                    </div>
                  </td>
                  <td className="hide-laptop">
                    <span
                      className="truncate"
                      style={{ display: "block", maxWidth: 180 }}
                      title={t.customerEmail}
                    >
                      {t.customerEmail}
                    </span>
                  </td>
                  <td>
                    <PriorityBadge priority={t.priority} />
                  </td>
                  <td className="hide-tablet">
                    <StatusBadge status={t.status} />
                  </td>
                  <td>
                    <AssigneeCell name={t.assignee} />
                  </td>
                  <td>
                    <SlaText
                      createdAt={t.createdAt}
                      slaDueAt={t.slaDueAt}
                      firstResponseMinutes={t.firstResponseMinutes}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visible.length === 0 && <div className="empty">No tickets match these filters.</div>}
        </div>

        <div className="ticket-card-list">
          {visible.map((t) => (
            <button key={t.id} type="button" className="ticket-card" onClick={() => setSelectedId(t.id)}>
              <div className="ticket-card-row">
                <span className="mono muted">{t.id}</span>
                <PriorityBadge priority={t.priority} />
              </div>
              <strong>{t.subject}</strong>
              <span className="muted truncate">{t.customerEmail}</span>
              <div className="ticket-card-row">
                <AssigneeCell name={t.assignee} />
                <SlaText
                  createdAt={t.createdAt}
                  slaDueAt={t.slaDueAt}
                  firstResponseMinutes={t.firstResponseMinutes}
                />
              </div>
            </button>
          ))}
          {visible.length === 0 && <div className="empty">No tickets match these filters.</div>}
        </div>
      </section>

      {selected && (
        <TicketDrawer
          ticket={selected}
          targetMinutes={slaTargetMinutes(selected.priority)}
          onClose={() => setSelectedId(null)}
          onUpdate={(patch) => onUpdateTicket(selected.id, patch)}
          onReply={(body) => onAddReply(selected.id, body)}
        />
      )}
    </>
  );
}
