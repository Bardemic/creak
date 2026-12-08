import { useState, type FormEvent } from 'react'
import { people, services, severities, type Incident, type Severity } from './data'
import { Avatar, Icon, SeverityPill, StatusPill, clock, customers, elapsed } from './ui'

export type IncidentAction = 'Acknowledge' | 'Escalate' | 'Resolve' | 'Assign to me'
const actions = [
  { label: 'Acknowledge', icon: 'check' },
  { label: 'Escalate', icon: 'up' },
  { label: 'Resolve', icon: 'close' },
] as const
const pageSize = 7

export function IncidentQueue({ incidents, now, selectedId, initialService, onSelect, onAction }: {
  incidents: Incident[]
  now: number
  selectedId: string | null
  initialService: string
  onSelect: (id: string) => void
  onAction: (id: string, action: IncidentAction) => void
}) {
  const [search, setSearch] = useState('')
  const [severity, setSeverity] = useState<Severity | 'All'>('All')
  const [service, setService] = useState(initialService)
  const [page, setPage] = useState(0)
  const query = search.trim().toLowerCase()
  const filtered = incidents.filter(incident =>
    (severity === 'All' || incident.severity === severity) &&
    (service === '' || incident.service === Number(service)) &&
    [incident.id, incident.title, incident.status, services[incident.service].slug, incident.responder === null ? 'unassigned' : people[incident.responder].name]
      .some(value => value.toLowerCase().includes(query)),
  )
  const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1)
  const currentPage = Math.min(page, lastPage)
  const start = currentPage * pageSize
  const rows = filtered.slice(start, start + pageSize)

  return <section className="queue card min-w-0" aria-labelledby="queue-title">
    <div className="queue-heading">
      <div>
        <div className="flex items-center gap-2"><h2 id="queue-title">Incident queue</h2><span className="count-badge">{filtered.length}</span></div>
        <p>Track and respond to alerts across your services.</p>
      </div>
      <span className="queue-sort"><Icon name="clock" size={14}/> Newest first</span>
    </div>
    <div className="queue-filters">
      <label className="search-control"><Icon name="search" size={17}/><input aria-label="Search incidents" placeholder="Search incidents…" value={search} onChange={event => { setSearch(event.target.value); setPage(0) }}/>{search && <button type="button" className="icon-button" aria-label="Clear search" onClick={() => { setSearch(''); setPage(0) }}><Icon name="close" size={14}/></button>}</label>
      <label className="select-control service-control"><Icon name="filter" size={14}/><select aria-label="Filter by service" value={service} onChange={event => { setService(event.target.value); setPage(0) }}><option value="">All services</option>{services.map((entry, index) => <option key={entry.slug} value={index}>{entry.name}</option>)}</select><Icon name="down" size={14}/></label>
      <div className="severity-filters" aria-label="Filter by severity">
        {(['All', ...severities] as const).map(value => <button type="button" key={value} aria-pressed={severity === value} className={severity === value ? 'filter-active' : ''} onClick={() => { setSeverity(value); setPage(0) }}>{value}</button>)}
      </div>
    </div>
    <div className="table-scroll">
      <table className="incident-table">
        <thead><tr><th scope="col">Incident</th><th scope="col">Severity</th><th scope="col">Status</th><th scope="col">Responder</th><th scope="col">Elapsed</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {rows.map(incident => <tr key={incident.id} className={selectedId === incident.id ? 'row-selected' : ''} onClick={() => onSelect(incident.id)}>
            <td className="incident-cell">
              <button className="incident-title" type="button" aria-expanded={selectedId === incident.id} title={incident.title} onClick={event => { event.stopPropagation(); onSelect(incident.id) }}>{incident.title}</button>
              <span className="incident-slug" title={services[incident.service].slug}>{services[incident.service].slug}</span>
              <span className="incident-impact">{incident.id}<span aria-hidden="true">·</span>{customers(incident.customers)}</span>
            </td>
            <td><SeverityPill severity={incident.severity}/></td>
            <td><StatusPill status={incident.status}/></td>
            <td>{incident.responder === null ? <span className="muted">Unassigned</span> : <span className="responder"><Avatar index={incident.responder} size={22}/>{people[incident.responder].name}</span>}</td>
            <td className="mono elapsed">{elapsed(incident.startedAt, incident.resolvedAt ?? now)}</td>
            <td><div className="row-actions">{actions.map(({ label, icon }) => {
              const disabled = incident.status === 'Resolved' || (label === 'Acknowledge' && incident.status !== 'Triggered') || (label === 'Escalate' && incident.severity === 'SEV-1')
              return <button type="button" className="icon-button" key={label} title={label} aria-label={label + ' ' + incident.id} disabled={disabled} onClick={event => { event.stopPropagation(); onAction(incident.id, label) }}><Icon name={icon} size={14}/></button>
            })}</div></td>
          </tr>)}
          {rows.length === 0 && <tr><td colSpan={6}><div className="empty-state"><Icon name="inbox" size={25}/><strong>No incidents found</strong><button type="button" className="button secondary" onClick={() => { setSearch(''); setSeverity('All'); setService(''); setPage(0) }}>Clear filters</button></div></td></tr>}
        </tbody>
      </table>
    </div>
    <footer className="queue-footer">
      <span>{filtered.length ? (start + 1) + '–' + (start + rows.length) + ' of ' + filtered.length + ' incidents' : '0 incidents'}</span>
      <div className="flex items-center gap-2"><button type="button" className="icon-button page-prev" aria-label="Previous page" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}><Icon name="chevron" size={15}/></button><span className="mono">{currentPage + 1} / {lastPage + 1}</span><button type="button" className="icon-button" aria-label="Next page" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}><Icon name="chevron" size={15}/></button></div>
    </footer>
  </section>
}

