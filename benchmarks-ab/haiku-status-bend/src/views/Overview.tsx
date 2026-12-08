import { useAppStore } from '../state/AppStore';
import { Card, EmptyState, IncidentStatusBadge, SeverityBadge, StatusBadge, UptimeBars } from '../components/ui';
import { formatPercent, uptimePercent, worstStatus } from '../lib/monitor';
import { relativeTime } from '../lib/clock';
import { plural } from '../lib/format';
import { SERVICE_GROUPS } from '../data/seed';
import type { Monitor } from '../types';

interface KpiProps {
  label: string;
  value: string;
  hint: string;
  tone?: 'ok' | 'warn' | 'down' | 'neutral';
}

function KpiCard({ label, value, hint, tone = 'neutral' }: KpiProps) {
  return (
    <article className={`kpi kpi-${tone}`}>
      <p className="kpi-label">{label}</p>
      <p className="kpi-value">{value}</p>
      <p className="kpi-hint">{hint}</p>
    </article>
  );
}

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function Overview() {
  const { data } = useAppStore();
  const monitors = data.monitors;
  const active = monitors.filter((m) => !m.paused);
  const openIncidents = data.incidents.filter((i) => i.status !== 'resolved');
  const globalUptime = average(monitors.map(uptimePercent));
  const avgP95 = Math.round(average(active.filter((m) => m.status !== 'down').map((m) => m.p95Ms)));
  const pausedCount = monitors.length - active.length;
  const recentIncidents = [...data.incidents]
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
    .slice(0, 5);

  const monitorById = new Map(monitors.map((m) => [m.id, m]));

  return (
    <div className="view">
      <header className="page-header">
        <div>
          <h1 className="page-title">Overview</h1>
          <p className="page-subtitle">
            Live health for {monitors.length} {plural(monitors.length, 'endpoint', 'endpoints')} across 7 regions.
          </p>
        </div>
      </header>

      <section className="kpi-grid" aria-label="Key metrics">
        <KpiCard
          label="Global uptime (30 days)"
          value={formatPercent(globalUptime)}
          hint="Average across all monitors"
          tone={globalUptime >= 99.9 ? 'ok' : 'warn'}
        />
        <KpiCard
          label="Active incidents"
          value={String(openIncidents.length)}
          hint={`${openIncidents.filter((i) => i.severity === 'critical').length} critical`}
          tone={openIncidents.length > 0 ? 'down' : 'ok'}
        />
        <KpiCard label="Avg P95 latency" value={`${avgP95} ms`} hint="Reachable endpoints only" tone="neutral" />
        <KpiCard
          label="Monitored endpoints"
          value={String(monitors.length)}
          hint={pausedCount === 0 ? 'All checks running' : `${pausedCount} paused`}
          tone="neutral"
        />
      </section>

      <div className="overview-grid">
        <section className="groups" aria-labelledby="groups-heading">
          <h2 id="groups-heading" className="section-title">Service status</h2>
          {SERVICE_GROUPS.map((group) => {
            const members = monitors.filter((m) => m.group === group);
            if (members.length === 0) return null;
            const worst = worstStatus(members);
            return (
              <Card
                key={group}
                title={group}
                className="group-card"
                actions={<StatusBadge status={worst} />}
              >
                <ul className="service-list">
                  {members.map((monitor) => (
                    <ServiceRow key={monitor.id} monitor={monitor} />
                  ))}
                </ul>
              </Card>
            );
          })}
        </section>

        <aside className="feed" aria-labelledby="feed-heading">
          <h2 id="feed-heading" className="section-title">Recent incidents</h2>
          {recentIncidents.length === 0 ? (
            <EmptyState title="No incidents on record." />
          ) : (
            <ol className="feed-list">
              {recentIncidents.map((incident) => {
                const services = incident.serviceIds
                  .map((id) => monitorById.get(id)?.name)
                  .filter(Boolean)
                  .join(', ');
                return (
                  <li key={incident.id} className="feed-item">
                    <div className="feed-meta">
                      <span className="mono">{incident.code}</span>
                      <span>{relativeTime(incident.startedAt)}</span>
                    </div>
                    <p className="feed-title">
                      <a href="#/incidents">{incident.title}</a>
                    </p>
                    <div className="feed-badges">
                      <SeverityBadge severity={incident.severity} />
                      <IncidentStatusBadge status={incident.status} />
                    </div>
                    <p className="feed-services">{services}</p>
                  </li>
                );
              })}
            </ol>
          )}
        </aside>
      </div>
    </div>
  );
}

function ServiceRow({ monitor }: { monitor: Monitor }) {
  const uptime = uptimePercent(monitor);
  return (
    <li className="service-row">
      <div className="service-main">
        <div className="service-name">
          <span className="service-title">{monitor.name}</span>
          <span className="service-region">{monitor.region}</span>
        </div>
        <StatusBadge status={monitor.status} paused={monitor.paused} />
      </div>
      <div className="service-uptime">
        <UptimeBars history={monitor.history} label={`${monitor.name} 30-day uptime`} />
        <span className="service-pct tabular">{formatPercent(uptime)}</span>
      </div>
    </li>
  );
}
