import { useMemo } from 'react';
import { useStore } from '../state/store';
import { formatMs, formatPercent, plural, timeAgo } from '../lib/format';
import {
  average,
  computeKpis,
  dailyAverage,
  groupHealth,
  groupMonitors,
  isNumber,
  uptimeOf,
} from '../lib/metrics';
import { INCIDENT_STATUS_LABEL, KpiCard, SeverityBadge, StatusBadge, UptimeBar } from '../components/ui';

export function OverviewView() {
  const { state } = useStore();

  const kpis = useMemo(() => computeKpis(state.monitors, state.incidents), [state.monitors, state.incidents]);

  const groups = useMemo(
    () =>
      Array.from(groupMonitors(state.monitors), ([name, monitors]) => ({
        name,
        monitors,
        health: groupHealth(monitors),
        daily: dailyAverage(monitors),
        uptime: average(monitors.map(uptimeOf).filter(isNumber)),
      })),
    [state.monitors],
  );

  const recent = useMemo(
    () =>
      [...state.incidents].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 5),
    [state.incidents],
  );

  return (
    <div className="stack">
      <section className="view-header">
        <div>
          <h1>Overview</h1>
          <p>Live status for your production endpoints and services.</p>
        </div>
      </section>

      <section className="kpi-grid" aria-label="Key metrics">
        <KpiCard
          label="Global uptime"
          value={formatPercent(kpis.globalUptime)}
          hint="30-day average across all endpoints"
          icon="overview"
        />
        <KpiCard
          label="Active incidents"
          value={String(kpis.activeIncidents)}
          hint="Investigating, identified, or monitoring"
          icon="incidents"
        />
        <KpiCard
          label="Avg P95 latency"
          value={formatMs(kpis.avgP95Ms)}
          hint="Active endpoints with data"
          icon="clock"
        />
        <KpiCard
          label="Monitored endpoints"
          value={String(kpis.endpoints)}
          hint={`${plural(kpis.paused, 'paused check')}`}
          icon="globe"
        />
      </section>

      <div className="two-col">
        <section className="card" aria-labelledby="services-title">
          <div className="card-header">
            <div>
              <h2 id="services-title">Services</h2>
              <p>Health and 30-day uptime by service group</p>
            </div>
          </div>
          <div className="card-body">
            <ul className="service-list">
              {groups.map((group) => (
                <li key={group.name} className="service-row">
                  <div className="service-meta">
                    <div className="service-name">
                      <span>{group.name}</span>
                      <StatusBadge health={group.health} />
                      <span className="muted small">{plural(group.monitors.length, 'endpoint')}</span>
                    </div>
                    <span className="uptime-value">{formatPercent(group.uptime)}</span>
                  </div>
                  <UptimeBar values={group.daily} label={`${group.name}: daily uptime for the last 30 days`} />
                  <div className="uptime-axis" aria-hidden="true">
                    <span>30 days ago</span>
                    <span>Today</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="card" aria-labelledby="feed-title">
          <div className="card-header">
            <div>
              <h2 id="feed-title">Recent incidents</h2>
              <p>The five most recent events</p>
            </div>
          </div>
          <div className="card-body">
            <ol className="feed">
              {recent.map((incident) => {
                const latest = incident.updates.at(-1);
                return (
                  <li key={incident.id}>
                    <a className="feed-item" href="#/incidents">
                      <span className="row gap-sm wrap">
                        <SeverityBadge severity={incident.severity} />
                        <span className="muted small">{timeAgo(incident.startedAt)}</span>
                      </span>
                      <span className="feed-title">{incident.title}</span>
                      <span className="muted small">
                        {INCIDENT_STATUS_LABEL[incident.status]}
                        {latest ? ` · ${latest.message}` : ''}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>
      </div>
    </div>
  );
}
