import { useId, useMemo, useState, type FormEvent } from 'react';
import { useAppStore } from '../state/AppStore';
import {
  Button,
  Dialog,
  EmptyState,
  INCIDENT_STATUS_LABEL,
  IncidentStatusBadge,
  SeverityBadge,
  StatusBadge,
} from '../components/ui';
import { formatTimestamp, relativeTime } from '../lib/clock';
import type { Incident, IncidentStatus, Severity } from '../types';

type StatusTab = 'open' | 'resolved' | 'all';

const TABS: { id: StatusTab; label: string }[] = [
  { id: 'open', label: 'Open' },
  { id: 'resolved', label: 'Resolved' },
  { id: 'all', label: 'All' },
];

const SEVERITIES: ('all' | Severity)[] = ['all', 'critical', 'major', 'minor'];
const SEVERITY_NAMES: Record<'all' | Severity, string> = { all: 'All severities', critical: 'Critical', major: 'Major', minor: 'Minor' };

export function Incidents() {
  const { data } = useAppStore();
  const [tab, setTab] = useState<StatusTab>('open');
  const [severity, setSeverity] = useState<'all' | Severity>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const severityId = useId();

  const visible = useMemo(() => {
    return [...data.incidents]
      .filter((i) => {
        if (tab === 'open' && i.status === 'resolved') return false;
        if (tab === 'resolved' && i.status !== 'resolved') return false;
        if (severity !== 'all' && i.severity !== severity) return false;
        return true;
      })
      .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  }, [data.incidents, tab, severity]);

  const selected = selectedId ? data.incidents.find((i) => i.id === selectedId) ?? null : null;

  return (
    <div className="view">
      <header className="page-header">
        <div>
          <h1 className="page-title">Incidents</h1>
          <p className="page-subtitle">Track impact, post updates, and close the loop with customers.</p>
        </div>
      </header>

      <div className="toolbar toolbar-incidents">
        <div className="filter-tabs" role="group" aria-label="Filter by incident state">
          {TABS.map((t) => (
            <button key={t.id} type="button" className="filter-tab" aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="field severity-field">
          <label htmlFor={severityId} className="field-label">Severity</label>
          <select id={severityId} className="input" value={severity} onChange={(e) => setSeverity(e.target.value as 'all' | Severity)}>
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>{SEVERITY_NAMES[s]}</option>
            ))}
          </select>
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState title="No incidents match these filters." />
      ) : (
        <ul className="incident-list">
          {visible.map((incident) => (
            <li key={incident.id}>
              <button type="button" className="incident-row" onClick={() => setSelectedId(incident.id)}>
                <span className="incident-main">
                  <span className="incident-code mono">{incident.code}</span>
                  <span className="incident-title">{incident.title}</span>
                  <span className="incident-meta">
                    Started {relativeTime(incident.startedAt)} · {incident.updates.length} updates
                  </span>
                </span>
                <span className="incident-badges">
                  <SeverityBadge severity={incident.severity} />
                  <IncidentStatusBadge status={incident.status} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected && <IncidentDrawer incident={selected} onClose={() => setSelectedId(null)} />}
    </div>
  );
}

function IncidentDrawer({ incident, onClose }: { incident: Incident; onClose: () => void }) {
  const { data, dispatch } = useAppStore();
  const [status, setStatus] = useState<IncidentStatus>(incident.status === 'resolved' ? 'monitoring' : incident.status);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [posted, setPosted] = useState<string | null>(null);
  const statusId = useId();
  const messageId = useId();
  const services = incident.serviceIds
    .map((id) => data.monitors.find((m) => m.id === id))
    .filter((m): m is NonNullable<typeof m> => Boolean(m));

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (message.trim().length < 10) {
      setError('Write at least 10 characters so customers understand the update.');
      return;
    }
    setError(null);
    dispatch({
      type: 'incident/postUpdate',
      incidentId: incident.id,
      status,
      update: {
        id: `u-${incident.id}-${Date.now().toString(36)}`,
        at: new Date().toISOString(),
        status,
        message: message.trim(),
        author: 'Ana Ruiz',
      },
    });
    setMessage('');
    setPosted(`Update posted. Status is now ${INCIDENT_STATUS_LABEL[status]}.`);
  }

  return (
    <Dialog title={`${incident.code} · ${incident.title}`} onClose={onClose} variant="drawer">
      <div className="drawer-section">
        <div className="drawer-badges">
          <SeverityBadge severity={incident.severity} />
          <IncidentStatusBadge status={incident.status} />
        </div>
        <dl className="facts">
          <div>
            <dt>Started</dt>
            <dd>{formatTimestamp(incident.startedAt)}</dd>
          </div>
          <div>
            <dt>Updates</dt>
            <dd>{incident.updates.length}</dd>
          </div>
        </dl>
      </div>

      <section className="drawer-section" aria-labelledby={`${incident.id}-services`}>
        <h3 id={`${incident.id}-services`} className="subsection-title">Affected services</h3>
        {services.length === 0 ? (
          <p className="muted">No services linked.</p>
        ) : (
          <ul className="affected-list">
            {services.map((s) => (
              <li key={s.id} className="affected-item">
                <span>{s.name}</span>
                <StatusBadge status={s.status} paused={s.paused} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="drawer-section" aria-labelledby={`${incident.id}-timeline`}>
        <h3 id={`${incident.id}-timeline`} className="subsection-title">Timeline</h3>
        <ol className="timeline">
          {incident.updates.map((u) => (
            <li key={u.id} className="timeline-item">
              <div className="timeline-head">
                <IncidentStatusBadge status={u.status} />
                <time dateTime={u.at} className="muted small">{formatTimestamp(u.at)}</time>
              </div>
              <p className="timeline-message">{u.message}</p>
              <p className="timeline-author small muted">{u.author}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="drawer-section composer" aria-labelledby={`${incident.id}-composer`}>
        <h3 id={`${incident.id}-composer`} className="subsection-title">Post a status update</h3>
        <form onSubmit={handleSubmit} noValidate className="form">
          <div className="form-field">
            <label htmlFor={statusId} className="field-label">New status</label>
            <select id={statusId} className="input" value={status} onChange={(e) => setStatus(e.target.value as IncidentStatus)}>
              {(Object.keys(INCIDENT_STATUS_LABEL) as IncidentStatus[]).map((s) => (
                <option key={s} value={s}>{INCIDENT_STATUS_LABEL[s]}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor={messageId} className="field-label">Message</label>
            <textarea
              id={messageId}
              className="input textarea"
              rows={4}
              value={message}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${messageId}-error` : undefined}
              onChange={(e) => {
                setMessage(e.target.value);
                setPosted(null);
              }}
              placeholder="What changed, and what happens next?"
            />
            {error && <p id={`${messageId}-error`} className="field-error">{error}</p>}
          </div>
          <div className="composer-actions">
            <Button variant="primary" type="submit">Post update</Button>
            {posted && <p className="notice notice-inline" role="status">{posted}</p>}
          </div>
        </form>
      </section>
    </Dialog>
  );
}
