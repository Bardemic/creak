import { StrictMode, useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { accountInfo, accounts, initialDeals, initialEntries, initialTasks, ownerInfo, owners, stageInfo, stages, tags } from './data'
import type { Account, Deal, Entry, OwnerId, Stage } from './data'
import { Avatar, Icon } from './icons'
import type { IconName } from './icons'
import './styles.css'

const views = [
  { name: 'Pipeline', icon: 'pipeline' },
  { name: 'Accounts', icon: 'accounts' },
  { name: 'Contacts', icon: 'contacts' },
  { name: 'Activity', icon: 'activity' },
  { name: 'Workspace Settings', icon: 'settings' },
] as const

type View = (typeof views)[number]['name']
type Settings = {
  name: string
  domain: string
  webhook: string
  stageAlerts: boolean
  reminders: boolean
  digest: boolean
  roles: Record<OwnerId, 'Admin' | 'Member' | 'Viewer'>
}

const defaultSettings: Settings = {
  name: 'HarborCRM',
  domain: 'sales.harborcrm.example.com',
  webhook: 'https://hooks.harborcrm.example.com/pipeline',
  stageAlerts: true, reminders: true, digest: false,
  roles: { maya: 'Admin', jordan: 'Member', samira: 'Member', alex: 'Viewer' },
}

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const money = (value: number) => currency.format(value)
const initialsOf = (name: string) => name.split(' ').map((part) => part[0]).slice(0, 2).join('')
const toneFor = (index: number) => ['blue', 'violet', 'green', 'amber', 'slate'][index % 5]
const matches = (query: string, ...values: string[]) => values.some((value) => value.toLowerCase().includes(query.trim().toLowerCase()))

function useStored<T,>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(() => {
    const stored = localStorage.getItem('harborcrm:' + key)
    return stored === null ? initialValue : JSON.parse(stored) as T
  })
  useEffect(() => { localStorage.setItem('harborcrm:' + key, JSON.stringify(value)) }, [key, value])
  return [value, setValue] as const
}

