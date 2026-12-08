import type { Health, Incident, Monitor } from '../types';

export type Tier = 'ok' | 'warn' | 'bad';

export function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function isNumber(value: number | null): value is number {
  return value !== null;
}

export function hasData(monitor: Monitor): boolean {
  return monitor.history.length > 0;
}

/** Mean of the 30-day history, or null before the first check. */
export function uptimeOf(monitor: Monitor): number | null {
  return average(monitor.history);
}

export function tierOf(percent: number): Tier {
  if (percent >= 99.9) return 'ok';
  if (percent >= 99) return 'warn';
  return 'bad';
}

export function computeKpis(monitors: Monitor[], incidents: Incident[]) {
  return {
    globalUptime: average(monitors.map(uptimeOf).filter(isNumber)),
    activeIncidents: incidents.filter((incident) => incident.status !== 'resolved').length,
    avgP95Ms: average(monitors.filter((m) => !m.paused && hasData(m)).map((m) => m.p95Ms)),
    endpoints: monitors.length,
    paused: monitors.filter((m) => m.paused).length,
  };
}

export function groupMonitors(monitors: Monitor[]): Map<string, Monitor[]> {
  const groups = new Map<string, Monitor[]>();
  for (const monitor of monitors) {
    const existing = groups.get(monitor.group);
    if (existing) {
      existing.push(monitor);
    } else {
      groups.set(monitor.group, [monitor]);
    }
  }
  return groups;
}

/** Worst health among active (not paused) monitors in a group. */
export function groupHealth(monitors: Monitor[]): Health {
  const active = monitors.filter((m) => !m.paused);
  if (active.some((m) => m.health === 'down')) return 'down';
  if (active.some((m) => m.health === 'degraded')) return 'degraded';
  return 'operational';
}

/** Average uptime per day across monitors. Index 0 is the oldest day. */
export function dailyAverage(monitors: Monitor[], days = 30): (number | null)[] {
  return Array.from({ length: days }, (_, day) =>
    average(monitors.flatMap((m) => (m.history[day] !== undefined ? [m.history[day]] : []))),
  );
}
