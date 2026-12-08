import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useStore } from '../state/store';
import { REGIONS, type Health, type Monitor, type Region } from '../types';
import { formatMs, formatPercent } from '../lib/format';
import { uptimeOf } from '../lib/metrics';
import { Icon, StatusBadge, useDialog } from '../components/ui';

type StatusFilter = 'all' | Health;

const STATUS_TABS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'operational', label: 'Operational' },
  { value: 'degraded', label: 'Degraded' },
  { value: 'down', label: 'Down' },
];

const INTERVAL_OPTIONS = [
  { value: 30, label: 'Every 30 seconds' },
  { value: 60, label: 'Every 1 minute' },
  { value: 300, label: 'Every 5 minutes' },
];

export function MonitorsView() {
  const { state, dispatch } = useStore();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [region, setRegion] = useState<Region | 'all'>('all');
  const [adding, setAdding] = useState(false);

  const counts = useMemo(() => {
    const result: Record<StatusFilter, number> = { all: state.monitors.length, operational: 0, degraded: 0, down: 0 };
    for (const monitor of state.monitors) {
      result[monitor.health] += 1;
    }
    return result;
  }, [state.monitors]);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return state.monitors.filter((monitor) => {
      if (status !== 'all' && monitor.health !== status) return false;
      if (region !== 'all' && monitor.region !== region) return false;
      if (!needle) return true;
      return [monitor.name, monitor.target, monitor.group].some((value) => value.toLowerCase().includes(needle));
    });
  }, [state.monitors, query, status, region]);

  const groupNames = useMemo(
    () => Array.from(new Set(state.monitors.map((monitor) => monitor.group))).sort(),
    [state.monitors],
  );

  return (
    <div className="stack">
      <section className="view-header">
        <div>
          <h1>Monitors</h1>
          <p>Check endpoints from every region. Pause checks during planned work.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
          <Icon name="plus" />
          Add monitor
        </button>
      </section>

      <div className="toolbar">
        <label className="search">
          <Icon name="search" size={16} />
          <span className="sr-only">Search monitors</span>
          <input
            className="input"
            type="search"
            placeholder="Search by name, host, or group"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        <div className="segmented" role="group" aria-label="Filter by status">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              className="seg-btn"
              aria-pressed={status === tab.value}
              onClick={() => setStatus(tab.value)}
            >
              {tab.label}
              <span className="seg-count">{counts[tab.value]}</span>
            </button>
          ))}
        </div>

        <label className="select-label">
          <span className="sr-only">Region</span>
          <select
            className="select"
            value={region}
            onChange={(event) => setRegion(event.target.value as Region | 'all')}
          >
            <option value="all">All regions</option>
            {REGIONS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="muted small" aria-live="polite">
        Showing {rows.length} of {state.monitors.length} monitors
      </p>

      <section className="card table-card">
        <div className="table-scroll">
          <table className="table">
            <caption className="sr-only">Monitors with uptime, latency, and status</caption>
            <thead>
              <tr>
                <th scope="col">Monitor</th>
                <th scope="col" className="hide-sm">Region</th>
                <th scope="col" className="num">30-day uptime</th>
                <th scope="col" className="num hide-md">Latency (p95)</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((monitor) => (
                <MonitorRow
                  key={monitor.id}
                  monitor={monitor}
                  onTogglePause={() => dispatch({ type: 'monitor/togglePause', id: monitor.id })}
                />
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="empty">No monitors match these filters.</p>}
        </div>
      </section>

      {adding && <AddMonitorModal groupNames={groupNames} onClose={() => setAdding(false)} />}
    </div>
  );
}

function MonitorRow({ monitor, onTogglePause }: { monitor: Monitor; onTogglePause: () => void }) {
  const hasData = monitor.history.length > 0;
  return (
    <tr>
      <th scope="row">
        <div className="cell-title">{monitor.name}</div>
        <div className="mono muted truncate">{monitor.target}</div>
      </th>
      <td className="hide-sm">{monitor.region}</td>
      <td className="num">{formatPercent(uptimeOf(monitor))}</td>
      <td className="num hide-md">
        {hasData ? `${formatMs(monitor.latencyMs)} / ${formatMs(monitor.p95Ms)}` : '—'}
      </td>
      <td>
        <StatusBadge health={monitor.health} paused={monitor.paused} />
      </td>
      <td className="actions">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={onTogglePause}
          aria-label={`${monitor.paused ? 'Resume' : 'Pause'} ${monitor.name}`}
        >
          <Icon name={monitor.paused ? 'play' : 'pause'} size={16} />
          {monitor.paused ? 'Resume' : 'Pause'}
        </button>
      </td>
    </tr>
  );
}

