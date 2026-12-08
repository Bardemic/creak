import { useState } from 'react'
import { Bell, ChevronDown, FileText, MoreHorizontal, RotateCcw, Search } from 'lucide-react'
import { Avatar, Dialog, EmptyState, Pagination, StatusBadge } from './components'
import { availableCredit, dateLabel, invoiceTotals, money, statuses, type Invoice } from './data'

export const canRemind = (invoice: Invoice) => invoice.status === 'Open' || invoice.status === 'Past Due'
export const canRefund = (invoice: Invoice) => invoice.status === 'Paid' && availableCredit(invoice) > 0
const filters = ['All', ...statuses] as const
const pageSize = 8

export function InvoiceTable({ invoices, onOpen, onActions }: {
  invoices: Invoice[]; onOpen: (invoice: Invoice) => void; onActions: (invoice: Invoice) => void
}) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<typeof filters[number]>('All')
  const [sort, setSort] = useState<'latest' | 'earliest'>('latest')
  const [page, setPage] = useState(1)
  const query = search.trim().toLowerCase()
  const matching = invoices.filter(invoice =>
    (status === 'All' || invoice.status === status) &&
    [invoice.id, invoice.company, invoice.email].some(value => value.toLowerCase().includes(query)),
  )
  if (sort === 'earliest') matching.reverse()
  const shown = matching.slice((page - 1) * pageSize, page * pageSize)

  return <section className="panel table-panel" aria-labelledby="invoice-title">
    <div className="table-heading flex flex-wrap items-center justify-between gap-3">
      <div className="section-heading"><div className="flex items-center gap-2"><h2 id="invoice-title">Invoices &amp; billing</h2><span className="count-badge">{invoices.length}</span></div><p>View invoice activity and manage payments.</p></div>
      <label className="search"><Search size={16} /><input aria-label="Search invoices" placeholder="Search invoices…" value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} /></label>
    </div>
    <div className="table-controls flex flex-wrap items-center justify-between gap-3">
      <div className="filter-pills" aria-label="Invoice status">{filters.map(filter =>
        <button key={filter} aria-pressed={status === filter} onClick={() => { setStatus(filter); setPage(1) }}>{filter}</button>,
      )}</div>
      <label className="sort-control"><select aria-label="Sort invoices" value={sort} onChange={event => { setSort(event.target.value === 'latest' ? 'latest' : 'earliest'); setPage(1) }}><option value="latest">Newest first</option><option value="earliest">Oldest first</option></select><ChevronDown size={13} /></label>
    </div>
    {shown.length > 0 ? <div className="table-scroll" role="region" aria-label="Invoice records" tabIndex={0}>
      <table className="invoice-table">
        <colgroup><col className="company-col" /><col className="id-col" /><col className="amount-col" /><col className="seat-col" /><col className="status-col" /><col className="date-col" /><col className="actions-col" /></colgroup>
        <thead><tr><th scope="col">Customer</th><th scope="col">Invoice</th><th scope="col" className="numeric">Amount</th><th scope="col" className="numeric">Seats</th><th scope="col">Status</th><th scope="col">Due date</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{shown.map(invoice =>
          <tr key={invoice.id} onClick={() => onOpen(invoice)}>
            <td><div className="customer-cell"><Avatar name={invoice.company} color={invoice.color} company /><div className="customer-text"><button className="customer-name" onClick={event => { event.stopPropagation(); onOpen(invoice) }}>{invoice.company}</button><span>{invoice.email}</span></div></div></td>
            <td className="invoice-id">{invoice.id}</td><td className="numeric amount">{money(invoice.amount)}</td><td className="numeric muted">{invoice.seats}</td>
            <td><StatusBadge status={invoice.status} /></td><td className="date-cell">{dateLabel(invoice.due)}</td>
            <td><button className="icon-button row-menu" aria-label={`Actions for ${invoice.id}`} onClick={event => { event.stopPropagation(); onActions(invoice) }}><MoreHorizontal size={18} /></button></td>
          </tr>,
        )}</tbody>
      </table>
    </div> : <EmptyState title="No matching invoices" detail="Change the search or select a different status." />}
    <Pagination count={matching.length} page={page} size={pageSize} onPage={setPage} />
  </section>
}

