import { useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react'
import { ArrowDown, ArrowUp, Check, Copy, Search, X } from 'lucide-react'

const tones: Record<string, string> = {
  Healthy: 'green', Completed: 'green', Resolved: 'green', Connected: 'green',
  Running: 'cyan', Investigating: 'amber', Delayed: 'amber', Warning: 'amber',
  Failed: 'red', Critical: 'red', Open: 'red',
  Scheduled: 'neutral', Suspended: 'neutral', Queued: 'neutral',
}

export function Badge({ status }: { status: string }) {
  return <span className={`badge ${tones[status]}`}><i />{status}</span>
}

export function Trend({ children, down = false, neutral = false }: { children: ReactNode; down?: boolean; neutral?: boolean }) {
  const Icon = down ? ArrowDown : ArrowUp
  return <span className={`trend${neutral ? ' trend-neutral' : ''}`}><Icon size={11} strokeWidth={2.5} />{children}</span>
}

export function PageHeading({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) {
  return <div className="page-heading">
    <div><h1>{title}</h1><p>{description}</p></div>
    {actions && <div className="heading-actions">{actions}</div>}
  </div>
}

export function PanelHeading({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return <div className="panel-heading">
    <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
    {actions}
  </div>
}

export function SearchField({ value, onChange, label, placeholder, inputRef }: {
  value: string; onChange: (value: string) => void; label: string; placeholder: string; inputRef?: Ref<HTMLInputElement>
}) {
  return <label className="search-field">
    <Search size={16} />
    <input type="search" aria-label={label} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} ref={inputRef} />
    {value && <button type="button" className="clear-search" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => onChange('')}><X size={14} /></button>}
  </label>
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty"><Search size={25} /><strong>No results found</strong><p>{children}</p></div>
}

export function Dialog({ title, subtitle, children, onDismiss, drawer = false, className = '' }: {
  title: string; subtitle?: string; children: ReactNode; onDismiss: () => void; drawer?: boolean; className?: string
}) {
  const id = useId()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
  }, [])
  return <dialog ref={ref} aria-labelledby={id} className={`dialog ${drawer ? 'drawer' : ''} ${className}`}
    onCancel={(event) => { event.preventDefault(); onDismiss() }}
    onClick={(event) => { if (event.target === event.currentTarget) onDismiss() }}>
    <div className="dialog-inner">
      <div className="dialog-heading">
        <div><h2 id={id}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
        <button className="icon-button" aria-label="Close dialog" onClick={onDismiss}><X size={19} /></button>
      </div>
      {children}
    </div>
  </dialog>
}

export function CopyButton({ value, label = 'Copy', secret = false }: { value: string; label?: string; secret?: boolean }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle')
  useEffect(() => {
    if (status === 'idle') return
    const timer = window.setTimeout(() => setStatus('idle'), 2400)
    return () => window.clearTimeout(timer)
  }, [status, value])

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('copied')
    } catch {
      setStatus('error')
    }
  }

  return <div className="copy-wrap">
    <button className="button button-small" type="button" onClick={copy} aria-label={secret ? 'Copy API key' : label}>
      {status === 'copied' ? <Check size={14} /> : <Copy size={14} />}
      <span aria-live="polite">{status === 'copied' ? 'Copied' : label}</span>
    </button>
    {status === 'error' && <span className="copy-error" role="alert">Clipboard access failed.</span>}
  </div>
}

const sqlKeywords = /\b(SELECT|FROM|WHERE|GROUP BY|ORDER BY|LIMIT|DESC|AS|SUM|COUNT|CURRENT_DATE|DISTINCT|DATE_TRUNC|INTERVAL)\b/g

export function SqlBlock({ sql }: { sql: string }) {
  return <div className="sql-block">
    <div className="sql-heading"><span>SQL</span><CopyButton value={sql} label="Copy SQL" /></div>
    <pre><code>{sql.split('\n').map((line, index) => <span className="sql-line" key={index}><i aria-hidden="true">{index + 1}</i><span>{line.split(sqlKeywords).map((part, word) => word % 2 ? <b key={word}>{part}</b> : part)}</span>{'\n'}</span>)}</code></pre>
  </div>
}

export function matchSearch(query: string, values: string[]) {
  const searchable = values.join(' ').toLowerCase()
  return query.trim().toLowerCase().split(/\s+/).every((word) => searchable.includes(word))
}

export function useSavedState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    const saved = localStorage.getItem(key)
    return saved === null ? initial : JSON.parse(saved) as T
  })
  useEffect(() => { localStorage.setItem(key, JSON.stringify(value)) }, [key, value])
  return [value, setValue] as const
}
