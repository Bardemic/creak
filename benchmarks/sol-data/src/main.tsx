import { Activity, ArrowUpRight, Bell, Building2, ChevronRight, CircleAlert, Command, Database, GitBranch, Layers3, LayoutGrid, Menu, Moon, Search, Settings2, Sun } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import { catalog, incidents, pipelineSeed, warehouseSeed, type Pipeline, type Query, type Table } from './data'
import { Overview } from './overview'
import { Pipelines, RunInspector, type PipelineDraft } from './pipelines'
import { Settings, type SettingsTab, type Theme } from './settings'
import { DataCatalog, QueryInspector, QueryMonitor, TableInspector } from './warehouse-pages'
import { Badge, Dialog, Empty, SearchField, matchSearch, useSavedState } from './ui'
import './styles.css'

const pages = [
  { id: 'overview', title: 'Overview', icon: LayoutGrid },
  { id: 'pipelines', title: 'Pipelines', icon: GitBranch },
  { id: 'data-catalog', title: 'Data Catalog', icon: Database },
  { id: 'query-monitor', title: 'Query Monitor', icon: Activity },
  { id: 'settings', title: 'Settings', icon: Settings2 },
] as const
type Page = typeof pages[number]['id']
type Overlay = { type: 'search' | 'notifications' | 'navigation' } | { type: 'pipeline'; id: string } |
  { type: 'table'; item: Table } | { type: 'query'; item: Query }

function readPage(): Page {
  const slug = location.hash.slice(1)
  return pages.find((page) => page.id === slug)?.id ?? 'overview'
}

function Brand() {
  return <div className="brand"><span className="brand-mark"><Layers3 size={22} strokeWidth={2.3} /></span><span>Strata<span>Data</span></span></div>
}

function Sidebar({ current, navigate, onPreferences, mobile = false }: {
  current: Page; navigate: (page: Page) => void; onPreferences: () => void; mobile?: boolean
}) {
  return <div className="sidebar-content">
    {!mobile && <Brand />}
    <div className="workspace">
      <span className="workspace-icon"><Building2 size={17} /></span>
      <span><strong>Production</strong><small>Data workspace</small></span>
      <i className="workspace-dot" aria-label="Active workspace" />
    </div>
    <nav aria-label="Main navigation" className="main-nav">
      <p>Workspace</p>
      {pages.map(({ id, title, icon: Icon }) => <div key={id}>
        {id === 'settings' && <p className="nav-section">Manage</p>}
        <a href={`#${id}`} aria-current={current === id ? 'page' : undefined} onClick={(event) => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
          event.preventDefault()
          navigate(id)
        }}><Icon size={17} strokeWidth={1.8} />{title}{current === id && <span className="nav-indicator" />}</a>
      </div>)}
    </nav>
    <div className="sidebar-bottom">
      <span className="system-status"><i /> All systems operational</span>
      <button className="account" onClick={onPreferences} aria-label="Morgan Chen, open preferences">
        <span className="avatar">MC</span>
        <span className="account-text"><strong>Morgan Chen</strong><small>Data Engineer</small></span>
        <ChevronRight size={15} />
      </button>
    </div>
  </div>
}

