import { NOW_MS, median, slaTargetMinutes } from "./format";
import type { Ticket } from "./types";

export interface TicketMetrics {
  openCount: number;
  urgentOpenCount: number;
  highOpenCount: number;
  medianFirstResponse: number | null;
  slaCompliancePct: number | null;
  slaMetCount: number;
  slaTotalCount: number;
  csatAverage: number | null;
  csatResponses: number;
}

/** Computes the KPI values shown on the Tickets view. */
export function computeMetrics(tickets: Ticket[]): TicketMetrics {
  const open = tickets.filter((t) => t.status !== "Solved");
  const responded = tickets.filter((t) => t.firstResponseMinutes !== null);

  const respondedMet = responded.filter(
    (t) => (t.firstResponseMinutes ?? Infinity) <= slaTargetMinutes(t.priority),
  ).length;

  // Unanswered tickets past their due time count as SLA misses.
  const overdueUnanswered = tickets.filter(
    (t) => t.firstResponseMinutes === null && Date.parse(t.slaDueAt) < NOW_MS,
  ).length;

  const slaTotalCount = responded.length + overdueUnanswered;
  const csat = tickets.map((t) => t.csat).filter((value): value is number => value !== null);

  return {
    openCount: open.length,
    urgentOpenCount: open.filter((t) => t.priority === "Urgent").length,
    highOpenCount: open.filter((t) => t.priority === "High").length,
    medianFirstResponse: median(
      responded.map((t) => t.firstResponseMinutes ?? 0),
    ),
    slaCompliancePct: slaTotalCount === 0 ? null : Math.round((respondedMet / slaTotalCount) * 100),
    slaMetCount: respondedMet,
    slaTotalCount,
    csatAverage: csat.length === 0 ? null : csat.reduce((sum, v) => sum + v, 0) / csat.length,
    csatResponses: csat.length,
  };
}