export function IncidentDetail({ incident, onClose, onAction, onNote }: {
  incident: Incident
  onClose: () => void
  onAction: (id: string, action: IncidentAction) => void
  onNote: (id: string, note: string, severity: Severity) => void
}) {
  const [note, setNote] = useState('')
  const [severity, setSeverity] = useState(incident.severity)
  const service = services[incident.service]
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!note.trim()) return
    onNote(incident.id, note.trim(), severity)
    setNote('')
  }

  return <aside className="detail card min-w-0" aria-label="Incident details">
    <div className="detail-heading">
      <div className="detail-top"><span className="mono"><Icon name="alert" size={15}/>{incident.id}</span><button type="button" aria-label="Close incident details" className="icon-button" onClick={onClose}><Icon name="close" size={17}/></button></div>
      <h2>{incident.title}</h2>
      <div className="flex flex-wrap items-center gap-2"><SeverityPill severity={incident.severity}/><StatusPill status={incident.status}/></div>
    </div>
    <div className="detail-section detail-summary">
      <div><span className="section-label">Responder</span>{incident.responder === null ? <span className="muted">Unassigned</span> : <span className="responder"><Avatar index={incident.responder}/>{people[incident.responder].name}</span>}</div>
      <div><span className="section-label">Impact</span><strong>{customers(incident.customers)}</strong></div>
      <button type="button" className="button assign-button" disabled={incident.status === 'Resolved' || (incident.responder === 1 && incident.status !== 'Triggered')} onClick={() => onAction(incident.id, 'Assign to me')}><Icon name="person" size={15}/>Acknowledge &amp; Assign to Me</button>
    </div>
    <section className="detail-section">
      <h3>Affected endpoints</h3>
      <ul className="endpoint-list">{service.urls.map(path => <li key={path} title={'https://api.signalops.io' + path}><Icon name="link" size={14}/><code>{path}</code></li>)}</ul>
    </section>
    <section className="detail-section timeline-section">
      <h3>Timeline <span className="count-badge">{incident.events.length}</span></h3>
      <ol className="timeline">{incident.events.map(event => <li key={event.id}>
        <span className={'timeline-icon event-' + event.type}><Icon name={event.type} size={13}/></span>
        <div className="min-w-0"><div className="timeline-title"><strong>{event.title}</strong><time dateTime={new Date(event.at).toISOString()}>{clock(event.at)}</time></div><p>{event.text}</p>{event.severity && <SeverityPill severity={event.severity}/>}</div>
      </li>)}</ol>
    </section>
    <form className="detail-section note-form" onSubmit={submit}>
      <h3>Internal update</h3>
      <textarea aria-label="Internal status note" placeholder="Add an internal status note…" value={note} onChange={event => setNote(event.target.value)} required maxLength={1000}/>
      <div className="note-controls"><label className="select-control"><select aria-label="Update severity" value={severity} onChange={event => setSeverity(event.target.value as Severity)}>{severities.map(value => <option key={value}>{value}</option>)}</select><Icon name="down" size={13}/></label><button className="button primary" disabled={!note.trim()} type="submit">Post update<Icon name="send" size={14}/></button></div>
    </form>
  </aside>
}
