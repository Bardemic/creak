/** Fixed demo clock so seed data and relative times stay stable. */
export const DEMO_NOW = Date.parse('2026-12-08T09:30:00Z');

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function ago(ms: number): string {
  return new Date(DEMO_NOW - ms).toISOString();
}

export function relativeTime(iso: string, now: number = DEMO_NOW): string {
  const diff = now - Date.parse(iso);
  if (diff < MINUTE) return 'just now';
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} min ago`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)} h ago`;
  const days = Math.floor(diff / DAY);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

export function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  });
}

export { HOUR, MINUTE };
