import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { CURRENT_USER } from '../data/seed';
import { useStore } from '../state/store';
import { formatDateTime, formatDuration, plural, timeAgo } from '../lib/format';
import {
  INCIDENT_STATUS_LABEL,
  Icon,
  SeverityBadge,
  StatusBadge,
  StatusChip,
  useDialog,
} from '../components/ui';
import {
  INCIDENT_STATUSES,
  SEVERITIES,
  type Incident,
  type IncidentStatus,
  type IncidentUpdate,
  type Severity,
} from '../types';

type Scope = 'active' | 'resolved' | 'all';

const SCOPE_TABS: { value: Scope; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'all', label: 'All' },
];

const SEVERITY_LABEL: Record<Severity, string> = {
  critical: 'Critical',
  major: 'Major',
  minor: 'Minor',
  maintenance: 'Maintenance',
};

export function IncidentsView() {
  const { state } = useStore();
  const [scope, setScope] = useState<Scope>('active');
  const [severity, setSeverity] = useState<Severity | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      state.incidents
        .filter((incident) => {
          if (scope === 'active' && incident.status === 'resolved') return false;
          if (scope === 'resolved' && incident.status !== 'resolved') return false;
          if (severity !== 'all' && incident.severity !== severity) return false;
          return true;
        })
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    [state.incidents, scope, severity],
  );

  const selected = state.incidents.find((incident) => incident.id === selectedId) ?? null;

  return (
    <div className="stack">
      <section className="view-header">
        <div>
          <h1>Incidents</h1>
          <p>Track impact, post updates, and close incidents when service recovers.</p>
        </div>
      </section>

      <div className="toolbar">
        <div className="segmented" role="group" aria-label="Filter by incident state">
          {SCOPE_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              className="seg-btn"
              aria-pressed={scope === tab.value}
              onClick={() => setScope(tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <label className="select-label">
          <span className="sr-only">Severity</span>
          <select
            className="select"
            value={severity}
            onChange={(event) => setSeverity(event.target.value as Severity | 'all')}
          >
            <option value="all">All severities</option>
            {SEVERITIES.map((item) => (
              <option key={item} value={item}>
                {SEVERITY_LABEL[item]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="muted small" aria-live="polite">
        {plural(rows.length, 'incident')} shown
      </p>

      {rows.length > 0 ? (
        <ul className="incident-list">
          {rows.map((incident) => (
            <li key={incident.id}>
              <button
                type="button"
                className="incident-row"
                aria-haspopup="dialog"
                onClick={() => setSelectedId(incident.id)}
              >
                <span className="incident-row-main">
                  <span className="incident-tags">
                    <SeverityBadge severity={incident.severity} />
                    <StatusChip status={incident.status} />
                  </span>
                  <span className="incident-title">{incident.title}</span>
                  <span className="incident-meta">
                    <span>Started {timeAgo(incident.startedAt)}</span>
                    <span>{plural(incident.serviceIds.length, 'service')}</span>
                    <span>{plural(incident.updates.length, 'update')}</span>
                  </span>
                </span>
                <Icon name="chevron" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="card empty">No incidents match these filters.</p>
      )}

      {selected && <IncidentDrawer key={selected.id} incident={selected} onClose={() => setSelectedId(null)} />}
    </div>
  );
}

const STATUS_OPTIONS: IncidentStatus[] = [...INCIDENT_STATUSES];

function IncidentDrawer({ incident, onClose }: { incident: Incident; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const panelRef = useRef<HTMLElement>(null);
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const statusId = `${baseId}-status`;
  const messageId = `${baseId}-message`;

  useDialog(true, onClose, panelRef);

  const [status, setStatus] = useState<IncidentStatus>(incident.status);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);

  const services = incident.serviceIds.flatMap((id) => {
    const monitor = state.monitors.find((item) => item.id === id);
    return monitor ? [monitor] : [];
  });

  const timeline = useMemo(
    () => [...incident.updates].sort((a, b) => b.at.localeCompare(a.at)),
    [incident.updates],
  );

  const endAt = incident.status === 'resolved' ? (incident.updates.at(-1)?.at ?? incident.startedAt) : new Date().toISOString();
  const duration = formatDuration(new Date(endAt).getTime() - new Date(incident.startedAt).getTime());

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = message.trim();
    if (text.length < 10) {
      setError('Write at least 10 characters so readers understand the update.');
      return;
    }
    const update: IncidentUpdate = {
      id: `upd-${Date.now().toString(36)}`,
      at: new Date().toISOString(),
      status,
      message: text,
      author: CURRENT_USER,
    };
    dispatch({ type: 'incident/addUpdate', incidentId: incident.id, update });
    setMessage('');
    setError(null);
  }

  return (
    <div
      className="overlay overlay-drawer"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside ref={panelRef} className="drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="drawer-header">
          <div>
            <div className="incident-tags">
              <SeverityBadge severity={incident.severity} />
              <StatusChip status={incident.status} />
            </div>
            <h2 id={titleId}>{incident.title}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close incident details">
            <Icon name="close" />
          </button>
        </header>

        <dl className="meta-grid">
          <div>
            <dt>Started</dt>
            <dd>{formatDateTime(incident.startedAt)}</dd>
          </div>
          <div>
            <dt>{incident.status === 'resolved' ? 'Duration' : 'Elapsed'}</dt>
            <dd>{duration}</dd>
          </div>
          <div>
            <dt>Updates</dt>
            <dd>{incident.updates.length}</dd>
          </div>
        </dl>

        <section className="drawer-section" aria-labelledby={`${baseId}-services`}>
          <h3 id={`${baseId}-services`}>Affected services</h3>
          {services.length > 0 ? (
            <ul className="chip-list">
              {services.map((service) => (
                <li key={service.id} className="chip chip-neutral">
                  <span>{service.name}</span>
                  <StatusBadge health={service.health} paused={service.paused} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">No services are linked to this incident.</p>
          )}
        </section>

        <section className="drawer-section" aria-labelledby={`${baseId}-timeline`}>
          <h3 id={`${baseId}-timeline`}>Timeline</h3>
          <ol className="timeline">
            {timeline.map((update) => (
              <li key={update.id}>
                <div className="row gap-sm wrap">
                  <StatusChip status={update.status} />
                  <span className="timeline-time">
                    {formatDateTime(update.at)} · {update.author}
                  </span>
                </div>
                <p className="timeline-message">{update.message}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="composer" aria-labelledby={`${baseId}-composer`}>
          <h3 id={`${baseId}-composer`}>Post a status update</h3>
          <form noValidate onSubmit={handleSubmit} className="composer-form">
            <div className="field">
              <label htmlFor={statusId}>Status</label>
              <select
                id={statusId}
                className="select"
                value={status}
                onChange={(event) => setStatus(event.target.value as IncidentStatus)}
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {INCIDENT_STATUS_LABEL[option]}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor={messageId}>Message</label>
              <textarea
                id={messageId}
                className="input"
                rows={4}
                maxLength={500}
                value={message}
                placeholder="Describe what changed, what customers see, and what happens next."
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${messageId}-error` : undefined}
                onChange={(event) => setMessage(event.target.value)}
              />
              {error && (
                <p id={`${messageId}-error`} className="field-error" role="alert">
                  {error}
                </p>
              )}
            </div>

            <div className="row justify-end">
              <button type="submit" className="btn btn-primary" disabled={message.trim().length === 0}>
                Post update
              </button>
            </div>
          </form>
        </section>
      </aside>
    </div>
  );
}
