import { ArrowRight, ArrowUpRight, Check, ChevronDown, CircleAlert, CircleDashed, Clock3, Database, GitBranch, LoaderCircle, Play, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { Pipeline, PipelineStatus } from './data'
import { Badge, Dialog, Empty, PageHeading, SearchField, matchSearch } from './ui'

const statuses: PipelineStatus[] = ['Healthy', 'Running', 'Failed', 'Delayed', 'Scheduled']
const schedules = ['Every 15 min', 'Every 30 min', 'Every hour', 'Every 6 hours', 'Daily at 09:00']
const sources = ['PostgreSQL', 'dbt', 'Stripe', 'Segment', 'Amazon S3']

export type PipelineDraft = Pick<Pipeline, 'name' | 'detail' | 'source' | 'target' | 'schedule' | 'owner'>

export function Pipelines({ pipelines, onSelect, onCreate }: {
  pipelines: Pipeline[]; onSelect: (id: string) => void; onCreate: (pipeline: PipelineDraft) => void
}) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('All statuses')
  const [creating, setCreating] = useState(false)
  const filtered = pipelines.filter((pipeline) => (status === 'All statuses' || status === pipeline.status) &&
    matchSearch(search, [pipeline.name, pipeline.detail, pipeline.owner, pipeline.source, pipeline.target]))
  return <div className="page">
    <PageHeading title="Pipelines" description="Track ingestion jobs and inspect individual runs."
      actions={<button className="button primary" onClick={() => setCreating(true)}><Plus size={17} /> New Pipeline</button>} />
    <section className="panel listing-panel">
      <div className="list-toolbar">
        <SearchField value={search} onChange={setSearch} label="Search pipelines" placeholder="Search pipelines…" />
        <label className="select-field"><span className="sr-only">Pipeline status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option>All statuses</option>{statuses.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={15} /></label>
      </div>
      {filtered.length ? <div className="table-scroll"><table className="data-table pipeline-table">
        <thead><tr><th>Pipeline</th><th>Status</th><th>Schedule</th><th>Last run</th><th>Rows processed</th><th>Owner</th><th><span className="sr-only">Inspect</span></th></tr></thead>
        <tbody>{filtered.map((pipeline) => <tr key={pipeline.id} onClick={() => onSelect(pipeline.id)}>
          <td><button className="row-button" onClick={(event) => { event.stopPropagation(); onSelect(pipeline.id) }}>
            <span className="entity-icon"><GitBranch size={17} /></span><span><strong>{pipeline.name}</strong><small>{pipeline.source} <ArrowRight size={11} /> {pipeline.target}</small></span>
          </button></td>
          <td><Badge status={pipeline.status} /></td><td>{pipeline.schedule}</td>
          <td><strong className="cell-primary">{pipeline.duration}</strong><small className="subcell">{pipeline.lastRun}</small></td>
          <td className="mono">{pipeline.rows}</td><td>{pipeline.owner}</td><td><ArrowUpRight size={16} /></td>
        </tr>)}</tbody>
      </table></div> : <Empty>Change the search or status filter.</Empty>}
      <div className="table-footer">{filtered.length} of {pipelines.length} pipelines</div>
    </section>
    {creating && <NewPipeline onDismiss={() => setCreating(false)} onCreate={(draft) => { onCreate(draft); setCreating(false) }} pipelines={pipelines} />}
  </div>
}

function NewPipeline({ onDismiss, onCreate, pipelines }: {
  onDismiss: () => void; onCreate: (pipeline: PipelineDraft) => void; pipelines: Pipeline[]
}) {
  const [error, setError] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name'))
    if (pipelines.some((pipeline) => pipeline.name === name)) {
      setError('A pipeline already uses this name.')
      return
    }
    onCreate({
      name,
      detail: String(form.get('detail')).trim(),
      source: String(form.get('source')),
      target: String(form.get('target')),
      schedule: String(form.get('schedule')),
      owner: String(form.get('owner')).trim(),
    })
  }
  return <Dialog title="New pipeline" subtitle="Set the source, destination, and run schedule." onDismiss={onDismiss}>
    <form className="dialog-body form-grid" onSubmit={submit}>
      <label>Pipeline name<input name="name" required pattern="[a-z][a-z0-9_]*" maxLength={48} placeholder="e.g. orders_ingestion" onChange={() => setError('')} /><small>Use lowercase letters, numbers, and underscores. Start with a letter.</small></label>
      <label>Description<input name="detail" maxLength={100} placeholder="e.g. Orders from the commerce database" /></label>
      <div className="field-grid">
        <label>Source<select name="source">{sources.map((source) => <option key={source}>{source}</option>)}</select></label>
        <label>Destination<input name="target" required pattern="[a-zA-Z_][a-zA-Z0-9_]*\.[a-zA-Z_][a-zA-Z0-9_]*" placeholder="schema.table" /></label>
        <label>Schedule<select name="schedule">{schedules.map((schedule) => <option key={schedule}>{schedule}</option>)}</select></label>
        <label>Owner<input name="owner" required pattern=".*\S.*" maxLength={48} placeholder="e.g. Data Platform" /></label>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-actions"><button type="button" className="button" onClick={onDismiss}>Cancel</button><button className="button primary" type="submit"><Plus size={16} /> Create pipeline</button></div>
    </form>
  </Dialog>
}

