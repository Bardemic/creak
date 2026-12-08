import { useEffect, useState } from 'react'
import {
  ArrowDownUp, Building2, CalendarDays, Check, ChevronDown, ChevronRight, CircleDollarSign, CreditCard,
  LayoutDashboard, Moon, PanelLeftClose, PanelLeftOpen, ReceiptText, Settings2, Sun, TrendingUp, Users, X,
} from 'lucide-react'
import { Avatar, Brand, Dialog, PlanCard, PlanPicker, RevenueChart, Trend } from './components'
import { availableCredit, dateLabel, invoices, members, metrics, money, periods, plans, workspaces, type Invoice, type Member, type Period, type Plan, type Workspace } from './data'
import { InvoiceActions, InvoiceDrawer, InvoiceTable } from './invoice-views'
import { InviteDialog, SettingsView, SubscriptionsView, TeamView, subscriptionRecords, type Subscription } from './workspace-views'

const navigation = [
  { name: 'Overview', icon: LayoutDashboard, detail: 'Monitor recurring revenue, subscriptions, and invoices.' },
  { name: 'Invoices', icon: ReceiptText, detail: 'Find invoices, review billing details, and manage payments.' },
  { name: 'Subscriptions', icon: CreditCard, detail: 'View and manage customer subscriptions.' },
  { name: 'Team & Seats', icon: Users, detail: 'Manage workspace members and seat usage.' },
  { name: 'Settings', icon: Settings2, detail: 'Manage billing preferences for your workspace.' },
] as const
type View = typeof navigation[number]['name']
type Overlay =
  | { kind: 'invoice' | 'actions' | 'refund'; id: string }
  | { kind: 'subscription' | 'remove'; id: string }
  | { kind: 'invite' | 'plan' }
type WorkspaceState = {
  invoices: Invoice[]; members: Member[]; subscriptions: Subscription[]
  plan: Plan; allocatedSeats: number; billingEmail: string; reminders: boolean
}

const sandboxInvoices = invoices.slice(0, 5).map(invoice => ({ ...invoice, id: invoice.id.replace('INV', 'TEST') }))
const initialState: Record<Workspace, WorkspaceState> = {
  'Acme Studio': { invoices, members, subscriptions: subscriptionRecords(invoices), plan: 'Growth', allocatedSeats: 26, billingEmail: 'billing@acmestudio.co', reminders: true },
  'Acme Sandbox': { invoices: sandboxInvoices, members: members.slice(0, 3), subscriptions: subscriptionRecords(sandboxInvoices), plan: 'Starter', allocatedSeats: 0, billingEmail: 'sandbox@acmestudio.co', reminders: false },
}

