import { Activity, ArrowUpRight, ChevronDown, Database, Pause, Play, Table2, Terminal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { catalog, querySeed, type Query, type QueryStatus, type Table } from './data'
import { Badge, Dialog, Empty, PageHeading, SearchField, SqlBlock, matchSearch } from './ui'

export function DataCatalog({ onSelect }: { onSelect: (item: Table) => void }) {
  const [search, setSearch] = useState('')
  const [schema, setSchema] = useState('All schemas')
  const schemas = [...new Set(catalog.map((item) => item.schema))].sort()
  const filtered = catalog.filter((item) => (schema === 'All schemas' || item.schema === schema) &&
    matchSearch(search, [item.name, item.schema, `${item.schema}.${item.name}`, item.owner, item.description, ...item.tags]))

  return <div className="page">
    <PageHeading title="Data Catalog" description="Find warehouse tables and models. Check their owners, schemas, and freshness targets." />
    <section className="panel listing-panel">
      <div className="list-toolbar">
        <SearchField value={search} onChange={setSearch} label="Search catalog" placeholder="Search tables, owners, or tags…" />
        <label className="select-field"><span className="sr-only">Schema</span><select value={schema} onChange={(event) => setSchema(event.target.value)}><option>All schemas</option>{schemas.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={15} /></label>
      </div>
      {filtered.length ? <div className="table-scroll"><table className="data-table catalog-table">
        <thead><tr><th>Table</th><th>Schema</th><th>Owner</th><th>Rows</th><th>Size</th><th>Freshness SLA</th><th>Tags</th><th><span className="sr-only">Inspect</span></th></tr></thead>
        <tbody>{filtered.map((item) => <tr key={item.name} onClick={() => onSelect(item)}>
          <td><button className="row-button" onClick={(event) => { event.stopPropagation(); onSelect(item) }}><span className="entity-icon cyan"><Table2 size={17} /></span><strong>{item.name}</strong></button></td>
          <td><span className="tag mono">{item.schema}</span></td><td>{item.owner}</td><td className="mono">{item.rows}</td><td className="mono">{item.size}</td>
          <td>{item.freshness}</td><td><div className="tags">{item.tags.map((tag) => <span className={`tag${tag === 'PII' ? ' amber' : ''}`} key={tag}>{tag}</span>)}</div></td>
          <td><ArrowUpRight size={16} /></td>
        </tr>)}</tbody>
      </table></div> : <Empty>Change the search or schema filter.</Empty>}
      <div className="table-footer">{filtered.length} of {catalog.length} tables</div>
    </section>
  </div>
}

export function TableInspector({ item, onDismiss }: { item: Table; onDismiss: () => void }) {
  const [tab, setTab] = useState<'schema' | 'sql'>('schema')
  const sql = `SELECT\n  ${item.columns.slice(0, 3).map(([name]) => name).join(',\n  ')}\nFROM ${item.schema}.${item.name}\nLIMIT 100;`

  return <Dialog title={item.name} subtitle={`${item.schema} · ${item.description}`} drawer onDismiss={onDismiss}>
    <div className="dialog-body inspector">
      <div className="inspector-summary">
        <div><span>Owner</span><strong>{item.owner}</strong></div><div><span>Rows</span><strong>{item.rows}</strong></div>
        <div><span>Size</span><strong>{item.size}</strong></div><div><span>Freshness SLA</span><strong>{item.freshness}</strong></div>
      </div>
      <div className="tags">{item.tags.map((tag) => <span className="tag" key={tag}>{tag}</span>)}</div>
      <div className="tabs" aria-label="Table information">
        <button aria-pressed={tab === 'schema'} onClick={() => setTab('schema')}><Database size={15} /> Schema <span>{item.columns.length}</span></button>
        <button aria-pressed={tab === 'sql'} onClick={() => setTab('sql')}><Terminal size={15} /> Sample SQL</button>
      </div>
      {tab === 'schema'
        ? <div className="table-scroll schema-table-wrap"><table className="data-table schema-table"><thead><tr><th>Column</th><th>Type</th><th>Description</th></tr></thead>
          <tbody>{item.columns.map(([name, type, description]) => <tr key={name}><td className="mono cell-primary">{name}</td><td><span className="tag mono">{type}</span></td><td>{description}</td></tr>)}</tbody>
        </table></div>
        : <SqlBlock sql={sql} />}
    </div>
  </Dialog>
}

const queryStatuses: QueryStatus[] = ['Completed', 'Running', 'Failed', 'Queued']
const replayOrder = [0, 4, 2, 6, 5, 3, 1]

export function QueryMonitor({ onSelect }: { onSelect: (query: Query) => void }) {
  const [queries, setQueries] = useState(querySeed)
  const [status, setStatus] = useState('All statuses')
  const [search, setSearch] = useState('')
  const [live, setLive] = useState(true)

  useEffect(() => {
    if (!live) return
    let next = 0
    const timer = window.setInterval(() => {
      const base = querySeed[replayOrder[next]]
      next = (next + 1) % replayOrder.length
      const time = new Date().toISOString().slice(11, 19)
      const query = { ...base, id: `q_${crypto.randomUUID().slice(0, 5)}`, started: time }
      setQueries((current) => [query, ...current].slice(0, 25))
    }, 12000)
    return () => window.clearInterval(timer)
  }, [live])

  const filtered = queries.filter((query) => (status === 'All statuses' || status === query.status) &&
    matchSearch(search, [query.name, query.id, query.user, query.sql, query.tier]))

  return <div className="page">
    <PageHeading title="Query Monitor" description="Inspect warehouse queries, execution time, and data scanned."
      actions={<button className="button" onClick={() => setLive(!live)}>{live ? <Pause size={16} /> : <Play size={16} />}{live ? 'Pause stream' : 'Resume stream'}</button>} />
    <section className="panel listing-panel">
      <div className="list-toolbar">
        <SearchField value={search} onChange={setSearch} label="Search queries" placeholder="Search queries, users, or SQL…" />
        <label className="select-field"><span className="sr-only">Query status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option>All statuses</option>{queryStatuses.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={15} /></label>
        <span className={`stream-status${live ? ' is-live' : ''}`} role="status"><Activity size={15} /> {live ? 'Stream active' : 'Stream paused'}</span>
      </div>
      {filtered.length ? <div className="table-scroll"><table className="data-table query-table">
        <thead><tr><th>Query</th><th>Status</th><th>Execution time</th><th>Bytes scanned</th><th>Warehouse tier</th><th>User</th><th>Started (UTC)</th><th><span className="sr-only">Preview SQL</span></th></tr></thead>
        <tbody>{filtered.map((query) => <tr key={query.id} onClick={() => onSelect(query)}>
          <td><button className="row-button" onClick={(event) => { event.stopPropagation(); onSelect(query) }}>
            <span className="entity-icon"><Terminal size={17} /></span><span><strong>{query.name}</strong><small className="mono">{query.id}</small></span>
          </button></td>
          <td><Badge status={query.status} /></td><td className="mono">{query.duration}</td><td className="mono">{query.scanned}</td><td>{query.tier}</td>
          <td>{query.user}</td><td className="mono">{query.started}</td><td><ArrowUpRight size={16} /></td>
        </tr>)}</tbody>
      </table></div> : <Empty>Change the search or status filter.</Empty>}
      <div className="table-footer">{filtered.length} of {queries.length} recent queries</div>
    </section>
  </div>
}

export function QueryInspector({ query, onDismiss }: { query: Query; onDismiss: () => void }) {
  return <Dialog title={query.name} subtitle={`${query.id} · ${query.user} · ${query.started} UTC`} onDismiss={onDismiss} className="query-dialog">
    <div className="dialog-body inspector">
      <div className="inspector-summary">
        <div><span>Status</span><Badge status={query.status} /></div>
        <div><span>Execution time</span><strong>{query.duration}</strong></div>
        <div><span>Bytes scanned</span><strong>{query.scanned}</strong></div>
        <div><span>Warehouse tier</span><strong>{query.tier}</strong></div>
      </div>
      {query.status === 'Failed' && <p className="form-error">SQL compilation error. Invalid identifier NET_TOTAL.</p>}
      <SqlBlock sql={query.sql} />
    </div>
  </Dialog>
}
