import { useState } from 'react';
import { useStore } from '../state/store';
import { Icon, useCopy } from '../components/ui';
import { ALERT_EVENTS, CHANNELS, ROLES, type MemberRole } from '../types';

export function SettingsView() {
  const { state, dispatch } = useStore();
  const { settings } = state;
  const { copied, copy } = useCopy();
  const [revealSecret, setRevealSecret] = useState(false);

  const activePolicy = settings.policies.find((policy) => policy.id === settings.activePolicyId) ?? settings.policies[0];

  return (
    <div className="stack">
      <section className="view-header">
        <div>
          <h1>Settings</h1>
          <p>Control where alerts go, how they escalate, and who can manage this workspace.</p>
        </div>
      </section>

      <div className="settings-grid">
        <section className="card settings-wide" aria-labelledby="routing-title">
          <div className="card-header">
            <div>
              <h2 id="routing-title">Alert routing</h2>
              <p>Choose which channels receive each event.</p>
            </div>
          </div>
          <div className="card-body">
            <div className="table-scroll">
              <table className="table routing-table">
                <caption className="sr-only">Alert channels for each event</caption>
                <thead>
                  <tr>
                    <th scope="col">Event</th>
                    {CHANNELS.map((channel) => (
                      <th key={channel.id} scope="col">
                        {channel.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ALERT_EVENTS.map((event) => (
                    <tr key={event.id}>
                      <th scope="row">
                        <div className="cell-title">{event.label}</div>
                        <div className="muted small">{event.description}</div>
                      </th>
                      {CHANNELS.map((channel) => (
                        <td key={channel.id}>
                          <input
                            type="checkbox"
                            className="checkbox"
                            checked={settings.routing[event.id].includes(channel.id)}
                            aria-label={`${event.label} via ${channel.label}`}
                            onChange={() => dispatch({ type: 'routing/toggle', event: event.id, channel: channel.id })}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="card" aria-labelledby="webhook-title">
          <div className="card-header">
            <div>
              <h2 id="webhook-title">Webhook</h2>
              <p>Send signed event payloads to your systems.</p>
            </div>
          </div>
          <div className="card-body stack-sm">
            <div className="field">
              <label htmlFor="webhook-url">Endpoint URL</label>
              <div className="input-group">
                <input id="webhook-url" className="input mono" readOnly value={settings.webhookUrl} />
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => copy('webhook', settings.webhookUrl)}
                >
                  <Icon name={copied === 'webhook' ? 'check' : 'copy'} size={16} />
                  {copied === 'webhook' ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="field">
              <label htmlFor="signing-secret">Signing secret</label>
              <div className="input-group">
                <input
                  id="signing-secret"
                  className="input mono"
                  readOnly
                  autoComplete="off"
                  type={revealSecret ? 'text' : 'password'}
                  value={settings.signingSecret}
                />
                <button
                  type="button"
                  className="icon-btn"
                  aria-pressed={revealSecret}
                  aria-label={revealSecret ? 'Hide signing secret' : 'Show signing secret'}
                  onClick={() => setRevealSecret((value) => !value)}
                >
                  <Icon name={revealSecret ? 'eyeOff' : 'eye'} size={16} />
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => copy('secret', settings.signingSecret)}
                >
                  <Icon name={copied === 'secret' ? 'check' : 'copy'} size={16} />
                  {copied === 'secret' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="field-hint">Verify the HMAC-SHA256 signature header on every request before you trust it.</p>
            </div>
          </div>
        </section>

        <section className="card" aria-labelledby="escalation-title">
          <div className="card-header">
            <div>
              <h2 id="escalation-title">Escalation policy</h2>
              <p>Set who gets paged, and when.</p>
            </div>
          </div>
          <div className="card-body stack-sm">
            <div className="field">
              <label htmlFor="escalation-policy">Active policy</label>
              <select
                id="escalation-policy"
                className="select"
                value={settings.activePolicyId}
                onChange={(event) => dispatch({ type: 'policy/select', policyId: event.target.value })}
              >
                {settings.policies.map((policy) => (
                  <option key={policy.id} value={policy.id}>
                    {policy.name}
                  </option>
                ))}
              </select>
            </div>

            {activePolicy && (
              <ol className="steps" aria-label={`Steps for ${activePolicy.name}`}>
                {activePolicy.steps.map((step) => (
                  <li key={step.id}>
                    <span className="step-time">
                      {step.afterMinutes === 0 ? 'Immediately' : `After ${step.afterMinutes} min`}
                    </span>
                    <span>{step.target}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>

        <section className="card settings-wide" aria-labelledby="team-title">
          <div className="card-header">
            <div>
              <h2 id="team-title">Team members</h2>
              <p>Roles decide who can change routing, policies, and incidents.</p>
            </div>
          </div>
          <div className="card-body">
            <div className="table-scroll">
              <table className="table">
                <caption className="sr-only">Team members and roles</caption>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col" className="hide-sm">Email</th>
                    <th scope="col">Role</th>
                  </tr>
                </thead>
                <tbody>
                  {settings.members.map((member) => (
                    <tr key={member.id}>
                      <th scope="row">
                        <div className="cell-title">{member.name}</div>
                        <div className="muted small show-sm">{member.email}</div>
                      </th>
                      <td className="hide-sm">{member.email}</td>
                      <td>
                        <select
                          className="select role-select"
                          value={member.role}
                          disabled={member.role === 'Owner'}
                          title={member.role === 'Owner' ? 'The owner role cannot be changed here.' : undefined}
                          aria-label={`Role for ${member.name}`}
                          onChange={(event) =>
                            dispatch({
                              type: 'member/setRole',
                              memberId: member.id,
                              role: event.target.value as MemberRole,
                            })
                          }
                        >
                          {ROLES.map((role) => (
                            <option key={role} value={role} disabled={role === 'Owner'}>
                              {role}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
