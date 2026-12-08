import { Bell, Check, KeyRound, Monitor, Moon, Pencil, RotateCw, Server, Sun } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { Warehouse } from './data'
import { Utilization } from './overview'
import { Badge, CopyButton, Dialog, PageHeading, PanelHeading, useSavedState } from './ui'

export type Theme = 'dark' | 'light'
export type SettingsTab = 'Connections' | 'Alert thresholds' | 'API keys' | 'Preferences'

const tabs = [
  { label: 'Connections', icon: Server },
  { label: 'Alert thresholds', icon: Bell },
  { label: 'API keys', icon: KeyRound },
  { label: 'Preferences', icon: Monitor },
] as const
const tiers = ['X-Small', 'Small', 'Medium', 'Large', 'X-Large']
const regions = ['US East (N. Virginia)', 'US West (Oregon)', 'EU (Frankfurt)']
const alerts = [
  { key: 'latency', label: 'P95 query latency', description: 'Alert when P95 latency exceeds this limit.', unit: 'seconds', min: 1, max: 300 },
  { key: 'freshness', label: 'Data freshness', description: 'Alert when a table receives no update within this time.', unit: 'minutes', min: 1, max: 1440 },
  { key: 'sla', label: 'Pipeline SLA', description: 'Alert when successful on-time runs fall below this value.', unit: '%', min: 1, max: 100 },
] as const

export function Settings({ tab, onTab, warehouses, onWarehouse, theme, onTheme, notifications, onNotifications }: {
  tab: SettingsTab; onTab: (tab: SettingsTab) => void; warehouses: Warehouse[]; onWarehouse: (warehouse: Warehouse) => void
  theme: Theme; onTheme: (theme: Theme) => void; notifications: boolean; onNotifications: (show: boolean) => void
}) {
  const [editing, setEditing] = useState<Warehouse | null>(null)
  const [thresholds, setThresholds] = useSavedState('stratadata.thresholds', { latency: 3, freshness: 30, sla: 99 })
  const [saved, setSaved] = useState(false)
  const [apiKey, setApiKey] = useSavedState('stratadata.key', { value: 'sd_demo_bfa874ce1939485192932f94', created: 'May 19, 2025' })
  const [regenerating, setRegenerating] = useState(false)

  function saveAlerts(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setThresholds({ latency: Number(data.get('latency')), freshness: Number(data.get('freshness')), sla: Number(data.get('sla')) })
    setSaved(true)
  }

  return <div className="page settings-page">
    <PageHeading title="Settings" description="Manage warehouse connections, alert thresholds, and workspace preferences." />
    <div className="tabs settings-tabs" aria-label="Settings sections">{tabs.map(({ label, icon: Icon }) => <button key={label} aria-pressed={tab === label} onClick={() => { onTab(label); setSaved(false) }}><Icon size={16} />{label}</button>)}</div>
    {tab === 'Connections' && <section className="panel settings-panel">
      <PanelHeading title="Warehouse connections" description="Compute clusters linked to the Production workspace." />
      <div className="settings-list">{warehouses.map((warehouse) => <div className="setting-row connection-row" key={warehouse.name}>
        <span className="entity-icon"><Server size={18} /></span>
        <div className="setting-copy"><strong>{warehouse.name}</strong><p>{warehouse.provider} · {warehouse.region} · {warehouse.tier}</p></div>
        <div className="connection-meter"><span>{warehouse.utilization}% utilization</span><Utilization value={warehouse.utilization} /></div>
        <Badge status={warehouse.status} />
        <button className="button button-small" onClick={() => setEditing(warehouse)} aria-label={`Edit ${warehouse.name}`}><Pencil size={14} /> Edit</button>
      </div>)}</div>
    </section>}
    {tab === 'Alert thresholds' && <section className="panel settings-panel">
      <PanelHeading title="Alert thresholds" description="Set the limits used by warehouse and pipeline alerts." />
      <form onSubmit={saveAlerts} onChange={() => setSaved(false)}>
        <div className="settings-list">{alerts.map((alert) => <label className="setting-row" key={alert.key}>
          <span className="setting-copy"><strong>{alert.label}</strong><span>{alert.description}</span></span>
          <span className="unit-input"><input name={alert.key} type="number" min={alert.min} max={alert.max} defaultValue={thresholds[alert.key]} required /><span>{alert.unit}</span></span>
        </label>)}</div>
        <div className="settings-actions"><span role="status">{saved && <><Check size={16} /> Changes saved</>}</span><button className="button primary" type="submit">Save thresholds</button></div>
      </form>
    </section>}
    {tab === 'API keys' && <section className="panel settings-panel">
      <PanelHeading title="API keys" description="Manage the demo key for this workspace." />
      <div className="settings-list"><div className="setting-row key-row">
        <span className="entity-icon"><KeyRound size={18} /></span>
        <div className="setting-copy"><strong>Workspace key</strong><p>Created {apiKey.created}</p><code>sd_demo_••••••••{apiKey.value.slice(-6)}</code></div>
        <CopyButton key={apiKey.value} value={apiKey.value} secret />
        <button className="button button-small" onClick={() => setRegenerating(true)}><RotateCw size={14} /> Regenerate</button>
      </div></div>
    </section>}
    {tab === 'Preferences' && <section className="panel settings-panel">
      <PanelHeading title="Preferences" description="Change the display and alert settings for this browser." />
      <div className="settings-list">
        <div className="setting-row"><div className="setting-copy"><strong>Appearance</strong><p>Choose a dashboard theme.</p></div>
          <div className="segmented" aria-label="Appearance"><button aria-pressed={theme === 'light'} onClick={() => onTheme('light')}><Sun size={15} /> Light</button><button aria-pressed={theme === 'dark'} onClick={() => onTheme('dark')}><Moon size={15} /> Dark</button></div>
        </div>
        <div className="setting-row"><div className="setting-copy"><strong>Incident alerts</strong><p>Show unread data quality incidents in the header.</p></div>
          <button type="button" className="switch" role="switch" aria-label="Incident alerts" aria-checked={notifications} onClick={() => onNotifications(!notifications)}><span /></button>
        </div>
      </div>
    </section>}
    {editing && <Dialog title="Edit connection" subtitle={editing.name} onDismiss={() => setEditing(null)}>
      <form className="dialog-body form-grid" onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        onWarehouse({ ...editing, tier: String(form.get('tier')), region: String(form.get('region')) })
        setEditing(null)
      }}>
        <label>Warehouse tier<select name="tier" defaultValue={editing.tier}>{tiers.map((tier) => <option key={tier}>{tier}</option>)}</select></label>
        <label>Region<select name="region" defaultValue={editing.region}>{regions.map((region) => <option key={region}>{region}</option>)}</select></label>
        <div className="dialog-actions"><button className="button" type="button" onClick={() => setEditing(null)}>Cancel</button><button className="button primary" type="submit">Save connection</button></div>
      </form>
    </Dialog>}
    {regenerating && <Dialog title="Regenerate workspace key?" subtitle="This replaces the current demo key." onDismiss={() => setRegenerating(false)}>
      <div className="dialog-body"><div className="dialog-actions">
        <button className="button" onClick={() => setRegenerating(false)}>Cancel</button>
        <button className="button primary" onClick={() => {
          setApiKey({ value: `sd_demo_${crypto.randomUUID().replaceAll('-', '')}`, created: new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date()) })
          setRegenerating(false)
        }}>Regenerate key</button>
      </div></div>
    </Dialog>}
  </div>
}
