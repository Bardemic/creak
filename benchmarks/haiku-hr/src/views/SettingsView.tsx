import { useState, type FormEvent } from 'react';
import { PAY_FREQUENCIES, PERMISSIONS, ROLES, type CompanySettings, type PermissionMatrix, type Role } from '../types';

interface SettingsViewProps {
  settings: CompanySettings;
  permissions: PermissionMatrix;
  onSave: (settings: CompanySettings, permissions: PermissionMatrix) => void;
}

const TIMEZONES = [
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'Europe/London',
  'Europe/Berlin',
];

const LOCKED_ROLE: Role = 'Owner';

export default function SettingsView({ settings, permissions, onSave }: SettingsViewProps) {
  const [company, setCompany] = useState<CompanySettings>(settings);
  const [matrix, setMatrix] = useState<PermissionMatrix>(permissions);
  const [dirty, setDirty] = useState(false);

  const updateCompany = <K extends keyof CompanySettings>(key: K, value: CompanySettings[K]) => {
    setCompany((current) => ({ ...current, [key]: value }));
    setDirty(true);
  };

  const togglePermission = (role: Role, permission: (typeof PERMISSIONS)[number]) => {
    setMatrix((current) => ({
      ...current,
      [role]: { ...current[role], [permission]: !current[role][permission] },
    }));
    setDirty(true);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSave(company, matrix);
    setDirty(false);
  };

  return (
    <div className="view">
      <div className="page-header">
        <div>
          <h2>Settings</h2>
          <p className="muted">Manage company details, pay schedule and admin permissions.</p>
        </div>
      </div>

      <form className="settings-form" onSubmit={handleSubmit}>
        <section className="card">
          <div className="card-header">
            <h3>Company details</h3>
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="company-name">Display name</label>
              <input
                id="company-name"
                className="input"
                value={company.name}
                onChange={(event) => updateCompany('name', event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="legal-name">Legal name</label>
              <input
                id="legal-name"
                className="input"
                value={company.legalName}
                onChange={(event) => updateCompany('legalName', event.target.value)}
              />
            </div>
            <div className="field span-2">
              <label htmlFor="address">Registered address</label>
              <textarea
                id="address"
                className="textarea"
                rows={2}
                value={company.address}
                onChange={(event) => updateCompany('address', event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="timezone">Time zone</label>
              <select
                id="timezone"
                className="select"
                value={company.timezone}
                onChange={(event) => updateCompany('timezone', event.target.value)}
              >
                {TIMEZONES.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h3>Pay schedule</h3>
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="pay-frequency">Pay frequency</label>
              <select
                id="pay-frequency"
                className="select"
                value={company.payFrequency}
                onChange={(event) =>
                  updateCompany('payFrequency', event.target.value as CompanySettings['payFrequency'])
                }
              >
                {PAY_FREQUENCIES.map((frequency) => (
                  <option key={frequency} value={frequency}>
                    {frequency}
                  </option>
                ))}
              </select>
              <p className="muted small">Changes apply to pay runs created after you save.</p>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h3>Admin role permissions</h3>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Role</th>
                  {PERMISSIONS.map((permission) => (
                    <th key={permission} scope="col" className="align-center">
                      {permission}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROLES.map((role) => (
                  <tr key={role}>
                    <th scope="row">{role}</th>
                    {PERMISSIONS.map((permission) => (
                      <td key={permission} className="align-center">
                        <input
                          type="checkbox"
                          className="checkbox"
                          aria-label={`${role}: ${permission}`}
                          checked={matrix[role][permission]}
                          disabled={role === LOCKED_ROLE}
                          onChange={() => togglePermission(role, permission)}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small">The Owner role always keeps full access.</p>
        </section>

        <div className="form-actions">
          <span className="muted small" role="status">
            {dirty ? 'You have unsaved changes.' : 'All changes saved.'}
          </span>
          <button type="submit" className="btn btn-primary" disabled={!dirty}>
            Save changes
          </button>
        </div>
      </form>
    </div>
  );
}
