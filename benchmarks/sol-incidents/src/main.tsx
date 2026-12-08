import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { IncidentDetail, IncidentQueue, type IncidentAction } from './Incidents'
import { Postmortems, Rules, Schedule, ServiceGrid, TestDialog, type TestIncident } from './Views'
import { initialRules, makeIncidents, people, rotations, services, severities, type Incident, type Severity, type TimelineEvent } from './data'
import { Avatar, Icon, Sparkline, Toggle, elapsed } from './ui'
import './style.css'

const nav = [
  { id: 'incidents', title: 'Active Incidents', icon: 'activity', description: 'Monitor production incidents and coordinate your response.' },
  { id: 'schedule', title: 'On-Call Schedule', icon: 'calendar', description: 'Check coverage and contact the engineers on duty.' },
  { id: 'services', title: 'Services', icon: 'layers', description: 'Monitor availability and alerts across your production services.' },
  { id: 'postmortems', title: 'Postmortems', icon: 'file', description: 'Review resolved incidents and record follow-up progress.' },
  { id: 'rules', title: 'Alert Rules', icon: 'sliders', description: 'Manage the alert policies for your services.' },
] as const
type View = typeof nav[number]['id']

const latencyChanges = [0, 2, -1, 3, 5, 1, -2, -4]
const errorChanges = [0, 0, 0, 1, 1, 0, -1, -1]
const sampleTime = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'UTC',
})

function OperationalStrip({ open, meanAck, sample }: { open: number; meanAck: string; sample: number }) {
  const latency = latencyChanges[sample % latencyChanges.length]
  const error = errorChanges[sample % errorChanges.length]
  const metrics = [
    { label: 'Open incidents', icon: 'alert', value: open.toString(), unit: '', summary: 'Across production', tone: 'red', points: [7, 8, 7, 13, 10, 15, 13, 22, 19, 21, 21] },
    { label: 'Mean time to ack', icon: 'clock', value: meanAck, unit: '', summary: 'Rolling average', tone: 'violet', points: [23, 22, 24, 18, 19, 13, 16, 11, 12, 8, 9] },
    { label: 'p99 API latency', icon: 'gauge', value: (184 + latency).toString(), unit: 'ms', summary: 'Target < 250 ms', tone: 'blue', points: [13, 10, 17, 11, 14, 19, 15, 22, 14, 17, 18 + latency] },
    { label: 'Error rate', icon: 'activity', value: ((42 + error) / 100).toFixed(2), unit: '%', summary: 'Target < 1.00%', tone: 'teal', points: [12, 17, 12, 22, 17, 16, 20, 13, 15, 11, 13 + error] },
  ]
  return <section className="metrics" aria-label="Operational metrics">
    {metrics.map(metric => <article className="metric card" key={metric.label}>
      <div className="metric-label"><span className={'metric-icon tone-' + metric.tone}><Icon name={metric.icon} size={16}/></span>{metric.label}</div>
      <div className="metric-value">{metric.value}{metric.unit && <span>{metric.unit}</span>}</div>
      <p>{metric.summary}</p>
      <Sparkline values={metric.points} tone={metric.tone}/>
    </article>)}
  </section>
}

