import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUpRight, Building2, Check, ChevronLeft, ChevronRight, CreditCard, Layers3, X } from 'lucide-react'
import { dateLabel, metrics, money, plans, type Period, type Plan, type Status } from './data'

export function Brand() {
  return <svg className="brand-mark" viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <rect width="36" height="36" rx="10" fill="#4946e8" />
    <path d="M11 10v13.5a2 2 0 0 0 2 2h12M17 10v8a2 2 0 0 0 2 2h6M23 10v4.5h4" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
}

const logoPaths: Record<string, string> = {
  violet: 'm4 17 6-11 2.5 6L19 8l-4 10H7Z',
  blue: 'M12 3v18M3 12h18M6 6l12 12M18 6 6 18',
  rose: 'm4 17 4-9 4 7 4-7 4 9',
  amber: 'M5 14a7 7 0 0 1 14 0H5Zm2 4h10M12 3v2M4 7l2 2m14-2-2 2',
  teal: 'M4 15c2-6 4-6 6 0s4 6 6 0 3-6 4-6M4 9c2-6 4-6 6 0',
}
export function Avatar({ name, color, company = false }: { name: string; color: string; company?: boolean }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join('').toUpperCase()
  return <span className={`avatar ${color}`} aria-hidden="true">
    {company ? <svg viewBox="0 0 24 24" fill="none"><path d={logoPaths[color]} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg> : initials}
  </span>
}

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`status ${status.toLowerCase().replace(' ', '-')}`}><i />{status}</span>
}

