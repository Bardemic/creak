import { useId, useMemo, useState, type FormEvent } from 'react';
import { useAppStore } from '../state/AppStore';
import { Button, Dialog, EmptyState, StatusBadge } from '../components/ui';
import { formatPercent, uptimePercent } from '../lib/monitor';
import type { Monitor, MonitorStatus, Region, ServiceGroup } from '../types';
import { SERVICE_GROUPS } from '../data/seed';
import { plural } from '../lib/format';

type StatusFilter = 'all' | MonitorStatus;

const FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'operational', label: 'Operational' },
  { id: 'degraded', label: 'Degraded' },
  { id: 'down', label: 'Down' },
];

const REGIONS: Region[] = ['US East', 'US West', 'EU West', 'EU Central', 'AP Southeast', 'AP Northeast', 'SA East'];

export function Monitors() {
  const { data, dispatch } = useAppStore();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [region, setRegion] = useState<'all' | Region>('all');
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const searchId = useId();
  const regionId = useId();

  const counts = useMemo(() => {
    const result: Record<StatusFilter, number> = { all: data.monitors.length, operational: 0, degraded: 0, down: 0 };
    data.monitors.forEach((m) => {
      result[m.status] += 1;
    });
    return result;
  }, [data.monitors]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.monitors.filter((m) => {
      if (status !== 'all' && m.status !== status) return false;
      if (region !== 'all' && m.region !== region) return false;
      if (q && !`${m.name} ${m.target}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.monitors, query, status, region]);

  function handleAdded(name: string) {
    setAdding(false);
    setNotice(`Monitor added: ${name}.`);
  }

  return (
    <div className="view">
      <header className="page-header">
        <div>
          <h1 className="page-title">Monitors</h1>
          <p className="page-subtitle">Checks run on the interval you set for each endpoint.</p>
        </div>
        <Button variant="primary" onClick={() => { setNotice(null); setAdding(true); }}>
          Add monitor
        </Button>
      </header>

      {notice && (
        <p className="notice" role="status">{notice}</p>
      )}

      <div className="toolbar">
        <div className="field search-field">
          <label htmlFor={searchId} className="field-label">Search monitors</label>
          <input
            id={searchId}
            type="search"
            className="input"
            placeholder="Search by name or host"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="field region-field">
          <label htmlFor={regionId} className="field-label">Region</label>
          <select id={regionId} className="input" value={region} onChange={(e) => setRegion(e.target.value as 'all' | Region)}>
            <option value="all">All regions</option>
            {REGIONS.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="filter-tabs" role="group" aria-label="Filter by status">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className="filter-tab"
            aria-pressed={status === f.id}
            onClick={() => setStatus(f.id)}
          >
            {f.label}
            <span className="filter-count tabular">{counts[f.id]}</span>
          </button>
        ))}
      </div>

      <p className="result-count tabular" aria-live="polite">
        Showing {visible.length} of {data.monitors.length} {plural(data.monitors.length, 'monitor', 'monitors')}
      </p>

      {visible.length === 0 ? (
        <EmptyState title="No monitors match these filters.">Clear the search or choose another status or region.</EmptyState>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Monitored endpoints with uptime, latency, status, and controls</caption>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col" className="col-optional">Region</th>
                <th scope="col" className="num">Uptime (30d)</th>
                <th scope="col" className="num">Latency (p95)</th>
                <th scope="col">Status</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((monitor) => (
                <MonitorRow
                  key={monitor.id}
                  monitor={monitor}
                  onToggle={() => dispatch({ type: 'monitor/togglePause', id: monitor.id })}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {adding && (
        <AddMonitorDialog
          onClose={() => setAdding(false)}
          onCreate={(monitor) => {
            dispatch({ type: 'monitor/add', monitor });
            handleAdded(monitor.name);
          }}
        />
      )}
    </div>
  );
}

function MonitorRow({ monitor, onToggle }: { monitor: Monitor; onToggle: () => void }) {
  const uptime = uptimePercent(monitor);
  return (
    <tr className={monitor.paused ? 'row-paused' : undefined}>
      <td data-label="Name">
        <div className="cell-name">
          <span className="cell-title">{monitor.name}</span>
          <span className="cell-host mono" title={monitor.target}>{monitor.target}</span>
        </div>
      </td>
      <td data-label="Region" className="col-optional">{monitor.region}</td>
      <td data-label="Uptime (30d)" className="num tabular">{formatPercent(uptime)}</td>
      <td data-label="Latency (p95)" className="num tabular">
        {monitor.status === 'down' ? '—' : `${monitor.p95Ms} ms`}
      </td>
      <td data-label="Status">
        <StatusBadge status={monitor.status} paused={monitor.paused} />
      </td>
      <td data-label="Actions" className="actions-cell">
        <Button size="sm" onClick={onToggle} aria-label={`${monitor.paused ? 'Resume' : 'Pause'} ${monitor.name}`}>
          {monitor.paused ? 'Resume' : 'Pause'}
        </Button>
      </td>
    </tr>
  );
}

interface FormState {
  name: string;
  url: string;
  region: Region;
  group: ServiceGroup;
  interval: number;
}

type FormErrors = Partial<Record<'name' | 'url', string>>;

function validate(form: FormState): FormErrors {
  const errors: FormErrors = {};
  if (form.name.trim().length < 3) {
    errors.name = 'Use at least 3 characters.';
  }
  try {
    const parsed = new URL(form.url.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      errors.url = 'Start the URL with https:// or http://.';
    }
  } catch {
    errors.url = 'Enter a valid URL, such as https://status.example.com/health.';
  }
  return errors;
}

function AddMonitorDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (monitor: Monitor) => void }) {
  const [form, setForm] = useState<FormState>({
    name: '',
    url: '',
    region: 'US East',
    group: 'Core API',
    interval: 60,
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [touched, setTouched] = useState(false);
  const nameId = useId();
  const urlId = useId();
  const regionId = useId();
  const groupId = useId();
  const intervalId = useId();

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    const next = { ...form, [key]: value };
    setForm(next);
    if (touched) setErrors(validate(next));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched(true);
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const url = new URL(form.url.trim());
    onCreate({
      id: `mon-${Date.now().toString(36)}`,
      name: form.name.trim(),
      protocol: 'HTTPS',
      target: url.toString(),
      region: form.region,
      group: form.group,
      intervalSeconds: form.interval,
      status: 'operational',
      paused: false,
      latencyMs: 120,
      p95Ms: 210,
      history: Array.from({ length: 30 }, () => 100),
    });
  }

  return (
    <Dialog
      title="Add monitor"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="add-monitor-form">Create monitor</Button>
        </>
      }
    >
      <form id="add-monitor-form" className="form" onSubmit={handleSubmit} noValidate>
        <div className="form-field">
          <label htmlFor={nameId} className="field-label">Display name</label>
          <input
            id={nameId}
            className="input"
            value={form.name}
            autoComplete="off"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? `${nameId}-error` : undefined}
            onChange={(e) => update('name', e.target.value)}
          />
          {errors.name && <p id={`${nameId}-error`} className="field-error">{errors.name}</p>}
        </div>

        <div className="form-field">
          <label htmlFor={urlId} className="field-label">Endpoint URL</label>
          <input
            id={urlId}
            className="input mono"
            type="url"
            inputMode="url"
            placeholder="https://"
            value={form.url}
            aria-invalid={Boolean(errors.url)}
            aria-describedby={errors.url ? `${urlId}-error` : undefined}
            onChange={(e) => update('url', e.target.value)}
          />
          {errors.url && <p id={`${urlId}-error`} className="field-error">{errors.url}</p>}
        </div>

        <div className="form-row">
          <div className="form-field">
            <label htmlFor={regionId} className="field-label">Region</label>
            <select id={regionId} className="input" value={form.region} onChange={(e) => update('region', e.target.value as Region)}>
              {REGIONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor={groupId} className="field-label">Service group</label>
            <select id={groupId} className="input" value={form.group} onChange={(e) => update('group', e.target.value as ServiceGroup)}>
              {SERVICE_GROUPS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-field">
          <label htmlFor={intervalId} className="field-label">Check interval</label>
          <select id={intervalId} className="input" value={form.interval} onChange={(e) => update('interval', Number(e.target.value))}>
            <option value={30}>Every 30 seconds</option>
            <option value={60}>Every 1 minute</option>
            <option value={300}>Every 5 minutes</option>
          </select>
          <p className="field-hint">Shorter intervals detect outages sooner and use more quota.</p>
        </div>
      </form>
    </Dialog>
  );
}
