import { useEffect, useRef, useState, type FormEvent } from 'react'
import { people, rotations, services, severities, type Incident, type Rule, type Severity } from './data'
import { Avatar, Icon, SeverityPill, Toggle, customers, elapsed } from './ui'

export function Schedule({ onTest }: { onTest: () => void }) {
  const [week, setWeek] = useState(0)
  const start = new Date()
  start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7 + 7 * week)
  const end = new Date(start)
  end.setUTCDate(start.getUTCDate() + 6)
  const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  const rotationOffset = ((week % 2) + 2) % 2

  return <section className="card standard-panel">
    <div className="panel-heading"><div><h2>Engineering rotations</h2><p>{date.format(start)} – {date.format(end)}, {end.getUTCFullYear()}</p></div><div className="flex flex-wrap items-center gap-2">
      <button type="button" className="button secondary page-prev" aria-label="Previous week" onClick={() => setWeek(week - 1)}><Icon name="chevron"/></button>
      <button type="button" className="button secondary" onClick={() => setWeek(0)}>This week</button>
      <button type="button" className="button secondary" aria-label="Next week" onClick={() => setWeek(week + 1)}><Icon name="chevron"/></button>
      <button type="button" className="button primary" onClick={onTest}><Icon name="plus"/>Trigger test incident</button>
    </div></div>
    {rotations.map(rotation => <article className="rotation" key={rotation.name}>
      <div><h3>{rotation.name}</h3><p>{rotation.services}</p><span className="shift"><Icon name="clock" size={14}/>{rotation.hours}</span></div>
      {(rotationOffset ? [rotation.secondary, rotation.primary] : [rotation.primary, rotation.secondary]).map((index, position) => {
        const person = people[index]
        return <div className="rotation-person" key={index}>
          <Avatar index={index} size={38}/>
          <div><span className="section-label">{position === 0 ? 'Primary' : 'Secondary'}</span><strong>{person.name}</strong><a href={'mailto:' + person.email}>{person.email}</a><span>{person.zone}</span><span><a href={'tel:' + person.phone.replaceAll(' ', '')}>{person.phone}</a> · {person.slack}</span></div>
        </div>
      })}
    </article>)}
  </section>
}

export function ServiceGrid({ incidents, sample, onView }: { incidents: Incident[]; sample: number; onView: (service: number) => void }) {
  return <section className="service-grid" aria-label="Service health">
    {services.map((service, index) => {
      const incidentCount = incidents.filter(incident => incident.service === index && incident.status !== 'Resolved').length
      const change = sample === 0 ? 0 : ((sample + index) % 3) - 1
      return <article key={service.slug} className="card service-card">
        <div className="flex items-center justify-between"><span className={'metric-icon tone-' + service.color}><Icon name={service.icon} size={19}/></span><span className={'service-status ' + (incidentCount ? 'service-alert' : '')}><span/>{incidentCount ? 'Active alerts' : 'Operational'}</span></div>
        <div><h2>{service.name}</h2><p className="mono" title={service.slug}>{service.slug}</p></div>
        <dl><div><dt>Uptime</dt><dd>{(service.uptime + change / 100).toFixed(2)}%</dd></div><div><dt>p95 latency</dt><dd>{service.latency + change * 3}<small> ms</small></dd></div><div><dt>Open alerts</dt><dd>{incidentCount}</dd></div></dl>
        <footer><span>{service.team}</span><button type="button" className="text-button" onClick={() => onView(index)}>View incidents<Icon name="chevron" size={14}/></button></footer>
      </article>
    })}
  </section>
}

export function Postmortems({ incidents, reviewed, onReview }: { incidents: Incident[]; reviewed: string[]; onReview: (id: string) => void }) {
  return <section className="card standard-panel">
    <div className="panel-heading"><div><h2>Incident reviews</h2><p>Review impact and follow-up for resolved incidents.</p></div><span className="count-badge">{incidents.length}</span></div>
    {incidents.map(incident => <details className="review" key={incident.id}>
      <summary><span className="metric-icon tone-violet"><Icon name="file"/></span><span className="review-title"><strong>{incident.title}</strong><small>{incident.id} · {services[incident.service].name}</small></span><SeverityPill severity={incident.severity}/><span className="review-state">{reviewed.includes(incident.id) ? 'Reviewed' : 'Needs review'}</span><Icon name="down" size={15}/></summary>
      <div className="review-body"><p>{incident.events.at(-1)?.text}</p><p>{customers(incident.customers)} affected · {elapsed(incident.startedAt, incident.resolvedAt ?? incident.startedAt)} duration</p><button type="button" className="button secondary" onClick={() => onReview(incident.id)}>{reviewed.includes(incident.id) ? 'Reopen review' : 'Mark reviewed'}</button></div>
    </details>)}
  </section>
}

export function Rules({ rules, onToggle }: { rules: Rule[]; onToggle: (id: number) => void }) {
  return <section className="card standard-panel">
    <div className="panel-heading"><div><h2>Alert policies</h2><p>Control which conditions create incidents.</p></div><span className="count-badge">{rules.filter(rule => rule.enabled).length} enabled</span></div>
    {rules.map(rule => <article className="rule-row" key={rule.id}><span className="metric-icon tone-violet"><Icon name="bell"/></span><div><h3>{rule.name}</h3><p>{services[rule.service].name} · {rule.condition}</p></div><SeverityPill severity={rule.severity}/><Toggle checked={rule.enabled} label={rule.name} onChange={() => onToggle(rule.id)}/></article>)}
  </section>
}

export type TestIncident = { title: string; service: number; severity: Severity }
export function TestDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (incident: TestIncident) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const title = String(data.get('title')).trim()
    if (!title) return
    onCreate({ title, service: Number(data.get('service')), severity: data.get('severity') as Severity })
  }

  return <dialog ref={dialog} className="test-dialog card" onClose={onClose} aria-labelledby="test-title">
    <form onSubmit={submit}>
      <div className="flex items-start justify-between gap-3"><div><h2 id="test-title">Trigger test incident</h2><p>Create a simulated alert for the on-call team.</p></div><button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}><Icon name="close" size={19}/></button></div>
      <label>Incident title<input name="title" placeholder="Example: Checkout smoke test" required maxLength={150}/></label>
      <label>Service<select name="service">{services.map((service, index) => <option value={index} key={service.slug}>{service.name}</option>)}</select></label>
      <label>Severity<select name="severity" defaultValue="SEV-4">{severities.map(severity => <option key={severity}>{severity}</option>)}</select></label>
      <div className="dialog-actions"><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button type="submit" className="button primary"><Icon name="activity"/>Trigger incident</button></div>
    </form>
  </dialog>
}
