import { useState } from 'react'
import { Search, Trash2, UserPlus } from 'lucide-react'
import { Avatar, Dialog, EmptyState } from './components'
import { dateLabel, money, roles, type Invoice, type Member, type Role } from './data'

export function TeamView({ members, onInvite, onRole, onRemove }: {
  members: Member[]; onInvite: () => void; onRole: (id: string, role: Role) => void; onRemove: (member: Member) => void
}) {
  return <section className="panel table-panel">
    <div className="table-heading flex flex-wrap items-center justify-between gap-3">
      <div className="section-heading"><h2>Workspace members</h2><p>Manage access to billing and revenue data.</p></div>
      <button className="button primary" onClick={onInvite}><UserPlus size={16} /> Invite billing admin</button>
    </div>
    <div className="table-scroll" role="region" aria-label="Workspace members" tabIndex={0}>
      <table className="people-table">
        <thead><tr><th scope="col">Member</th><th scope="col">Role</th><th scope="col">Last active</th><th scope="col">Change role</th><th scope="col"><span className="sr-only">Remove</span></th></tr></thead>
        <tbody>{members.map(member => <tr key={member.id}>
          <td><div className="customer-cell"><Avatar name={member.name} color={member.color} /><div className="customer-text"><strong>{member.name}</strong><span>{member.email}</span></div></div></td>
          <td><span className="role-badge">{member.role}</span></td><td className="date-cell">{member.lastActive}</td>
          <td><select className="role-select" aria-label={`Role for ${member.name}`} value={member.role} disabled={member.role === 'Owner'} onChange={event => onRole(member.id, event.target.value as Role)}>
            {roles.filter(role => role !== 'Owner' || member.role === 'Owner').map(role => <option key={role}>{role}</option>)}
          </select></td>
          <td><button className="icon-button" aria-label={`Remove ${member.name}`} disabled={member.role === 'Owner'} onClick={() => onRemove(member)}><Trash2 size={16} /></button></td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>
}

export function InviteDialog({ members, hasSeat, onClose, onInvite }: {
  members: Member[]; hasSeat: boolean; onClose: () => void; onInvite: (member: Member) => void
}) {
  const [error, setError] = useState('')
  return <Dialog title="Invite billing admin" onClose={onClose}>
    <form className="form" onSubmit={event => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      const name = String(data.get('name')).trim()
      const email = String(data.get('email')).trim().toLowerCase()
      if (!name) { setError('Enter a full name.'); return }
      if (members.some(member => member.email.toLowerCase() === email)) { setError('This email already has workspace access or a pending invitation.'); return }
      if (!hasSeat) { setError('All seats are in use. Free a seat or change your plan.'); return }
      onInvite({ id: crypto.randomUUID(), name, email, role: 'Billing admin', lastActive: 'Invitation pending', color: 'violet' })
    }}>
      <label>Full name<input name="name" required maxLength={100} placeholder="Alex Rivera" /></label>
      <label>Work email<input name="email" type="email" required maxLength={254} placeholder="alex@company.com" /></label>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="dialog-actions"><button className="button" type="button" onClick={onClose}>Cancel</button><button className="button primary" type="submit">Create invitation</button></div>
    </form>
  </Dialog>
}

export type Subscription = {
  id: string; customer: Invoice; tier: 'Starter' | 'Growth' | 'Enterprise'
  amount: number; renewal: string; status: 'Active' | 'Trial' | 'Paused'
}

export function subscriptionRecords(invoices: Invoice[]): Subscription[] {
  return invoices.map((invoice, index) => ({
    id: `SUB-${2401 + index}`, customer: invoice,
    tier: invoice.seats > 50 ? 'Enterprise' : invoice.seats > 10 ? 'Growth' : 'Starter',
    amount: invoice.seats * 4900,
    renewal: `2027-01-${String(6 + index).padStart(2, '0')}`,
    status: index % 7 === 3 ? 'Trial' : index % 8 === 6 ? 'Paused' : 'Active',
  }))
}

export function SubscriptionsView({ records, onOpen }: { records: Subscription[]; onOpen: (record: Subscription) => void }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const matching = records.filter(record =>
    (filter === 'All' || record.status === filter) &&
    [record.customer.company, record.customer.email, record.id].some(value => value.toLowerCase().includes(query.trim().toLowerCase())),
  )
  return <section className="panel table-panel">
    <div className="table-heading flex flex-wrap items-center justify-between gap-3">
      <div className="section-heading"><h2>Customer subscriptions</h2><p>View plans, seat counts, and renewal dates.</p></div>
      <label className="search"><Search size={16} /><input aria-label="Search subscriptions" placeholder="Search subscriptions…" value={query} onChange={event => setQuery(event.target.value)} /></label>
    </div>
    <div className="table-controls"><div className="filter-pills" aria-label="Subscription status">{['All', 'Active', 'Trial', 'Paused'].map(status =>
      <button key={status} aria-pressed={filter === status} onClick={() => setFilter(status)}>{status}</button>,
    )}</div></div>
    {matching.length ? <div className="table-scroll" role="region" aria-label="Subscription records" tabIndex={0}>
      <table className="people-table">
        <thead><tr><th scope="col">Customer</th><th scope="col">Plan</th><th scope="col" className="numeric">Monthly charge</th><th scope="col" className="numeric">Seats</th><th scope="col">Status</th><th scope="col">Renews</th></tr></thead>
        <tbody>{matching.map(record => <tr key={record.id} onClick={() => onOpen(record)}>
          <td><div className="customer-cell"><Avatar name={record.customer.company} color={record.customer.color} company /><div className="customer-text"><button className="customer-name" onClick={event => { event.stopPropagation(); onOpen(record) }}>{record.customer.company}</button><span>{record.id}</span></div></div></td>
          <td>{record.tier}</td><td className="numeric amount">{money(record.amount)}</td><td className="numeric">{record.customer.seats}</td>
          <td><span className={`status ${record.status === 'Active' ? 'paid' : record.status === 'Trial' ? 'open' : 'void'}`}><i />{record.status}</span></td>
          <td className="date-cell">{record.status === 'Paused' ? 'Paused' : dateLabel(record.renewal)}</td>
        </tr>)}</tbody>
      </table>
    </div> : <EmptyState title="No matching subscriptions" detail="Change the search or select a different status." />}
    <div className="table-footer">{matching.length} of {records.length} subscriptions</div>
  </section>
}

export function SettingsView({ billingEmail, reminders, onSave }: {
  billingEmail: string; reminders: boolean; onSave: (email: string, reminders: boolean) => void
}) {
  return <section className="panel settings-panel">
    <div className="section-heading"><h2>Billing preferences</h2><p>Manage the billing contact and invoice notifications.</p></div>
    <form className="form mt-5" onSubmit={event => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      onSave(String(data.get('email')).trim(), data.has('reminders'))
    }}>
      <label>Billing email<input name="email" type="email" required defaultValue={billingEmail} /></label>
      <label className="checkbox-field"><input name="reminders" type="checkbox" defaultChecked={reminders} /> Enable automatic payment reminders</label>
      <button className="button primary" type="submit">Save preferences</button>
    </form>
  </section>
}
