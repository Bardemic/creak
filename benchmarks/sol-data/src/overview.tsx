import { ArrowRight, ArrowUpRight, CalendarDays, ChevronDown, CircleAlert, Clock3, Coins, GitBranch, RefreshCw, Server, Terminal, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { QueryChart, Sparkline } from './charts'
import { incidents, ranges, type Range, type Warehouse } from './data'
import { Badge, PageHeading, PanelHeading, Trend } from './ui'

const metrics = [
  { label: 'Warehouse Credits', key: 'credits', icon: Coins, color: 'violet', points: [33, 49, 42, 47, 65, 54, 72, 63, 89] },
  { label: 'Queries / 24h', key: 'queries', icon: Terminal, color: 'cyan', points: [24, 38, 32, 54, 46, 70, 62, 79, 72] },
  { label: 'Pipeline SLA', key: 'sla', icon: GitBranch, color: 'green', points: [40, 48, 45, 63, 58, 57, 73, 66, 88] },
  { label: 'Data Freshness', key: 'freshness', icon: Clock3, color: 'amber', points: [80, 66, 74, 56, 62, 48, 53, 34, 31] },
] as const

export function Utilization({ value }: { value: number }) {
  return <div className="meter" role="meter" aria-label="Compute utilization" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}><i style={{ width: `${value}%` }} /></div>
}

export function Overview({ warehouses, onWarehouse, onPipelines, onIncident }: {
  warehouses: Warehouse[]; onWarehouse: () => void; onPipelines: () => void; onIncident: (id: string) => void
}) {
  const [range, setRange] = useState<Range>('7 days')
  const [refreshed, setRefreshed] = useState('10:42 UTC')
  const values = ranges[range]
  const running = warehouses.filter((warehouse) => warehouse.status === 'Running').length

  return <div className="page">
    <PageHeading title="Overview" description="Monitor warehouse activity, pipeline health, and data quality."
      actions={<>
        <label className="range-control">
          <CalendarDays size={15} />
          <span>{range}</span>
          <ChevronDown size={14} />
          <select aria-label="Time range" value={range} onChange={(event) => setRange(event.target.value as Range)}>
            {Object.keys(ranges).map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <button className="button button-refresh" onClick={() => setRefreshed(`${new Date().toISOString().slice(11, 19)} UTC`)}><RefreshCw size={15} /><span>Refresh</span></button>
      </>}
    />

    <div className="section-meta">
      <span><CalendarDays size={13} />{values.date}</span>
      <span className="snapshot-time" role="status"><i />Updated {refreshed}</span>
    </div>

    <div className="metrics">
      {metrics.map(({ label, key, icon: Icon, color, points }, index) => <section className="panel metric" key={key}>
        <div className="metric-label"><span className={`metric-icon ${color}`}><Icon size={16} strokeWidth={1.75} /></span><h2>{label}</h2></div>
        <strong className="metric-number">{values[key]}</strong>
        <div className="metric-footer"><Trend down={key === 'freshness'} neutral={key === 'credits'}>{values.changes[index]}</Trend><span>vs prior period</span></div>
        <Sparkline points={[...points]} color={`--spark-${color}`} />
      </section>)}
    </div>

    <div className="overview-grid">
      <section className="panel activity-panel">
        <PanelHeading title="Query performance" description="Query volume and execution latency" />
        <QueryChart key={range} range={range} />
      </section>
      <section className="panel warehouses-panel">
        <PanelHeading title="Warehouses" description={`${running} of ${warehouses.length} clusters running`}
          actions={<button className="text-button" onClick={onWarehouse}>View all <ArrowUpRight size={14} /></button>} />
        <div className="warehouse-list">
          {warehouses.map((warehouse) => <button className="warehouse-item" key={warehouse.name} onClick={onWarehouse} aria-label={`View ${warehouse.name} connection`}>
            <span className={`warehouse-icon ${warehouse.status === 'Suspended' ? 'idle' : ''}`}><Server size={16} /></span>
            <span className="warehouse-info">
              <span className="warehouse-name"><strong>{warehouse.name}</strong><Badge status={warehouse.status} /></span>
              <span className="warehouse-meta"><span>{warehouse.tier}</span><span>{warehouse.usage}</span></span>
              <Utilization value={warehouse.utilization} />
            </span>
          </button>)}
        </div>
      </section>
    </div>

    <section className="panel incidents-panel">
      <PanelHeading title="Recent data quality incidents" description="Schema, freshness, and validation checks"
        actions={<button className="text-button" onClick={onPipelines}>View pipelines <ArrowRight size={15} /></button>} />
      <div className="table-scroll">
        <table className="data-table incidents-table">
          <thead><tr><th>Incident</th><th>Affected table</th><th>Severity</th><th>Detected</th><th>Status</th><th><span className="sr-only">Open</span></th></tr></thead>
          <tbody>{incidents.map((incident) => {
            const Icon = incident.severity === 'Critical' ? CircleAlert : TriangleAlert
            return <tr key={incident.title} onClick={() => onIncident(incident.pipeline)}>
              <td><button className="row-button" onClick={(event) => { event.stopPropagation(); onIncident(incident.pipeline) }}>
                <span className={`incident-icon ${incident.severity === 'Critical' ? 'red' : 'amber'}`}><Icon size={16} /></span>
                <span><strong>{incident.title}</strong><small>{incident.check}</small></span>
              </button></td>
              <td className="mono">{incident.table}</td><td><Badge status={incident.severity} /></td><td>{incident.time}</td>
              <td><Badge status={incident.status} /></td><td><ArrowUpRight size={15} /></td>
            </tr>
          })}</tbody>
        </table>
      </div>
    </section>
    <div className="overview-footer">Reporting in UTC</div>
  </div>
}