export function Dialog({ title, children, onClose, drawer = false }: {
  title: string; children: ReactNode; onClose: () => void; drawer?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-labelledby={titleId} className={drawer ? 'drawer' : 'modal'}
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="dialog-content">
      <header className="dialog-heading"><h2 id={titleId}>{title}</h2><button className="icon-button" aria-label="Close" onClick={onClose}><X size={18} /></button></header>
      <div className="dialog-body">{children}</div>
    </section>
  </dialog>
}

export function Trend({ value, down = false }: { value: string; down?: boolean }) {
  return <span className="trend">{down ? <ArrowDown size={13} /> : <ArrowUpRight size={13} />}{value}</span>
}

export function RevenueChart({ period, sandbox }: { period: Period; sandbox: boolean }) {
  const chartId = useId()
  const [hover, setHover] = useState<number | null>(null)
  const data = metrics[period]
  const values = data.values.map((value, index) => index === data.values.length - 1 ? data.mrr / 100000 : value)
  const scale = sandbox ? 0.045 : 1
  const points = values.map((value, index) => ({ x: 54 + index * 660 / (values.length - 1), y: 15 + (160 - value) * 1.45 }))
  const line = points.map(point => `${point.x},${point.y}`).join(' ')
  return <section className="panel revenue-panel" aria-labelledby="revenue-title">
    <div className="section-heading flex items-start justify-between gap-3">
      <div><h2 id="revenue-title">Revenue trend</h2><p>Net monthly recurring revenue</p></div>
      <span className="chart-key"><i /> Net MRR</span>
    </div>
    <svg viewBox="0 0 735 174" className="chart" role="img" aria-label={`Net MRR over ${period}: ${money(Math.round(values[0] * 100000 * scale))} to ${money(Math.round(data.mrr * scale))}`} onPointerLeave={() => setHover(null)}>
      <defs><linearGradient id={chartId} x2="0" y2="1"><stop stopColor="#625cf5" stopOpacity=".24" /><stop offset="1" stopColor="#625cf5" stopOpacity=".02" /></linearGradient></defs>
      {[160, 140, 120, 100, 80].map(value => {
        const y = 15 + (160 - value) * 1.45
        return <g key={value}><line x1="54" x2="714" y1={y} y2={y} className="chart-grid" /><text x="0" y={y + 4} className="chart-label">${Number((value * scale).toFixed(1))}k</text></g>
      })}
      <polygon points={`54,131 ${line} 714,131`} fill={`url(#${chartId})`} />
      <polyline points={line} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {data.days.map((day, index) => <text key={day} x={54 + index * 660 / (data.days.length - 1)} y="157" textAnchor={index === 0 ? 'start' : index === data.days.length - 1 ? 'end' : 'middle'} className="chart-label">{day}</text>)}
      {points.map(({ x }, index) => <rect key={index} x={x - 330 / (points.length - 1)} y="0" width={660 / (points.length - 1)} height="134" fill="transparent" onPointerEnter={() => setHover(index)} />)}
      {hover !== null && <g pointerEvents="none">
        <line x1={points[hover].x} x2={points[hover].x} y1={points[hover].y} y2="131" stroke="var(--accent)" strokeDasharray="3 4" />
        <circle cx={points[hover].x} cy={points[hover].y} r="4" fill="var(--accent)" />
        <rect x={Math.min(points[hover].x + 8, 620)} y={Math.max(points[hover].y - 28, 0)} width="94" height="26" rx="5" fill="var(--tooltip)" />
        <text x={Math.min(points[hover].x + 55, 667)} y={Math.max(points[hover].y - 28, 0) + 17} textAnchor="middle" fill="white" fontSize="11">{money(Math.round(values[hover] * 100000 * scale))}</text>
      </g>}
    </svg>
  </section>
}

export function PlanCard({ plan, used, onChange }: { plan: Plan; used: number; onChange: () => void }) {
  const tier = plans.find(item => item.name === plan)!
  return <section className="panel plan-panel" aria-labelledby="plan-title">
    <div className="section-heading flex items-start justify-between gap-3">
      <div className="flex items-center gap-3"><span className="plan-icon"><Layers3 size={17} /></span><div><h2 id="plan-title">Plan &amp; usage</h2><p>{tier.name} plan</p></div></div>
      <button className="button small" onClick={onChange}>Change plan</button>
    </div>
    <div className="usage">
      <div className="flex items-center justify-between gap-3"><strong>Seats used</strong><span><b>{used}</b> / {tier.seats}</span></div>
      <progress max={tier.seats} value={used} aria-label="Seats used">{used} of {tier.seats}</progress>
    </div>
    <div className="payment-line">
      <span className="visa" aria-hidden="true">VISA</span>
      <div><strong>Visa ending in 4242</strong><span>Renews {dateLabel('2027-01-06')}</span></div>
      <CreditCard className="payment-icon" size={15} aria-hidden="true" />
    </div>
  </section>
}

export function PlanPicker({ current, used, onSelect, onClose }: { current: Plan; used: number; onSelect: (plan: Plan) => void; onClose: () => void }) {
  const [selected, setSelected] = useState(current)
  return <Dialog title="Change plan" onClose={onClose}>
    <p className="muted mb-4">Compare monthly plans. Your workspace uses {used} seats.</p>
    <div className="tier-list">
      {plans.map(tier => <label className={`tier ${selected === tier.name ? 'selected' : ''}`} key={tier.name}>
        <input type="radio" name="plan" value={tier.name} checked={selected === tier.name} disabled={used > tier.seats} onChange={() => setSelected(tier.name)} />
        <div><strong>{tier.name}</strong>{tier.name === current && <span className="role-badge">Current</span>}
          <ul>{tier.features.map(feature => <li key={feature}><Check size={12} />{feature}</li>)}</ul>
          {used > tier.seats && <p className="field-error">This plan allows up to {tier.seats} seats.</p>}
        </div>
        <span className="tier-price">{money(tier.price)}<small> / mo</small></span>
      </label>)}
    </div>
    <div className="dialog-actions"><button className="button" onClick={onClose}>Cancel</button><button className="button primary" disabled={selected === current} onClick={() => onSelect(selected)}>Confirm plan</button></div>
  </Dialog>
}

export function Pagination({ page, size, count, onPage }: { page: number; size: number; count: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(count / size))
  return <footer className="table-footer">
    <span>{count ? `Showing ${(page - 1) * size + 1}–${Math.min(page * size, count)} of ${count} invoices` : '0 invoices'}</span>
    <div className="flex items-center gap-2">
      <button className="icon-button bordered" aria-label="Previous page" disabled={page === 1} onClick={() => onPage(page - 1)}><ChevronLeft size={16} /></button>
      <span className="page-count">{page} / {pages}</span>
      <button className="icon-button bordered" aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)}><ChevronRight size={16} /></button>
    </div>
  </footer>
}

export function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="empty"><Building2 size={23} /><strong>{title}</strong><p>{detail}</p></div>
}