function App() {
  const [deals, setDeals] = useStored('deals', initialDeals)
  const [entries, setEntries] = useStored('activity', initialEntries)
  const [settings, setSettings] = useStored('settings', defaultSettings)
  const [theme, setTheme] = useStored<'light' | 'dark'>('theme', 'light')
  const [view, setView] = useState<View>('Pipeline')
  const [layout, setLayout] = useStored<'board' | 'table'>('layout', 'board')
  const [ownerFilter, setOwnerFilter] = useState('all')
  const [tagFilter, setTagFilter] = useState('all')
  const [selectedDeal, setSelectedDeal] = useState<string | null>(null)
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null)
  const [newDeal, setNewDeal] = useState<Stage | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [toast, setToast] = useState('')

  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        if (!document.querySelector('dialog[open]')) setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const deal = deals.find((item) => item.id === selectedDeal)
  const visibleDeals = deals.filter((item) => (ownerFilter === 'all' || item.owner === ownerFilter) && (tagFilter === 'all' || item.tags.includes(tagFilter)))
  function navigate(next: View) {
    setView(next)
    setMenuOpen(false)
  }
  function log(dealId: string, type: Entry['type'], text: string, owner: OwnerId = 'maya') {
    setEntries((items) => [{ id: crypto.randomUUID(), dealId, type, text, time: new Date().toISOString(), owner }, ...items])
  }
  function moveDeal(item: Deal, stage: Stage) {
    if (item.stage === stage) return
    setDeals((items) => items.map((entry) => entry.id === item.id ? { ...entry, stage } : entry))
    log(item.id, 'Stage change', `Moved ${item.account} from ${item.stage} to ${stage}.`)
    setToast(`Moved to ${stage}`)
  }
  function createDeal(item: Deal) {
    setDeals((items) => [item, ...items])
    log(item.id, 'Deal created', `Created ${item.title} for ${item.account}.`)
    setNewDeal(null)
    setOwnerFilter('all')
    setTagFilter('all')
    setSelectedDeal(item.id)
    setToast('Deal created')
  }

  return <div className="app-shell">
    <aside className={`sidebar ${menuOpen ? 'is-open' : ''}`} aria-label="Workspace">
      <button className="brand" onClick={() => navigate('Pipeline')}>
        <span className="brand-mark"><Icon name="logo" size={22} /></span>
        <span>{settings.name}</span>
      </button>
      <button className="search-shortcut" onClick={() => { setMenuOpen(false); setSearchOpen(true) }}>
        <Icon name="search" size={16} /> <span>Search workspace</span> <kbd>⌘ K</kbd>
      </button>
      <div className="nav-heading">WORKSPACE</div>
      <nav className="workspace-nav" aria-label="Main navigation">
        {views.map((item) => <button key={item.name} className={view === item.name ? 'active' : ''} onClick={() => navigate(item.name)} aria-current={view === item.name ? 'page' : undefined}>
          <Icon name={item.icon} size={18} /><span>{item.name}</span>
        </button>)}
      </nav>
      <div className="sidebar-bottom">
        <button className="theme-button" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
          <Icon name={theme === 'light' ? 'moon' : 'sun'} size={17} /> {theme === 'light' ? 'Dark mode' : 'Light mode'}
        </button>
        <div className="profile"><Avatar initials="MC" color="violet" size={34} /><div><strong>Maya Chen</strong><span>{settings.roles.maya}</span></div></div>
      </div>
    </aside>
    {menuOpen && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMenuOpen(false)} />}
    <main className="main">
      <header className="topbar">
        <button className="icon-button mobile-menu" aria-label="Open menu" onClick={() => setMenuOpen(true)}><Icon name="menu" /></button>
        <span className="breadcrumb-home">{settings.name}</span><Icon name="right" size={13} /><strong>{view}</strong>
      </header>
      <div className="page">
        {view === 'Pipeline' && <>
          <PageHeader title="Sales Pipeline" description="Track deals and manage your sales pipeline." action={<NewDealButton onClick={() => setNewDeal('Lead')} />} />
          <Summary deals={deals} />
          <div className="pipeline-toolbar">
            <h2>All deals <span className="count">{visibleDeals.length}</span></h2>
            <div className="toolbar-actions">
              <div className="segmented" role="group" aria-label="Pipeline view">
                <button aria-pressed={layout === 'board'} onClick={() => setLayout('board')}><Icon name="board" size={15} /> Board</button>
                <button aria-pressed={layout === 'table'} onClick={() => setLayout('table')}><Icon name="table" size={15} /> Table</button>
              </div>
              <label className="filter-control"><Icon name="contacts" size={15} /><select aria-label="Filter by owner" value={ownerFilter} onChange={(event) => setOwnerFilter(event.target.value)}>
                <option value="all">All owners</option>{owners.map((owner) => <option key={owner.id} value={owner.id}>{owner.name}</option>)}
              </select><Icon name="chevron" size={12} /></label>
              <label className="filter-control"><Icon name="filter" size={15} /><select aria-label="Filter by tag" value={tagFilter} onChange={(event) => setTagFilter(event.target.value)}>
                <option value="all">All tags</option>{tags.map((tag) => <option key={tag}>{tag}</option>)}
              </select><Icon name="chevron" size={12} /></label>
            </div>
          </div>
          {layout === 'board'
            ? <Board deals={visibleDeals} open={setSelectedDeal} move={moveDeal} add={setNewDeal} />
            : <DealTable deals={visibleDeals} open={setSelectedDeal} move={moveDeal} />}
        </>}
        {view === 'Accounts' && <Directory mode="Accounts" deals={deals} settings={settings} open={setSelectedAccount} add={() => setNewDeal('Lead')} />}
        {view === 'Contacts' && <Directory mode="Contacts" deals={deals} settings={settings} open={setSelectedAccount} add={() => setNewDeal('Lead')} />}
        {view === 'Activity' && <>
          <PageHeader title="Activity" description="Review deal notes, calls, and stage changes." />
          <ActivityList entries={entries} deals={deals} open={setSelectedDeal} />
        </>}
        {view === 'Workspace Settings' && <SettingsView settings={settings} save={(next) => { setSettings(next); setToast('Settings saved') }} />}
      </div>
    </main>
    {searchOpen && <Search deals={deals} close={() => setSearchOpen(false)} openDeal={(id) => { setSearchOpen(false); setSelectedDeal(id) }} openAccount={(account) => { setSearchOpen(false); setSelectedAccount(account) }} />}
    {selectedAccount && <AccountDrawer account={selectedAccount} deals={deals.filter((item) => item.account === selectedAccount.name)} close={() => setSelectedAccount(null)} open={(id) => { setSelectedAccount(null); setSelectedDeal(id) }} />}
    {newDeal && <NewDeal stage={newDeal} close={() => setNewDeal(null)} save={createDeal} />}
    {deal && <DealDrawer key={deal.id} deal={deal} entries={entries.filter((entry) => entry.dealId === deal.id)} close={() => setSelectedDeal(null)} move={moveDeal}
      toggle={(taskId) => setDeals((items) => items.map((item) => item.id === deal.id ? { ...item, tasks: item.tasks.map((task) => task.id === taskId ? { ...task, done: !task.done } : task) } : item))}
      log={(type, note) => { log(deal.id, type, note); setToast(type === 'Note' ? 'Note added' : 'Call logged') }}
    />}
    {toast && <div className="toast" role="status"><Icon name="check" size={17} /> {toast}</div>}
  </div>
}

