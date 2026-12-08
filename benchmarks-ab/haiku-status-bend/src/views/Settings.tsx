import { useId, useState } from 'react';
import { useAppStore } from '../state/AppStore';
import { Button, Card, CopyButton, SEVERITY_LABELS, Switch } from '../components/ui';
import { relativeTime } from '../lib/clock';
import type { Channel, EscalationId, Role, Severity } from '../types';

const CHANNELS: Channel[] = ['Email', 'Slack', 'SMS', 'PagerDuty'];
const SEVERITIES: Severity[] = ['critical', 'major', 'minor'];
const ROLES: Role[] = ['Owner', 'Admin', 'Editor', 'Viewer'];

const ESCALATIONS: { id: EscalationId; label: string; description: string }[] = [
  { id: 'fast', label: 'Fast: 5 minutes', description: 'Page the secondary on-call after 5 minutes without acknowledgement.' },
  { id: 'standard', label: 'Standard: 15 minutes', description: 'Page the primary on-call, then the secondary after 15 minutes.' },
  { id: 'business', label: 'Business hours: 30 minutes', description: 'Notify the team channel only during working hours.' },
];

export function Settings() {
  const { data, dispatch } = useAppStore();
  const escalation = ESCALATIONS.find((e) => e.id === data.escalation) ?? ESCALATIONS[1];
  const escalationId = useId();

  return (
    <div className="view">
      <header className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Changes apply to new alerts right away.</p>
        </div>
      </header>

      <div className="settings-grid">
        <Card title="Alert routing" className="settings-card settings-wide">
          <p className="muted">Choose which channels receive alerts for each incident severity.</p>
          <div className="table-wrap table-compact">
            <table className="table routing-table">
              <caption className="sr-only">Alert channels by severity</caption>
              <thead>
                <tr>
                  <th scope="col">Channel</th>
                  {SEVERITIES.map((s) => (
                    <th scope="col" key={s} className="center">{SEVERITY_LABELS[s]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {CHANNELS.map((channel) => (
                  <tr key={channel}>
                    <th scope="row">{channel}</th>
                    {SEVERITIES.map((severity) => (
                      <td key={severity} className="center" data-label={SEVERITY_LABELS[severity]}>
                        <label className="check-hit">
                          <input
                            type="checkbox"
                            className="check-input"
                            aria-label={`${channel} alerts for ${SEVERITY_LABELS[severity]} incidents`}
                            checked={data.routing[channel][severity]}
                            onChange={(e) =>
                              dispatch({ type: 'routing/set', channel, severity, value: e.target.checked })
                            }
                          />
                        </label>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="switch-stack">
            <Switch
              label="Create incidents automatically"
              description="Open an incident when a monitor goes down for two checks in a row."
              checked={data.autoIncidents}
              onChange={(value) => dispatch({ type: 'settings/setFlag', key: 'autoIncidents', value })}
            />
            <Switch
              label="Quiet hours"
              description="Hold minor alerts between 22:00 and 07:00 local time."
              checked={data.quietHours}
              onChange={(value) => dispatch({ type: 'settings/setFlag', key: 'quietHours', value })}
            />
          </div>
        </Card>

        <Card title="Webhook" className="settings-card">
          <div className="form">
            <div className="form-field">
              <label htmlFor="webhook-url" className="field-label">Endpoint URL</label>
              <div className="input-group">
                <input id="webhook-url" className="input mono" readOnly value={data.webhookUrl} />
                <CopyButton value={data.webhookUrl} label="webhook URL" />
              </div>
            </div>
            <SecretField />
            <p className="field-hint">Verify the signature header on every request before you trust the payload.</p>
          </div>
        </Card>

        <Card title="Escalation policy" className="settings-card">
          <div className="form">
            <div className="form-field">
              <label htmlFor={escalationId} className="field-label">Policy</label>
              <select
                id={escalationId}
                className="input"
                value={data.escalation}
                onChange={(e) => dispatch({ type: 'settings/setEscalation', value: e.target.value as EscalationId })}
              >
                {ESCALATIONS.map((e) => (
                  <option key={e.id} value={e.id}>{e.label}</option>
                ))}
              </select>
              <p className="field-hint" id={`${escalationId}-hint`}>{escalation.description}</p>
            </div>
          </div>
        </Card>

        <Card title="Team members" className="settings-card settings-wide">
          <div className="table-wrap table-compact">
            <table className="table">
              <caption className="sr-only">Team members and their roles</caption>
              <thead>
                <tr>
                  <th scope="col">Member</th>
                  <th scope="col">Role</th>
                  <th scope="col">Last active</th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((member) => (
                  <tr key={member.id}>
                    <td data-label="Member">
                      <div className="cell-name">
                        <span className="cell-title">{member.name}</span>
                        <span className="cell-host mono" title={member.email}>{member.email}</span>
                      </div>
                    </td>
                    <td data-label="Role">
                      <select
                        className="input input-compact"
                        aria-label={`Role for ${member.name}`}
                        value={member.role}
                        disabled={member.role === 'Owner'}
                        onChange={(e) => dispatch({ type: 'member/setRole', memberId: member.id, role: e.target.value as Role })}
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r} disabled={r === 'Owner'}>{r}</option>
                        ))}
                      </select>
                    </td>
                    <td data-label="Last active" className="muted">{relativeTime(member.lastActiveAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}

function SecretField() {
  const { data } = useAppStore();
  const [revealed, setRevealed] = useState(false);
  const secretId = useId();
  const masked = '•'.repeat(data.signingSecret.length);

  return (
    <div className="form-field">
      <label htmlFor={secretId} className="field-label">Signing secret</label>
      <div className="input-group">
        <input
          id={secretId}
          className="input mono"
          readOnly
          value={revealed ? data.signingSecret : masked}
          autoComplete="off"
          spellCheck={false}
        />
        <Button onClick={() => setRevealed((v) => !v)} aria-pressed={revealed}>
          {revealed ? 'Hide' : 'Reveal'}
        </Button>
        <CopyButton value={data.signingSecret} label="signing secret" />
      </div>
    </div>
  );
}