function App() {
  const [incidents, setIncidents] = useState(() => makeIncidents(Date.now()))
  const [view, setView] = useState<View>('incidents')
  const [selectedId, setSelectedId] = useState<string | null>(() => matchMedia('(min-width: 1196px)').matches ? 'INC-1042' : null)
  const [initialService, setInitialService] = useState('')
  const [queueVersion, setQueueVersion] = useState(0)
  const [rules, setRules] = useState(initialRules)
  const [reviewed, setReviewed] = useState<string[]>([])
  const [dark, setDark] = useState(() => localStorage.getItem('signalops-theme') === 'dark')
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [now, setNow] = useState(Date.now)
  const [lastSample, setLastSample] = useState(Date.now)
  const [sample, setSample] = useState(0)
  const [showTest, setShowTest] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [notification, setNotification] = useState('')
  const [ackTimes, setAckTimes] = useState<number[]>([])
  const selected = incidents.find(incident => incident.id === selectedId)
  const openCount = incidents.filter(incident => incident.status !== 'Resolved').length
  const resolved = incidents.filter(incident => incident.status === 'Resolved')
  const currentView = nav.find(item => item.id === view)!
  const counts = { incidents: openCount, schedule: rotations.length, services: services.length, postmortems: resolved.length - reviewed.length, rules: rules.filter(rule => rule.enabled).length }
  const meanAck = elapsed(0, (258_000 * 12 + ackTimes.reduce((sum, value) => sum + value, 0)) / (12 + ackTimes.length))

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!autoRefresh) return
    const timer = window.setInterval(() => {
      setSample(current => current + 1)
      setLastSample(Date.now())
    }, 2000)
    return () => window.clearInterval(timer)
  }, [autoRefresh])

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('signalops-theme', dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => {
    document.title = 'SignalOps | ' + currentView.title
  }, [currentView.title])

  useEffect(() => {
    if (!notification) return
    const timer = window.setTimeout(() => setNotification(''), 3500)
    return () => window.clearTimeout(timer)
  }, [notification])

  function navigate(next: View) {
    if (next !== 'incidents') setInitialService('')
    setView(next)
    setMenuOpen(false)
    window.scrollTo(0, 0)
  }

  function addEvent(id: string, event: Omit<TimelineEvent, 'id'>, changes: Partial<Incident> = {}) {
    const entry = { ...event, id: crypto.randomUUID() }
    setIncidents(current => current.map(incident => incident.id === id ? { ...incident, ...changes, events: [entry, ...incident.events] } : incident))
  }

  function updateIncident(id: string, action: IncidentAction) {
    const incident = incidents.find(item => item.id === id)
    if (!incident || incident.status === 'Resolved') return
    const at = Date.now()
    if (action === 'Resolve') {
      addEvent(id, { at, type: 'check', title: 'Incident resolved', text: 'Jordan Lee closed the incident.' }, { status: 'Resolved', resolvedAt: at })
      setNotification(id + ' resolved')
      return
    }
    if (action === 'Escalate') {
      const index = severities.indexOf(incident.severity)
      if (index === 0) return
      const severity = severities[index - 1]
      addEvent(id, { at, severity, type: 'alert', title: 'Incident escalated', text: 'Jordan Lee increased the incident severity.' }, { severity })
      setNotification(id + ' escalated to ' + severity)
      return
    }

    const assign = action === 'Assign to me'
    const responder = assign ? 1 : incident.responder ?? 1
    const status = incident.status === 'Triggered' ? 'Acknowledged' : incident.status
    if (incident.status === 'Triggered') setAckTimes(current => [...current, at - incident.startedAt])
    addEvent(id, { at, type: 'person', title: assign ? 'Assigned to Jordan Lee' : 'Incident acknowledged', text: people[responder].name + ' is the assigned responder.' }, { status, responder })
    setNotification(id + (assign ? ' assigned to you' : ' acknowledged'))
  }

  function addNote(id: string, note: string, severity: Severity) {
    addEvent(id, { at: Date.now(), type: 'note', title: 'Jordan Lee posted an update', text: note, severity })
    setNotification('Internal update posted')
  }

  function addTest({ title, service, severity }: TestIncident) {
    const id = 'INC-' + (Number(incidents[0].id.split('-')[1]) + 1)
    const at = Date.now()
    setIncidents(current => [{
      id, title, service, severity, startedAt: at, customers: 0, status: 'Triggered', responder: null,
      events: [{ id: crypto.randomUUID(), at, title: 'Test alert triggered', text: 'Jordan Lee created an on-call test. Customer impact is zero.', type: 'alert' }],
    }, ...current])
    setShowTest(false)
    setQueueVersion(version => version + 1)
    setInitialService('')
    setSelectedId(id)
    navigate('incidents')
    setNotification(id + ' test incident created')
  }

  return <div className="app-shell">
    <a className="skip-link" href="#main-content">Skip to content</a>
    {menuOpen && <button type="button" aria-label="Close navigation" className="nav-overlay" onClick={() => setMenuOpen(false)}/>}
    <aside className={'sidebar ' + (menuOpen ? 'sidebar-open' : '')}>
      <button type="button" className="brand" onClick={() => navigate('incidents')}><span className="brand-mark"><Icon name="activity" size={23}/></span><span>SignalOps</span></button>
      <div className="workspace"><span className="workspace-icon"><Icon name="grid" size={17}/></span><div><strong>Engineering Ops</strong><small>Production workspace</small></div></div>
      <span className="nav-label">Workspace</span>
      <nav aria-label="Workspace navigation">
        {nav.map(item => <button type="button" key={item.id} aria-current={view === item.id ? 'page' : undefined} className={'nav-item ' + (view === item.id ? 'nav-active' : '')} onClick={() => navigate(item.id)}>
          <Icon name={item.icon} size={17}/><span>{item.title}</span><span className="nav-count">{counts[item.id]}</span>
        </button>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="theme-control"><Icon name={dark ? 'sun' : 'moon'} size={17}/><span>Dark mode</span><Toggle checked={dark} label="Dark mode" onChange={() => setDark(current => !current)}/></div>
        <div className="profile"><Avatar index={1} size={34}/><div><strong>Jordan Lee</strong><small>On-call engineer</small></div></div>
      </div>
    </aside>
    <div className="content">
      <header className="topbar">
        <div className="breadcrumbs"><button type="button" className="icon-button menu-trigger" aria-label="Open navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}><Icon name="menu" size={20}/></button><span className="crumb-root">Workspace</span><Icon name="chevron" size={13}/><span>{currentView.title}</span></div>
        <div className="topbar-right"><span className={'live-status ' + (autoRefresh ? '' : 'live-paused')}><span/>{autoRefresh ? 'Live' : 'Paused'}</span><span className="topbar-divider"/><div className="refresh-control"><span>Auto-refresh</span><Toggle checked={autoRefresh} label="Auto-refresh" onChange={() => setAutoRefresh(current => !current)}/></div></div>
      </header>
      <main className="main" id="main-content">
        <div className="page-heading">
          <div><h1>{currentView.title}</h1><p>{currentView.description}</p></div>
          {view !== 'schedule' && <button type="button" className="button primary" onClick={() => setShowTest(true)}><Icon name="plus" size={17}/>Test incident</button>}
        </div>
        <div className="metrics-heading"><h2><Icon name="activity" size={16}/>Operational overview</h2><span className="mono">Updated {sampleTime.format(lastSample)} UTC</span></div>
        <OperationalStrip open={openCount} meanAck={meanAck} sample={sample}/>
        {view === 'incidents' && <div className={'incident-layout ' + (selected ? 'has-detail' : '')}>
          <IncidentQueue key={initialService + ':' + queueVersion} incidents={incidents} now={now} initialService={initialService} selectedId={selectedId} onSelect={setSelectedId} onAction={updateIncident}/>
          {selected && <IncidentDetail key={selected.id} incident={selected} onClose={() => setSelectedId(null)} onAction={updateIncident} onNote={addNote}/>}
        </div>}
        {view === 'schedule' && <Schedule onTest={() => setShowTest(true)}/>}
        {view === 'services' && <ServiceGrid incidents={incidents} sample={sample} onView={service => { setInitialService(String(service)); setSelectedId(null); navigate('incidents') }}/>}
        {view === 'postmortems' && <Postmortems incidents={resolved} reviewed={reviewed} onReview={id => setReviewed(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])}/>}
        {view === 'rules' && <Rules rules={rules} onToggle={id => setRules(current => current.map(rule => rule.id === id ? { ...rule, enabled: !rule.enabled } : rule))}/>}
      </main>
    </div>
    {showTest && <TestDialog onClose={() => setShowTest(false)} onCreate={addTest}/>}
    <div className="toast-region" role="status">{notification && <div className="toast"><span className="metric-icon tone-teal"><Icon name="check"/></span>{notification}</div>}</div>
  </div>
}

createRoot(document.getElementById('root')!).render(<App/>)