export function InvoiceActions({ invoice, onPdf, onRemind, onRefund }: { invoice: Invoice; onPdf: () => void; onRemind: () => void; onRefund: () => void }) {
  return <div className="flex flex-wrap gap-2">
    <button className="button" onClick={onPdf}><FileText size={15} /> View PDF</button>
    <button className="button" disabled={!canRemind(invoice)} onClick={onRemind}><Bell size={15} /> Send reminder</button>
    <button className="button" disabled={!canRefund(invoice)} onClick={onRefund}><RotateCcw size={15} /> Issue refund</button>
  </div>
}

export function InvoiceDrawer({ invoice, onClose, onCredit, onPdf, onRemind, onRefund }: {
  invoice: Invoice; onClose: () => void; onCredit: (credit: Invoice['credits'][number]) => void
  onPdf: () => void; onRemind: () => void; onRefund: () => void
}) {
  const [creditOpen, setCreditOpen] = useState(false)
  const { subtotal, base, extra, tax } = invoiceTotals(invoice)
  const remaining = availableCredit(invoice)
  return <Dialog title={invoice.id} onClose={onClose} drawer>
    <div className="invoice-overview"><Avatar name={invoice.company} color={invoice.color} company /><div><h3>{invoice.company}</h3><p>Due {dateLabel(invoice.due)}</p></div><StatusBadge status={invoice.status} /></div>
    <InvoiceActions invoice={invoice} onPdf={onPdf} onRemind={onRemind} onRefund={onRefund} />
    {invoice.reminders > 0 && <p className="muted mt-3">Reminders recorded: {invoice.reminders}</p>}
    <section className="drawer-section"><h3>Billing contact</h3><p>{invoice.company}</p><a href={`mailto:${invoice.email}`}>{invoice.email}</a></section>
    <section className="drawer-section"><h3>Line items</h3>
      <dl className="invoice-amounts">
        <div><dt>Subscription access · {invoice.seats} {invoice.seats === 1 ? 'seat' : 'seats'}</dt><dd>{money(base)}</dd></div>
        <div><dt>Support &amp; billing services</dt><dd>{money(extra)}</dd></div>
        <div><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div>
        <div><dt>Sales tax (8%)</dt><dd>{money(tax)}</dd></div>
        <div className="invoice-total"><dt>Invoice total</dt><dd>{money(invoice.amount)}</dd></div>
        {invoice.refunded > 0 && <div><dt>Refund issued</dt><dd>{money(invoice.refunded)}</dd></div>}
      </dl>
    </section>
    <section className="drawer-section">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3>Credit notes</h3>
        {invoice.status !== 'Void' && remaining > 0 && <button className="button small" aria-expanded={creditOpen} onClick={() => setCreditOpen(!creditOpen)}>{creditOpen ? 'Close form' : 'Issue credit note'}</button>}
      </div>
      {invoice.credits.length === 0 && !creditOpen && <p className="muted">No credit notes for this invoice.</p>}
      {invoice.credits.map((credit, index) => <div className="credit-entry" key={index}><strong>{money(credit.amount)} · {credit.reason}</strong>{credit.note && <p>{credit.note}</p>}</div>)}
      {creditOpen && <form className="form mt-4" onSubmit={event => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        const amount = Math.round(Number(form.get('amount')) * 100)
        if (amount < 1 || amount > remaining) return
        onCredit({ amount, reason: String(form.get('reason')), note: String(form.get('note')).trim() })
        setCreditOpen(false)
      }}>
        <label>Amount (USD)<input name="amount" type="number" min="0.01" max={remaining / 100} step="0.01" required /><small>Available credit {money(remaining)}</small></label>
        <label>Reason<select name="reason" defaultValue="" required><option value="" disabled>Select a reason</option><option>Billing adjustment</option><option>Service credit</option><option>Duplicate charge</option><option>Other</option></select></label>
        <label>Note<textarea name="note" rows={3} placeholder="Add an internal note" maxLength={500} /></label>
        <button className="button primary" type="submit">Submit credit note</button>
      </form>}
    </section>
  </Dialog>
}