type StageState = 'passed' | 'active' | 'failed' | 'waiting'
const stages = [
  { name: 'Extract', done: 'Read source data and confirm the source schema.', duration: '12.4 s' },
  { name: 'Transform', done: 'Cast field types and apply model rules.', duration: '18.9 s' },
  { name: 'Validate', done: 'Check column types, row counts, and required fields.', duration: '6.1 s' },
  { name: 'Load', done: 'Write results to the destination table.', duration: '10.6 s' },
]
const stageIcons = { passed: Check, active: LoaderCircle, failed: CircleAlert, waiting: CircleDashed }

function getStageState(status: PipelineStatus, stage: number, index: number): StageState {
  if (status === 'Scheduled') return 'waiting'
  if (status === 'Failed') return index < 2 ? 'passed' : index === 2 ? 'failed' : 'waiting'
  if (status === 'Running') return index < stage ? 'passed' : index === stage ? 'active' : 'waiting'
  return 'passed'
}

export function RunInspector({ pipeline, stage, onDismiss, onSync }: {
  pipeline: Pipeline; stage: number; onDismiss: () => void; onSync: () => void
}) {
  const [tab, setTab] = useState<'timeline' | 'logs'>('timeline')
  const [confirm, setConfirm] = useState(false)
  const logs = stages.flatMap((item, index) => {
    const state = getStageState(pipeline.status, stage, index)
    if (state === 'waiting') return []
    if (state === 'failed') return [{ level: 'ERROR', message: 'Schema mismatch. Expected column NET_TOTAL in the source model.' }]
    const message = state === 'active' ? `${item.name} started.` : `${item.name} complete. ${item.done}`
    return [{ level: 'INFO', message }]
  })
  return <Dialog title="Run inspector" subtitle={pipeline.name} drawer onDismiss={onDismiss}>
    <div className="dialog-body inspector">
      <div className="inspector-summary">
        <div><Badge status={pipeline.status} />{pipeline.detail && <strong>{pipeline.detail}</strong>}</div>
        <div><span>Last run</span><strong>{pipeline.lastRun}</strong></div>
        <div><span>Duration</span><strong>{pipeline.duration}</strong></div>
        <div><span>Rows processed</span><strong>{pipeline.rows}</strong></div>
      </div>
      <div className="pipeline-flow"><Database size={16} /><span>{pipeline.source}</span><ArrowRight size={15} /><span className="mono">{pipeline.target}</span></div>
      <div className="tabs" aria-label="Run information">
        <button aria-pressed={tab === 'timeline'} onClick={() => setTab('timeline')}><Clock3 size={15} /> Timeline</button>
        <button aria-pressed={tab === 'logs'} onClick={() => setTab('logs')}>Run logs <span>{logs.length}</span></button>
      </div>
      {tab === 'timeline' ? <ol className="timeline">{stages.map((item, index) => {
        const state = getStageState(pipeline.status, stage, index)
        const Icon = stageIcons[state]
        return <li key={item.name} className={state}><span className="stage-icon"><Icon size={15} /></span>
          <div><strong>{item.name}</strong><p>{state === 'failed' ? 'Column NET_TOTAL is missing from the source model.' : item.done}</p></div>
          <span className="stage-duration">{state === 'passed' ? item.duration : state === 'active' ? 'In progress' : state === 'failed' ? 'Failed' : 'Pending'}</span>
        </li>
      })}</ol> : <div className="log-panel">
        {logs.length ? logs.map((log, index) => <p key={index}><span>{String(index + 1).padStart(2, '0')}</span><b className={log.level === 'ERROR' ? 'red' : 'cyan'}>{log.level}</b>{log.message}</p>) : <p>Logs appear after the run starts.</p>}
      </div>}
      <div className="inspector-actions">
        {confirm ? <div className="sync-confirm"><div><strong>Start a sync?</strong><p>This creates a new run for {pipeline.name}.</p></div>
          <button className="button button-small" onClick={() => setConfirm(false)}>Cancel</button>
          <button className="button button-small primary" onClick={() => { onSync(); setConfirm(false); setTab('timeline') }}>Start sync</button>
        </div> : <button className="button primary" disabled={pipeline.status === 'Running'} onClick={() => setConfirm(true)}><Play size={16} /> Trigger Sync</button>}
      </div>
    </div>
  </Dialog>
}
