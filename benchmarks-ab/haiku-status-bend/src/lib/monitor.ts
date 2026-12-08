import type { Monitor, MonitorStatus } from '../types';

/** Average of the 30-day history, rounded to two decimals. */
export function uptimePercent(monitor: Pick<Monitor, 'history'>): number {
  const total = monitor.history.reduce((sum, value) => sum + value, 0);
  return Math.round((total / monitor.history.length) * 100) / 100;
}

export function formatPercent(value: number): string {
  return `${value.toFixed(2)}%`;
}

export const STATUS_LABEL: Record<MonitorStatus, string> = {
  operational: 'Operational',
  degraded: 'Degraded',
  down: 'Down',
};

const SEVERITY_RANK: Record<MonitorStatus, number> = { operational: 0, degraded: 1, down: 2 };

/** Returns the worst status found in a list. */
export function worstStatus(monitors: Monitor[]): MonitorStatus {
  return monitors.reduce<MonitorStatus>(
    (worst, monitor) => (SEVERITY_RANK[monitor.status] > SEVERITY_RANK[worst] ? monitor.status : worst),
    'operational',
  );
}

/** Maps one day's uptime value to a bar tone. */
export function dayTone(value: number): 'ok' | 'warn' | 'down' {
  if (value >= 99.9) return 'ok';
  if (value >= 99) return 'warn';
  return 'down';
}