const TARGET_PATTERN = /^(https?:\/\/[^\s/]+\S*|[a-z0-9-]+(\.[a-z0-9-]+)*(:\d{1,5})?(\/\S*)?)$/i;

interface FormValues {
  name: string;
  target: string;
  region: Region;
  group: string;
  intervalSec: number;
}

type FormErrors = Partial<Record<'name' | 'target', string>>;

function AddMonitorModal({ groupNames, onClose }: { groupNames: string[]; onClose: () => void }) {
  const { dispatch } = useStore();
  const panelRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const nameId = `${baseId}-name`;
  const targetId = `${baseId}-target`;
  const regionId = `${baseId}-region`;
  const groupId = `${baseId}-group`;
  const intervalId = `${baseId}-interval`;

  useDialog(true, onClose, panelRef);

  const [values, setValues] = useState<FormValues>({
    name: '',
    target: '',
    region: REGIONS[0],
    group: '',
    intervalSec: 60,
  });
  const [errors, setErrors] = useState<FormErrors>({});

  function update<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = values.name.trim();
    const target = values.target.trim();
    const group = values.group.trim() || 'General';

    const next: FormErrors = {};
    if (name.length < 2) next.name = 'Enter a name with at least 2 characters.';
    if (!TARGET_PATTERN.test(target)) {
      next.target = 'Enter a URL, such as https://api.example.com/health, or a host, such as db.example.com:5432.';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    const monitor: Monitor = {
      id: `mon-${Date.now().toString(36)}`,
      name,
      target,
      region: values.region,
      group,
      health: 'operational',
      paused: false,
      latencyMs: 0,
      p95Ms: 0,
      intervalSec: values.intervalSec,
      history: [],
    };
    dispatch({ type: 'monitor/add', monitor });
    onClose();
  }

  return (
    <div
      className="overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div ref={panelRef} className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="modal-header">
          <div>
            <h2 id={titleId}>Add monitor</h2>
            <p className="muted small">The first check runs within one minute of creation.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <Icon name="close" />
          </button>
        </header>

        <form noValidate onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="field">
              <label htmlFor={nameId}>Name</label>
              <input
                id={nameId}
                className="input"
                value={values.name}
                placeholder="Checkout API"
                autoComplete="off"
                aria-invalid={errors.name ? true : undefined}
                aria-describedby={errors.name ? `${nameId}-error` : undefined}
                onChange={(event) => update('name', event.target.value)}
              />
              {errors.name && (
                <p id={`${nameId}-error`} className="field-error" role="alert">
                  {errors.name}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor={targetId}>URL or host</label>
              <input
                id={targetId}
                className="input mono"
                value={values.target}
                placeholder="https://checkout.example.com/health"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={errors.target ? true : undefined}
                aria-describedby={`${targetId}-hint${errors.target ? ` ${targetId}-error` : ''}`}
                onChange={(event) => update('target', event.target.value)}
              />
              <p id={`${targetId}-hint`} className="field-hint">
                Use an HTTPS URL for web checks, or host:port for TCP checks.
              </p>
              {errors.target && (
                <p id={`${targetId}-error`} className="field-error" role="alert">
                  {errors.target}
                </p>
              )}
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor={regionId}>Region</label>
                <select
                  id={regionId}
                  className="select"
                  value={values.region}
                  onChange={(event) => update('region', event.target.value as Region)}
                >
                  {REGIONS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor={intervalId}>Check interval</label>
                <select
                  id={intervalId}
                  className="select"
                  value={values.intervalSec}
                  onChange={(event) => update('intervalSec', Number(event.target.value))}
                >
                  {INTERVAL_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field span-2">
                <label htmlFor={groupId}>Service group</label>
                <input
                  id={groupId}
                  className="input"
                  list={`${groupId}-options`}
                  value={values.group}
                  placeholder="Core API"
                  autoComplete="off"
                  onChange={(event) => update('group', event.target.value)}
                />
                <datalist id={`${groupId}-options`}>
                  {groupNames.map((group) => (
                    <option key={group} value={group} />
                  ))}
                </datalist>
                <p className="field-hint">Leave blank to file the monitor under General.</p>
              </div>
            </div>
          </div>

          <footer className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Add monitor
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