function PageHeader({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="page-header"><div><h1>{title}</h1><p>{description}</p></div>{action}</div>
}

function NewDealButton({ onClick }: { onClick: () => void }) {
  return <button className="primary-button" onClick={onClick}><Icon name="plus" size={17} /> New Deal</button>
}

function Summary({ deals }: { deals: Deal[] }) {
  const open = deals.filter((deal) => deal.stage !== 'Closed Won')
  const weighted = open.reduce((sum, deal) => sum + deal.value * stageInfo(deal.stage).rate / 100, 0)
  const stats: { label: string; value: string | number; icon: IconName; color: string }[] = [
    { label: 'Weighted pipeline', value: money(weighted), icon: 'money', color: 'blue' },
    { label: 'Open deals', value: open.length, icon: 'briefcase', color: 'violet' },
    { label: 'Win rate', value: '31.4%', icon: 'trend', color: 'green' },
    { label: 'Avg. cycle', value: '28 days', icon: 'clock', color: 'amber' },
  ]
  return <section className="summary" aria-label="Pipeline summary">
    {stats.map((stat) => <div className="stat" key={stat.label}>
      <span className={`stat-icon tone-${stat.color}`}><Icon name={stat.icon} size={19} /></span>
      <div><span>{stat.label}</span><strong>{stat.value}</strong></div>
    </div>)}
  </section>
}

function StageSelect({ deal, move, compact = false }: { deal: Deal; move: (deal: Deal, stage: Stage) => void; compact?: boolean }) {
  return <label className={`stage-select ${compact ? 'compact-stage' : ''} tone-${stageInfo(deal.stage).color}`}>
    {compact ? <Icon name="more" size={16} /> : <><span className="stage-dot" /><span>{deal.stage}</span><Icon name="chevron" size={13} /></>}
    <select aria-label={`Move ${deal.title} to stage`} value={deal.stage} onChange={(event) => move(deal, event.target.value as Stage)}>
      {stages.map((stage) => <option key={stage.name}>{stage.name}</option>)}
    </select>
  </label>
}

function DealTags({ values }: { values: string[] }) {
  return <div className="tags">{values.map((tag) => <span key={tag} className={`tag tone-${['blue', 'green', 'amber', 'violet'][tags.indexOf(tag as (typeof tags)[number])]}`}>{tag}</span>)}</div>
}

function Board({ deals, open, move, add }: { deals: Deal[]; open: (id: string) => void; move: (deal: Deal, stage: Stage) => void; add: (stage: Stage) => void }) {
  return <div className="board-scroll"><div className="board">
    {stages.map((stage) => {
      const items = deals.filter((deal) => deal.stage === stage.name)
      return <section key={stage.name} className={`column tone-${stage.color}`} aria-label={stage.name}>
        <div className="column-header">
          <div className="column-heading"><span className="stage-dot" /><h3>{stage.name}</h3><span className="count">{items.length}</span></div>
          <button className="icon-button" onClick={() => add(stage.name)} aria-label={`Add deal to ${stage.name}`}><Icon name="plus" size={16} /></button>
        </div>
        <div className="column-total">{money(items.reduce((sum, deal) => sum + deal.value, 0))} <span>ACV</span></div>
        <div className="column-cards">
          {items.map((deal) => <DealCard deal={deal} key={deal.id} open={open} move={move} />)}
          <button className="column-add" onClick={() => add(stage.name)}><Icon name="plus" size={15} /> Add deal</button>
        </div>
      </section>
    })}
  </div></div>
}

function DealCard({ deal, open, move }: { deal: Deal; open: (id: string) => void; move: (deal: Deal, stage: Stage) => void }) {
  const owner = ownerInfo(deal.owner)
  const account = accountInfo(deal.account)
  return <article className="deal-card">
    <div className="card-account">
      <span className={`account-mark tone-${stageInfo(deal.stage).color}`}>{account.initials}</span>
      <span title={deal.account}>{deal.account}</span>
      <StageSelect deal={deal} move={move} compact />
    </div>
    <button className="deal-title" onClick={() => open(deal.id)}>{deal.title}</button>
    <div className="deal-value"><strong>{money(deal.value)}</strong><span className={`probability tone-${stageInfo(deal.stage).color}`}>{stageInfo(deal.stage).rate}%</span></div>
    <DealTags values={deal.tags} />
    <div className="card-footer">
      <span><Icon name="calendar" size={14} /><time dateTime={deal.close} title={fullDate.format(new Date(deal.close))}>{shortDate.format(new Date(deal.close))}</time></span>
      <span title={owner.name} aria-label={owner.name}><Avatar initials={owner.initials} color={owner.color} size={24} /></span>
    </div>
  </article>
}

function DealTable({ deals, open, move }: { deals: Deal[]; open: (id: string) => void; move: (deal: Deal, stage: Stage) => void }) {
  if (!deals.length) return <Empty text="No deals match these filters." />
  return <div className="table-wrap"><table><thead><tr>
    <th>Deal</th><th>Account</th><th>Stage</th><th>ACV</th><th>Probability</th><th>Close date</th><th>Owner</th><th>Tags</th>
  </tr></thead><tbody>{deals.map((deal) => {
    const owner = ownerInfo(deal.owner)
    const stage = stageInfo(deal.stage)
    return <tr key={deal.id}>
      <td><button className="text-button" onClick={() => open(deal.id)}>{deal.title}</button></td><td>{deal.account}</td>
      <td><StageSelect deal={deal} move={move} /></td><td className="whitespace-nowrap">{money(deal.value)}</td>
      <td><span className={`probability tone-${stage.color}`}>{stage.rate}%</span></td>
      <td className="whitespace-nowrap">{fullDate.format(new Date(deal.close))}</td>
      <td><span className="flex items-center gap-2 whitespace-nowrap"><Avatar initials={owner.initials} color={owner.color} />{owner.name}</span></td>
      <td><DealTags values={deal.tags} /></td>
    </tr>
  })}</tbody></table></div>
}

function Empty({ text }: { text: string }) {
  return <div className="empty"><Icon name="inbox" size={22} /><p>{text}</p></div>
}

function Directory({ mode, deals, settings, open, add }: { mode: 'Accounts' | 'Contacts'; deals: Deal[]; settings: Settings; open: (account: Account) => void; add: () => void }) {
  const [tab, setTab] = useState<'contacts' | 'team'>('contacts')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const isAccounts = mode === 'Accounts'
  const isTeam = !isAccounts && tab === 'team'
  const records = accounts.filter(({ name, industry, contact }) => matches(query, name, industry, contact.name, contact.email, contact.title) && (status === 'all' || contact.status === status))
  const members = owners.filter((owner) => matches(query, owner.name, owner.title, owner.id + '@harborcrm.example.com') && (status === 'all' || settings.roles[owner.id] === status))
  const filters = isTeam ? ['Admin', 'Member', 'Viewer'] : ['Active', 'Prospect', 'Inactive']
  const resultCount = isTeam ? members.length : records.length

  return <>
    <PageHeader title={isAccounts ? 'Accounts' : 'Contacts & Team'} description={isAccounts ? 'Review companies, their contacts, and related deals.' : 'Find customer contacts and internal team members.'} action={<NewDealButton onClick={add} />} />
    {!isAccounts && <div className="tabs" role="group" aria-label="Directory">
      <button aria-pressed={!isTeam} onClick={() => { setTab('contacts'); setStatus('all') }}>Contacts</button>
      <button aria-pressed={isTeam} onClick={() => { setTab('team'); setStatus('all') }}>Team</button>
    </div>}
    <div className="directory-controls">
      <label className="search-field"><Icon name="search" size={16} /><input aria-label={`Search ${isTeam ? 'team' : mode.toLowerCase()}`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${isTeam ? 'team' : mode.toLowerCase()}…`} /></label>
      <label className="filter-control"><Icon name="filter" size={15} /><select aria-label={isTeam ? 'Filter by role' : 'Filter by status'} value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="all">{isTeam ? 'All roles' : 'All statuses'}</option>{filters.map((filter) => <option key={filter}>{filter}</option>)}
      </select><Icon name="chevron" size={12} /></label>
    </div>
    {resultCount === 0 ? <Empty text="No records match these filters." /> : <div className="table-wrap directory-table"><table>
      <thead><tr><th>{isAccounts ? 'Account' : 'Name'}</th><th>{isAccounts ? 'Industry' : 'Job title'}</th><th>{isAccounts ? 'Location' : 'Company'}</th><th>Deals</th><th>{isTeam ? 'Role' : 'Status'}</th></tr></thead>
      <tbody>{isTeam ? members.map((owner) => <tr key={owner.id}>
        <td><span className="identity"><Avatar initials={owner.initials} color={owner.color} size={34} /><span><strong>{owner.name}</strong><small>{owner.id}@harborcrm.example.com</small></span></span></td>
        <td>{owner.title}</td><td>{settings.name}</td><td><DealCount count={deals.filter((deal) => deal.owner === owner.id).length} /></td>
        <td><span className="tag tone-violet">{settings.roles[owner.id]}</span></td>
      </tr>) : records.map((account, index) => <tr key={account.name}>
        <td><button className="identity text-button" onClick={() => open(account)}>
          <Avatar initials={isAccounts ? account.initials : initialsOf(account.contact.name)} color={toneFor(index)} size={34} />
          <span><strong>{isAccounts ? account.name : account.contact.name}</strong><small>{isAccounts ? new URL(account.website).hostname : account.contact.email}</small></span>
        </button></td>
        <td>{isAccounts ? account.industry : account.contact.title}</td><td>{isAccounts ? account.location : account.name}</td>
        <td><DealCount count={deals.filter((deal) => deal.account === account.name).length + (isAccounts ? 0 : account.contact.pastDeals)} /></td>
        <td><span className={`tag tone-${{ Active: 'green', Prospect: 'blue', Inactive: 'slate' }[account.contact.status]}`}>{account.contact.status}</span></td>
      </tr>)}</tbody>
    </table></div>}
  </>
}

function DealCount({ count }: { count: number }) {
  return <span className="whitespace-nowrap">{count} {count === 1 ? 'deal' : 'deals'}</span>
}

function ActivityList({ entries, deals, open }: { entries: Entry[]; deals?: Deal[]; open?: (id: string) => void }) {
  if (!entries.length) return <Empty text="No activity yet." />
  const activityIcons: Record<Entry['type'], IconName> = { Call: 'phone', Note: 'note', 'Stage change': 'arrow', 'Deal created': 'plus' }
  return <ol className="activity-list">{entries.map((entry) => {
    const author = ownerInfo(entry.owner)
    const related = deals?.find((deal) => deal.id === entry.dealId)
    return <li key={entry.id}>
      <span className="stat-icon tone-blue"><Icon name={activityIcons[entry.type]} size={17} /></span>
      <div className="min-w-0">
        <div className="activity-title"><strong>{entry.type}</strong><span>{author.name} · <time dateTime={entry.time}>{fullDate.format(new Date(entry.time))}</time></span></div>
        <p>{entry.text}</p>
        {related && open && <button className="inline-link" onClick={() => open(related.id)}>{related.title} <Icon name="right" size={13} /></button>}
      </div>
    </li>
  })}</ol>
}

function Modal({ children, title, close, style = 'modal' }: { children: ReactNode; title: string; close: () => void; style?: 'modal' | 'drawer' | 'command' }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className={style} aria-label={title} onCancel={(event) => { event.preventDefault(); close() }} onClick={(event) => { if (event.target === event.currentTarget) close() }}>
    <div className="dialog-inner">{children}</div>
  </dialog>
}

function ModalHeader({ title, subtitle, close }: { title: string; subtitle?: string; close: () => void }) {
  return <header className="dialog-header"><div>{subtitle && <p>{subtitle}</p>}<h2>{title}</h2></div><button className="icon-button" type="button" aria-label="Close" onClick={close}><Icon name="close" size={20} /></button></header>
}

function AccountDetails({ account }: { account: Account }) {
  return <dl className="detail-grid">
    <div><dt>Industry</dt><dd>{account.industry}</dd></div>
    <div><dt>Company size</dt><dd>{account.size}</dd></div>
    <div><dt>Headquarters</dt><dd>{account.location}</dd></div>
    <div className="detail-wide"><dt>Website</dt><dd><a className="inline-link website" href={account.website} target="_blank" rel="noreferrer">{account.website}<Icon name="external" size={14} /></a></dd></div>
  </dl>
}

function PrimaryContact({ account }: { account: Account }) {
  return <div className="contact-card">
    <Avatar initials={initialsOf(account.contact.name)} color="blue" size={38} />
    <div className="min-w-0"><strong>{account.contact.name}</strong><p>{account.contact.title}</p><a className="inline-link email" href={`mailto:${account.contact.email}`}>{account.contact.email}</a></div>
  </div>
}

function AccountDrawer({ account, deals, close, open }: { account: Account; deals: Deal[]; close: () => void; open: (id: string) => void }) {
  return <Modal title={account.name} close={close} style="drawer">
    <ModalHeader title={account.name} subtitle="Account" close={close} />
    <div className="drawer-content">
      <section><h3>Account details</h3><AccountDetails account={account} /></section>
      <section><h3>Primary contact</h3><PrimaryContact account={account} /></section>
      <section><h3>Deals</h3>
        {deals.length ? <ul className="related-deals">{deals.map((deal) => <li key={deal.id}><button onClick={() => open(deal.id)}><span>{deal.title}<small>{deal.stage} · {money(deal.value)}</small></span><Icon name="right" size={16} /></button></li>)}</ul> : <Empty text="No deals for this account." />}
      </section>
    </div>
  </Modal>
}

function DealDrawer({ deal, entries, close, move, toggle, log }: {
  deal: Deal; entries: Entry[]; close: () => void; move: (deal: Deal, stage: Stage) => void; toggle: (taskId: string) => void; log: (type: 'Note' | 'Call', text: string) => void
}) {
  const [noteType, setNoteType] = useState<'Note' | 'Call'>('Note')
  const [note, setNote] = useState('')
  const account = accountInfo(deal.account)
  const owner = ownerInfo(deal.owner)
  const stage = stageInfo(deal.stage)

  function submitNote(event: FormEvent) {
    event.preventDefault()
    if (!note.trim()) return
    log(noteType, note.trim())
    setNote('')
  }

  return <Modal title={deal.title} close={close} style="drawer">
    <ModalHeader title={deal.title} subtitle={deal.account} close={close} />
    <div className="drawer-content">
      <section>
        <div className="drawer-stage"><StageSelect deal={deal} move={move} /><DealTags values={deal.tags} /></div>
        <dl className="detail-grid">
          <div><dt>Annual contract value</dt><dd>{money(deal.value)}</dd></div>
          <div><dt>Probability</dt><dd>{stage.rate}%</dd></div>
          <div><dt>Close date</dt><dd>{fullDate.format(new Date(deal.close))}</dd></div>
          <div><dt>Owner</dt><dd className="flex items-center gap-2"><Avatar initials={owner.initials} color={owner.color} size={21} />{owner.name}</dd></div>
        </dl>
      </section>
      <section><h3>Account details</h3><AccountDetails account={account} /></section>
      <section><h3>Primary contact</h3><PrimaryContact account={account} /></section>
      <section><h3>Next steps <span className="count">{deal.tasks.filter((task) => task.done).length}/{deal.tasks.length}</span></h3>
        <ul className="checklist">{deal.tasks.map((task) => <li key={task.id}><label><input type="checkbox" checked={task.done} onChange={() => toggle(task.id)} /><span>{task.text}</span></label></li>)}</ul>
      </section>
      <section>
        <h3>Deal activity</h3>
        <form className="note-form" onSubmit={submitNote}>
          <div className="segmented" role="group" aria-label="Activity type">
            <button type="button" aria-pressed={noteType === 'Note'} onClick={() => setNoteType('Note')}><Icon name="note" size={15} /> Add Note</button>
            <button type="button" aria-pressed={noteType === 'Call'} onClick={() => setNoteType('Call')}><Icon name="phone" size={15} /> Log Call</button>
          </div>
          <textarea aria-label={noteType === 'Note' ? 'Note' : 'Call summary'} placeholder={noteType === 'Note' ? 'Write a note…' : 'Summarize the call…'} value={note} onChange={(event) => setNote(event.target.value)} rows={3} required />
          <button className="primary-button" disabled={!note.trim()}>{noteType === 'Note' ? 'Save note' : 'Save call'}</button>
        </form>
        <ActivityList entries={entries} />
      </section>
    </div>
  </Modal>
}

function NewDeal({ stage, close, save }: { stage: Stage; close: () => void; save: (deal: Deal) => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const title = String(form.get('title')).trim()
    if (!title) return
    const nextStage = form.get('stage') as Stage
    save({
      id: crypto.randomUUID(), title,
      account: String(form.get('account')), value: Number(form.get('value')), stage: nextStage,
      close: String(form.get('close')), owner: form.get('owner') as OwnerId, tags: form.getAll('tag') as string[],
      tasks: initialTasks(nextStage),
    })
  }

  return <Modal title="New Deal" close={close}>
    <ModalHeader title="New Deal" close={close} />
    <form className="modal-form" onSubmit={submit}>
      <label className="field">Deal title<input name="title" placeholder="e.g. Enterprise renewal" required maxLength={180} autoFocus /></label>
      <label className="field">Account<select name="account" required defaultValue="">
        <option value="" disabled>Select account</option>{accounts.map((account) => <option key={account.name}>{account.name}</option>)}
      </select></label>
      <div className="form-grid">
        <label className="field">Annual contract value<input name="value" type="number" min="1" step="1" placeholder="0" required /></label>
        <label className="field">Close date<input name="close" type="date" min="2000-01-01" max="2100-12-31" required /></label>
        <label className="field">Stage<select name="stage" defaultValue={stage}>{stages.map((item) => <option key={item.name}>{item.name}</option>)}</select></label>
        <label className="field">Owner<select name="owner">{owners.map((owner) => <option key={owner.id} value={owner.id}>{owner.name}</option>)}</select></label>
      </div>
      <fieldset className="tag-picker"><legend>Tags</legend>{tags.map((tag) => <label key={tag}><input type="checkbox" name="tag" value={tag} />{tag}</label>)}</fieldset>
      <div className="form-actions"><button className="secondary-button" type="button" onClick={close}>Cancel</button><button className="primary-button">Create deal</button></div>
    </form>
  </Modal>
}

function Search({ deals, close, openDeal, openAccount }: { deals: Deal[]; close: () => void; openDeal: (id: string) => void; openAccount: (account: Account) => void }) {
  const [query, setQuery] = useState('')
  const foundDeals = deals.filter((deal) => matches(query, deal.title, deal.account)).slice(0, 6)
  const foundAccounts = query.trim() ? accounts.filter((account) => matches(query, account.name, account.contact.name, account.contact.email)).slice(0, 5) : []
  return <Modal title="Search workspace" close={close} style="command">
    <div className="command-input"><Icon name="search" size={20} /><input aria-label="Search workspace" placeholder="Search deals, accounts, and contacts…" value={query} onChange={(event) => setQuery(event.target.value)} autoFocus /><button className="icon-button" aria-label="Close search" onClick={close}><Icon name="close" /></button></div>
    <div className="search-results">
      {!foundDeals.length && !foundAccounts.length && <Empty text="No results found." />}
      {!!foundDeals.length && <h3>Deals</h3>}
      {foundDeals.map((deal) => <button key={deal.id} onClick={() => openDeal(deal.id)}><Icon name="briefcase" size={16} /><span><strong>{deal.title}</strong><small>{deal.account}</small></span><Icon name="right" size={14} /></button>)}
      {!!foundAccounts.length && <h3>Accounts and contacts</h3>}
      {foundAccounts.map((account) => <button key={account.name} onClick={() => openAccount(account)}><Icon name="accounts" size={16} /><span><strong>{account.name}</strong><small>{account.contact.name}</small></span><Icon name="right" size={14} /></button>)}
    </div>
  </Modal>
}

const notificationFields = [
  { id: 'stageAlerts', label: 'Deal stage changes', detail: 'Get an alert when a deal moves to a new stage.' },
  { id: 'reminders', label: 'Task reminders', detail: 'Get a reminder for upcoming tasks.' },
  { id: 'digest', label: 'Weekly pipeline summary', detail: 'Get a weekly summary of deal activity.' },
] as const

function SettingsView({ settings, save }: { settings: Settings; save: (next: Settings) => void }) {
  const [draft, setDraft] = useState(settings)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (draft.name.trim()) save({ ...draft, name: draft.name.trim(), domain: draft.domain.trim(), webhook: draft.webhook.trim() })
  }

  return <form onSubmit={submit}>
    <PageHeader title="Workspace Settings" description="Manage workspace details, notifications, and access." action={<button className="primary-button">Save changes</button>} />
    <div className="settings-stack">
      <section className="settings-panel"><div><h2>General</h2><p>Set the name and connection details for this workspace.</p></div>
        <div className="settings-fields">
          <label className="field">Workspace name<input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} required maxLength={45} /></label>
          <label className="field">Custom domain<input value={draft.domain} onChange={(event) => setDraft({ ...draft, domain: event.target.value })} placeholder="sales.example.com" /></label>
          <label className="field">API webhook URL<input type="url" value={draft.webhook} onChange={(event) => setDraft({ ...draft, webhook: event.target.value })} placeholder="https://hooks.example.com/pipeline" /></label>
        </div>
      </section>
      <section className="settings-panel"><div><h2>Notifications</h2><p>Choose which updates to receive.</p></div>
        <div className="settings-rows">{notificationFields.map((field) => <label className="settings-row" key={field.id}><span><strong>{field.label}</strong><small>{field.detail}</small></span>
          <input className="switch" type="checkbox" role="switch" aria-label={field.label} checked={draft[field.id]} onChange={(event) => setDraft({ ...draft, [field.id]: event.target.checked })} />
        </label>)}</div>
      </section>
      <section className="settings-panel"><div><h2>Member permissions</h2><p>Set each member’s level of access.</p></div>
        <div className="settings-rows">{owners.map((owner) => <div className="settings-row" key={owner.id}>
          <span className="identity"><Avatar initials={owner.initials} color={owner.color} size={34} /><span><strong>{owner.name}</strong><small>{owner.title}</small></span></span>
          <select className="role-select" aria-label={`Permission for ${owner.name}`} value={draft.roles[owner.id]} onChange={(event) => setDraft({ ...draft, roles: { ...draft.roles, [owner.id]: event.target.value as Settings['roles'][OwnerId] } })}>
            <option>Admin</option><option>Member</option><option>Viewer</option>
          </select>
        </div>)}</div>
      </section>
    </div>
  </form>
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