function CommandMenu({ pipelines, navigate, onPipeline, onTable, onDismiss }: {
  pipelines: Pipeline[]; navigate: (page: Page) => void; onPipeline: (id: string) => void;
  onTable: (table: Table) => void; onDismiss: () => void
}) {
  const [search, setSearch] = useState('')
  const [active, setActive] = useState(0)
  const searchInput = useRef<HTMLInputElement>(null)
  useEffect(() => { searchInput.current?.focus() }, [])
  const options = [
    ...pages.filter((page) => matchSearch(search, [page.title])).map((page) => ({
      label: page.title, detail: 'Page', icon: page.icon, action: () => navigate(page.id),
    })),
    ...pipelines.filter((pipeline) => search.trim() && matchSearch(search, [pipeline.name, pipeline.target, pipeline.owner])).slice(0, 4)
      .map((pipeline) => ({ label: pipeline.name, detail: 'Pipeline', icon: GitBranch, action: () => onPipeline(pipeline.id) })),
    ...catalog.filter((table) => search.trim() && matchSearch(search, [table.name, table.schema, table.owner])).slice(0, 4)
      .map((table) => ({ label: `${table.schema}.${table.name}`, detail: 'Table', icon: Database, action: () => onTable(table) })),
  ]
  return <Dialog title="Search workspace" onDismiss={onDismiss} className="command-dialog">
    <div className="dialog-body command-body" onKeyDown={(event) => {
      if (!options.length) return
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const direction = event.key === 'ArrowDown' ? 1 : -1
        setActive((current) => (current + direction + options.length) % options.length)
      }
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
        event.preventDefault()
        options[active].action()
      }
    }}>
      <SearchField value={search} onChange={(value) => { setSearch(value); setActive(0) }} label="Search workspace" placeholder="Find a page, pipeline, or table…" inputRef={searchInput} />
      {options.length ? <div className="command-results">{options.map(({ label, icon: Icon, detail, action }, index) => <button
        className={index === active ? 'command-active' : ''} key={`${detail}-${label}`} onClick={action} onMouseEnter={() => setActive(index)}>
        <Icon size={16} /><span>{label}</span><small>{detail}</small><ArrowUpRight size={13} />
      </button>)}</div> : <Empty>Try another search.</Empty>}
    </div>
  </Dialog>
}

const runLength = 8000
const runFormat = new Intl.NumberFormat('en-US')