export function App() {
  const [view, setView] = useState<View>('Overview')
  const [workspace, setWorkspace] = useState<Workspace>('Acme Studio')
  const [state, setState] = useState(initialState)
  const [workspaceMenu, setWorkspaceMenu] = useState(false)
  const [collapsed, setCollapsed] = useState(() => window.matchMedia('(max-width: 720px)').matches)
  const [dark, setDark] = useState(() => localStorage.getItem('ledgerline-theme') === 'dark')
  const [period, setPeriod] = useState<Period>('30d')
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.setItem('ledgerline-theme', dark ? 'dark' : 'light')
  }, [dark])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 4500)
    return () => window.clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    if (!workspaceMenu) return
    const close = (event: PointerEvent) => {
      if (event.target instanceof Element && !event.target.closest('.workspace-control')) setWorkspaceMenu(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [workspaceMenu])

  const model = state[workspace]
  const usedSeats = model.allocatedSeats + model.members.length
  const limit = plans.find(plan => plan.name === model.plan)!.seats
  const sandbox = workspace === 'Acme Sandbox'
  const data = metrics[period]
  const activeDelta = model.subscriptions.filter(record => record.status === 'Active').length -
    initialState[workspace].subscriptions.filter(record => record.status === 'Active').length
  const pastDueDelta = model.invoices.filter(invoice => invoice.status === 'Past Due' && availableCredit(invoice) === 0).length
  const active = Math.max(0, (sandbox ? Math.round(data.active * .01) : data.active) + activeDelta)
  const pastDue = Math.max(0, (sandbox ? Math.max(1, Math.round(data.pastDue / 14)) : data.pastDue) - pastDueDelta)
  const stats = [
    { label: 'Net MRR', value: money(sandbox ? Math.round(data.mrr * 0.045) : data.mrr), icon: CircleDollarSign },
    { label: 'Active subscriptions', value: active.toLocaleString(), icon: CreditCard },
    { label: 'Past-due invoices', value: String(pastDue), icon: ReceiptText },
    { label: 'Net revenue retention', value: `${sandbox ? (data.retention - 10.4).toFixed(1) : data.retention}%`, icon: TrendingUp },
  ]
  const invoice = overlay && 'id' in overlay ? model.invoices.find(item => item.id === overlay.id) : undefined
  const member = overlay?.kind === 'remove' ? model.members.find(item => item.id === overlay.id) : undefined
  const subscription = overlay?.kind === 'subscription' ? model.subscriptions.find(item => item.id === overlay.id) : undefined

  function update(change: (current: WorkspaceState) => WorkspaceState) {
    setState(current => ({ ...current, [workspace]: change(current[workspace]) }))
  }
  function updateInvoice(id: string, change: (current: Invoice) => Invoice) {
    update(current => ({ ...current, invoices: current.invoices.map(item => item.id === id ? change(item) : item) }))
  }
  function close() { setOverlay(null) }
  function finish(message: string) { close(); setNotice(message) }

  async function viewPdf(item: Invoice) {
    const viewer = window.open('', '_blank')
    if (!viewer) { setNotice('Allow pop-ups to open the invoice PDF.'); return }
    viewer.opener = null
    try {
      const { createInvoicePdf } = await import('./pdf')
      const url = URL.createObjectURL(createInvoicePdf(item))
      viewer.location.replace(url)
      window.setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch {
      viewer.close()
      setNotice('Could not generate the invoice PDF.')
    }
  }
  function invoiceActions(item: Invoice) {
    return {
      onPdf: () => { void viewPdf(item) },
      onRemind: () => {
        updateInvoice(item.id, current => ({ ...current, reminders: current.reminders + 1 }))
        if (overlay?.kind === 'actions') close()
        setNotice(`Reminder recorded for ${item.id}.`)
      },
      onRefund: () => setOverlay({ kind: 'refund', id: item.id }),
    }
  }

  return <div className={`app-shell ${collapsed ? 'collapsed' : ''}`}>
    <aside className="sidebar" aria-label="Workspace navigation">
      <div className="brand"><Brand /><span className="sidebar-label">Ledgerline</span></div>
      <div className="workspace-control" onKeyDown={event => { if (event.key === 'Escape') setWorkspaceMenu(false) }}>
        <button className="workspace-button" aria-label={`Switch workspace, current workspace ${workspace}`} aria-expanded={workspaceMenu} onClick={() => setWorkspaceMenu(!workspaceMenu)}>
          <span className="workspace-icon"><Building2 size={17} /></span><span className="workspace-copy sidebar-label"><strong>{workspace}</strong><small>{sandbox ? 'Test workspace' : 'Billing workspace'}</small></span>
          <ChevronDown className="sidebar-label" size={14} />
        </button>
        {workspaceMenu && <div className="workspace-menu">
          {workspaces.map(item => <button key={item} onClick={() => { setWorkspace(item); setWorkspaceMenu(false); close() }}><Building2 size={15} />{item}{workspace === item && <Check className="ml-auto" size={15} />}</button>)}
        </div>}
      </div>
      <div className="nav-label sidebar-label">Workspace</div>
      <nav>{navigation.map(({ name, icon: Icon }) =>
        <button key={name} title={name} aria-current={view === name ? 'page' : undefined} aria-label={name}
          onClick={() => { setView(name); setWorkspaceMenu(false); close() }}><Icon size={18} /><span className="sidebar-label">{name}</span></button>,
      )}</nav>
      <div className="sidebar-bottom">
        <button className="theme-button" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'} onClick={() => setDark(!dark)}>
          {dark ? <Sun size={17} /> : <Moon size={17} />}<span className="sidebar-label">{dark ? 'Light mode' : 'Dark mode'}</span>
        </button>
        <div className="sidebar-profile"><Avatar name="Olivia Martin" color="violet" /><div className="sidebar-label"><strong>Olivia Martin</strong><small>Workspace owner</small></div></div>
      </div>
    </aside>

    <div className="main-shell">
      <header className="topbar">
        <button className="icon-button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
        </button>
        <div className="breadcrumbs"><span>Billing operations</span><ChevronRight size={13} /><strong>{view}</strong></div>
        <div className="environment"><i />{sandbox ? 'Sandbox' : 'Live workspace'}</div>
      </header>
      <main className="content" id="main-content">
        <div className="page-heading flex flex-wrap items-end justify-between gap-4">
          <div><h1>{view === 'Overview' ? 'Billing overview' : view}</h1><p>{navigation.find(item => item.name === view)!.detail}</p></div>
          {view === 'Overview' && <div className="time-control"><CalendarDays size={16} /><div className="time-buttons" aria-label="Reporting period">
            {periods.map(item => <button key={item} aria-pressed={item === period} onClick={() => setPeriod(item)}>{item}</button>)}
          </div></div>}
        </div>
        {view === 'Overview' && <>
          <div className="kpi-grid">{stats.map(({ label, value, icon: Icon }, index) => <section className="panel kpi" key={label}>
            <div className="kpi-label"><span>{label}</span><Icon size={16} /></div><strong className="kpi-value">{value}</strong>
            <div className="kpi-description"><Trend value={data.changes[index]} down={index === 2} /><span>vs. prior period</span></div>
          </section>)}</div>
          <div className="summary-grid"><RevenueChart key={period} period={period} sandbox={sandbox} /><PlanCard plan={model.plan} used={usedSeats} onChange={() => setOverlay({ kind: 'plan' })} /></div>
        </>}
        {(view === 'Overview' || view === 'Invoices') && <InvoiceTable key={`${view}-${workspace}`} invoices={model.invoices}
          onOpen={item => setOverlay({ kind: 'invoice', id: item.id })} onActions={item => setOverlay({ kind: 'actions', id: item.id })} />}
        {view === 'Subscriptions' && <SubscriptionsView key={workspace} records={model.subscriptions} onOpen={record => setOverlay({ kind: 'subscription', id: record.id })} />}
        {view === 'Team & Seats' && <div className="team-grid">
          <TeamView members={model.members} onInvite={() => setOverlay({ kind: 'invite' })}
            onRole={(id, role) => {
              update(current => ({ ...current, members: current.members.map(item => item.id === id ? { ...item, role } : item) }))
              setNotice('Member role updated.')
            }}
            onRemove={item => setOverlay({ kind: 'remove', id: item.id })} />
          <PlanCard plan={model.plan} used={usedSeats} onChange={() => setOverlay({ kind: 'plan' })} />
        </div>}
        {view === 'Settings' && <div className="team-grid">
          <SettingsView key={workspace} billingEmail={model.billingEmail} reminders={model.reminders} onSave={(billingEmail, reminders) => {
            update(current => ({ ...current, billingEmail, reminders }))
            setNotice('Billing preferences saved.')
          }} />
          <PlanCard plan={model.plan} used={usedSeats} onChange={() => setOverlay({ kind: 'plan' })} />
        </div>}
      </main>
    </div>

    {overlay?.kind === 'invoice' && invoice && <InvoiceDrawer invoice={invoice} onClose={close} {...invoiceActions(invoice)} onCredit={credit => {
      updateInvoice(invoice.id, current => ({ ...current, credits: [...current.credits, credit] }))
      setNotice(`Credit note issued for ${money(credit.amount)}.`)
    }} />}
    {overlay?.kind === 'actions' && invoice && <Dialog title={invoice.id} onClose={close}>
      <p className="muted mb-4 overflow-anywhere">{invoice.company}</p><InvoiceActions invoice={invoice} {...invoiceActions(invoice)} />
    </Dialog>}
    {overlay?.kind === 'refund' && invoice && <Dialog title="Issue refund" onClose={close}>
      <p className="muted">Refund {money(availableCredit(invoice))} for {invoice.id} to the original payment method.</p>
      <div className="dialog-actions"><button className="button" onClick={close}>Cancel</button><button className="button danger" onClick={() => {
        const amount = availableCredit(invoice)
        updateInvoice(invoice.id, current => ({ ...current, refunded: current.refunded + amount }))
        finish(`Refund issued for ${money(amount)}.`)
      }}>Confirm refund</button></div>
    </Dialog>}
    {overlay?.kind === 'plan' && <PlanPicker current={model.plan} used={usedSeats} onClose={close} onSelect={plan => {
      update(current => ({ ...current, plan }))
      finish(`Plan changed to ${plan}.`)
    }} />}
    {overlay?.kind === 'invite' && <InviteDialog members={model.members} hasSeat={usedSeats < limit} onClose={close} onInvite={invited => {
      update(current => ({ ...current, members: [...current.members, invited] }))
      finish('Billing admin invitation created.')
    }} />}
    {member && <Dialog title="Remove member" onClose={close}>
      <p className="muted overflow-anywhere">Remove {member.name} from {workspace} and free their seat.</p>
      <div className="dialog-actions"><button className="button" onClick={close}>Cancel</button><button className="button danger" onClick={() => {
        update(current => ({ ...current, members: current.members.filter(item => item.id !== member.id) }))
        finish('Member removed.')
      }}>Remove member</button></div>
    </Dialog>}
    {subscription && <Dialog title={subscription.id} onClose={close}>
      <p className="muted overflow-anywhere">{subscription.customer.company}</p>
      <dl className="invoice-amounts mt-4">
        <div><dt>Plan</dt><dd>{subscription.tier}</dd></div><div><dt>Status</dt><dd>{subscription.status}</dd></div>
        <div><dt>Monthly charge</dt><dd>{money(subscription.amount)}</dd></div>
        <div><dt>Next renewal</dt><dd>{subscription.status === 'Paused' ? 'Paused' : dateLabel(subscription.renewal)}</dd></div>
      </dl>
      <div className="dialog-actions"><button className="button" onClick={close}>Close</button>
        {subscription.status !== 'Trial' && <button className="button primary" onClick={() => {
          const status = subscription.status === 'Paused' ? 'Active' : 'Paused'
          update(current => ({ ...current, subscriptions: current.subscriptions.map(item => item.id === subscription.id ? { ...item, status } : item) }))
          finish(status === 'Active' ? 'Subscription resumed.' : 'Subscription paused.')
        }}><ArrowDownUp size={15} />{subscription.status === 'Paused' ? 'Resume subscription' : 'Pause subscription'}</button>}
      </div>
    </Dialog>}
    <div className="notice-region" role="status">{notice && <div className="notice"><Check size={16} />{notice}<button className="icon-button" aria-label="Dismiss message" onClick={() => setNotice('')}><X size={15} /></button></div>}</div>
  </div>
}
