/** Fixed "current time" so the seeded SLA timers stay stable across reloads. */
export const NOW_ISO = "2026-12-06T14:00:00.000Z";
export const NOW_MS = Date.parse(NOW_ISO);

const SLA_TARGET_MINUTES: Record<"Urgent" | "High" | "Normal" | "Low", number> = {
  Urgent: 60,
  High: 4 * 60,
  Normal: 8 * 60,
  Low: 24 * 60,
};

export function slaTargetMinutes(priority: keyof typeof SLA_TARGET_MINUTES): number {
  return SLA_TARGET_MINUTES[priority];
}

/** Formats a minute count as "45m", "3h 05m", or "2d 4h". */
export function formatDuration(totalMinutes: number): string {
  const minutes = Math.max(0, Math.round(totalMinutes));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  if (hours < 48) return `${hours}h ${String(remMinutes).padStart(2, "0")}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
}

export type SlaState =
  | { kind: "met"; label: string }
  | { kind: "running"; label: string; minutesLeft: number }
  | { kind: "breached"; label: string };

/** Describes the SLA state of a ticket relative to NOW_MS. */
export function slaState(
  createdAt: string,
  slaDueAt: string,
  firstResponseMinutes: number | null,
): SlaState {
  if (firstResponseMinutes !== null) {
    const limit = (Date.parse(slaDueAt) - Date.parse(createdAt)) / 60000;
    return firstResponseMinutes <= limit
      ? { kind: "met", label: `Replied in ${formatDuration(firstResponseMinutes)}` }
      : { kind: "breached", label: `Replied late (${formatDuration(firstResponseMinutes)})` };
  }
  const minutesLeft = (Date.parse(slaDueAt) - NOW_MS) / 60000;
  if (minutesLeft < 0) {
    return { kind: "breached", label: `Overdue by ${formatDuration(-minutesLeft)}` };
  }
  return { kind: "running", label: `${formatDuration(minutesLeft)} left`, minutesLeft };
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatRelative(iso: string): string {
  const minutes = (NOW_MS - Date.parse(iso)) / 60000;
  if (minutes < 1) return "just now";
  return `${formatDuration(minutes)} ago`;
}

export function initials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