function App() {
  const [current, setCurrent] = useState<Page>(readPage)
  const [theme, setTheme] = useSavedState<Theme>('stratadata.theme', 'dark')
  const [warehouses, setWarehouses] = useSavedState('stratadata.warehouses', warehouseSeed)
  const [pipelineState, setPipelineState] = useSavedState<{ items: Pipeline[]; started: Record<string, number> }>('stratadata.pipelines', { items: pipelineSeed, started: {} })
  const [notifications, setNotifications] = useSavedState('stratadata.notifications', true)
  const [unread, setUnread] = useSavedState('stratadata.unread', true)
  const [tab, setTab] = useState<SettingsTab>('Connections')
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [now, setNow] = useState(Date.now)

  const { items, started } = pipelineState
  const pipelines = items.map((pipeline): Pipeline => {
    if (!(pipeline.id in started)) return pipeline
    const start = started[pipeline.id]
    const seconds = Math.max(0, Math.floor((now - start) / 1000))
    return { ...pipeline, status: 'Running', lastRun: `${new Date(start).toISOString().slice(11, 16)} UTC`, duration: `${seconds}s`, rows: runFormat.format(seconds * 8371) }
  })

  useLayoutEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  useEffect(() => {
    function routeChanged() { setCurrent(readPage()); setOverlay(null) }
    window.addEventListener('hashchange', routeChanged)
    return () => window.removeEventListener('hashchange', routeChanged)
  }, [])
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
        event.preventDefault()
        setOverlay({ type: 'search' })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    if (!Object.keys(started).length) return
    const timer = window.setInterval(() => {
      const time = Date.now()
      setNow(time)
      if (Object.values(started).every((start) => time - start < runLength)) return
      setPipelineState((state) => {
        const next = { ...state.started }
        const updated = state.items.map((pipeline): Pipeline => {
          const start = next[pipeline.id]
          if (start === undefined || time - start < runLength) return pipeline
          delete next[pipeline.id]
          return { ...pipeline, status: 'Healthy', rows: '66,968', duration: '8s', lastRun: `${new Date(start).toISOString().slice(11, 16)} UTC` }
        })
        return { items: updated, started: next }
      })
    }, 300)
    return () => window.clearInterval(timer)
  }, [started, setPipelineState])

  function navigate(page: Page) {
    if (current !== page) {
      history.pushState(null, '', `#${page}`)
      window.scrollTo(0, 0)
    }
    setCurrent(page)
    setOverlay(null)
  }

  function openSettings(section: SettingsTab) {
    setTab(section)
    navigate('settings')
  }

  function openPipeline(id: string) {
    navigate('pipelines')
    setOverlay({ type: 'pipeline', id })
  }

  function addPipeline(draft: PipelineDraft) {
    const id = crypto.randomUUID()
    setPipelineState((state) => ({ ...state, items: [{ ...draft, id, status: 'Scheduled', lastRun: 'Not run yet', duration: '—', rows: '—' }, ...state.items] }))
    setOverlay({ type: 'pipeline', id })
  }

  function syncPipeline(id: string) {
    const time = Date.now()
    setNow(time)
    setPipelineState((state) => ({ ...state, started: { ...state.started, [id]: time } }))
  }

  const dismiss = () => setOverlay(null)
  const title = pages.find((page) => page.id === current)!.title
  const inspected = overlay?.type === 'pipeline' ? pipelines.find((item) => item.id === overlay.id) : undefined
  const stage = inspected && inspected.id in started ? Math.min(3, Math.floor(Math.max(0, now - started[inspected.id]) / 2000)) : 2

  return <div className="app-shell">
    <a className="skip-link" href="#main-content" onClick={(event) => { event.preventDefault(); document.getElementById('main-content')?.focus() }}>Skip to content</a>
    <aside className="sidebar"><Sidebar current={current} navigate={navigate} onPreferences={() => openSettings('Preferences')} /></aside>
    <div className="main-shell">
      <header className="topbar">
        <div className="topbar-start">
          <button className="icon-button mobile-menu" onClick={() => setOverlay({ type: 'navigation' })} aria-label="Open navigation"><Menu size={20} /></button>
          <div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} /><strong>{title}</strong></div>
        </div>
        <div className="topbar-actions">
          <button className="top-search" onClick={() => setOverlay({ type: 'search' })} aria-label="Search workspace"><Search size={16} /><span>Search workspace…</span><kbd><Command size={11} /> K</kbd></button>
          <div className="topbar-divider" />
          <button className="icon-button" aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Light mode' : 'Dark mode'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button className="icon-button bell-button" aria-label="Notifications" onClick={() => { setUnread(false); setOverlay({ type: 'notifications' }) }}><Bell size={18} />{unread && notifications && <i />}</button>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        {current === 'overview' && <Overview warehouses={warehouses} onWarehouse={() => openSettings('Connections')} onPipelines={() => navigate('pipelines')} onIncident={openPipeline} />}
        {current === 'pipelines' && <Pipelines pipelines={pipelines} onSelect={openPipeline} onCreate={addPipeline} />}
        {current === 'data-catalog' && <DataCatalog onSelect={(item) => setOverlay({ type: 'table', item })} />}
        {current === 'query-monitor' && <QueryMonitor onSelect={(item) => setOverlay({ type: 'query', item })} />}
        {current === 'settings' && <Settings theme={theme} onTheme={setTheme} tab={tab} onTab={setTab} warehouses={warehouses} notifications={notifications} onNotifications={setNotifications}
          onWarehouse={(warehouse) => setWarehouses((currentWarehouses) => currentWarehouses.map((item) => item.name === warehouse.name ? warehouse : item))} />}
      </main>
    </div>
    {overlay?.type === 'search' && <CommandMenu pipelines={pipelines} navigate={navigate} onPipeline={openPipeline} onTable={(item) => {
      navigate('data-catalog')
      setOverlay({ type: 'table', item })
    }} onDismiss={dismiss} />}
    {overlay?.type === 'navigation' && <Dialog title="StrataData" drawer className="mobile-drawer" onDismiss={dismiss}>
      <Sidebar current={current} navigate={navigate} onPreferences={() => openSettings('Preferences')} mobile />
    </Dialog>}
    {overlay?.type === 'notifications' && <Dialog title="Notifications" subtitle="Recent data quality incidents" onDismiss={dismiss}>
      <div className="dialog-body notifications">{incidents.map((incident) => <button className="notification-row" key={incident.pipeline} onClick={() => openPipeline(incident.pipeline)}>
        <span className="incident-icon"><CircleAlert size={17} /></span><span><strong>{incident.title}</strong><small>{incident.table} · {incident.time}</small></span><Badge status={incident.status} /><ChevronRight size={16} />
      </button>)}</div>
    </Dialog>}
    {inspected && <RunInspector key={inspected.id} pipeline={inspected} stage={stage} onDismiss={dismiss} onSync={() => syncPipeline(inspected.id)} />}
    {overlay?.type === 'query' && <QueryInspector query={overlay.item} onDismiss={dismiss} />}
    {overlay?.type === 'table' && <TableInspector item={overlay.item} onDismiss={dismiss} />}
  </div>
}

createRoot(document.getElementById('root')!).render(<App />)
