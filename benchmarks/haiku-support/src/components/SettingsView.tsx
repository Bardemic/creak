import { useState, type FormEvent } from "react";
import { AGENTS } from "../lib/seed";
import type { AgentRole, PermissionKey } from "../lib/types";

const TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Sao_Paulo",
  "Europe/London",
  "Europe/Berlin",
  "Africa/Johannesburg",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

const PERMISSION_LABELS: Record<PermissionKey, string> = {
  viewTickets: "View tickets",
  replyToTickets: "Reply to tickets",
  deleteTickets: "Delete tickets",
  manageAutomations: "Manage automations",
  manageBilling: "Manage billing",
};

const ROLES: AgentRole[] = ["Admin", "Agent", "Viewer"];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type RolePermissions = Record<AgentRole, Record<PermissionKey, boolean>>;

function defaultRolePermissions(): RolePermissions {
  const byRole = (role: AgentRole) => {
    const agent = AGENTS.find((a) => a.role === role);
    if (!agent) throw new Error(`Seed data has no ${role} agent`);
    return { ...agent.permissions };
  };
  return { Admin: byRole("Admin"), Agent: byRole("Agent"), Viewer: byRole("Viewer") };
}

export function SettingsView() {
  const [supportEmail, setSupportEmail] = useState("support@deskflow.io");
  const [timezone, setTimezone] = useState("America/New_York");
  const [hoursStart, setHoursStart] = useState("09:00");
  const [hoursEnd, setHoursEnd] = useState("17:00");
  const [permissions, setPermissions] = useState<RolePermissions>(defaultRolePermissions);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function markDirty() {
    setSaved(false);
  }

  function togglePermission(role: AgentRole, key: PermissionKey) {
    if (role === "Admin") return; // Admins always keep full access.
    setPermissions((current) => ({
      ...current,
      [role]: { ...current[role], [key]: !current[role][key] },
    }));
    markDirty();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!EMAIL_PATTERN.test(supportEmail.trim())) {
      setEmailError("Enter a valid support email address.");
      setSaved(false);
      return;
    }
    setEmailError(null);
    setSaved(true);
  }

  return (
    <form className="stack" onSubmit={handleSubmit} noValidate>
      <div className="page-header">
        <div>
          <h2>Settings</h2>
          <p className="muted">Workspace defaults for email, business hours, and agent access.</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {saved && (
            <span className="saved" role="status">
              Saved for this session
            </span>
          )}
          <button type="submit" className="btn btn-primary">
            Save changes
          </button>
        </div>
      </div>

      <section className="card section" aria-labelledby="general-heading">
        <h3 id="general-heading" className="section-title">
          General
        </h3>
        <div className="settings-form">
          <div className="field span-2">
            <label htmlFor="support-email">Support email</label>
            <input
              id="support-email"
              className="input"
              type="email"
              value={supportEmail}
              aria-invalid={Boolean(emailError)}
              aria-describedby={emailError ? "support-email-error" : "support-email-hint"}
              onChange={(event) => {
                setSupportEmail(event.target.value);
                markDirty();
              }}
            />
            {emailError ? (
              <span id="support-email-error" className="error-text">
                {emailError}
              </span>
            ) : (
              <span id="support-email-hint" className="muted" style={{ fontSize: 12 }}>
                Customers reply to this address. Outbound mail uses it as the sender.
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="business-timezone">Business hours timezone</label>
            <select
              id="business-timezone"
              className="select"
              value={timezone}
              onChange={(event) => {
                setTimezone(event.target.value);
                markDirty();
              }}
            >
              {TIMEZONES.map((zone) => (
                <option key={zone} value={zone}>
                  {zone.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <span className="label">Business hours</span>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                className="input"
                type="time"
                aria-label="Business hours start"
                value={hoursStart}
                onChange={(event) => {
                  setHoursStart(event.target.value);
                  markDirty();
                }}
              />
              <span className="muted">to</span>
              <input
                className="input"
                type="time"
                aria-label="Business hours end"
                value={hoursEnd}
                onChange={(event) => {
                  setHoursEnd(event.target.value);
                  markDirty();
                }}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="card section" aria-labelledby="permissions-heading">
        <div>
          <h3 id="permissions-heading" className="section-title">
            Agent role permissions
          </h3>
          <p className="muted" style={{ fontSize: 13 }}>
            Changes apply to every agent with that role. Admin access cannot change.
          </p>
        </div>

        <div className="permissions-wrap">
          <table className="permissions">
            <thead>
              <tr>
                <th scope="col">Permission</th>
                {ROLES.map((role) => (
                  <th key={role} scope="col">
                    {role}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(Object.keys(PERMISSION_LABELS) as PermissionKey[]).map((key) => (
                <tr key={key}>
                  <th scope="row" style={{ fontWeight: 500 }}>
                    {PERMISSION_LABELS[key]}
                  </th>
                  {ROLES.map((role) => (
                    <td key={role}>
                      <input
                        type="checkbox"
                        aria-label={`${PERMISSION_LABELS[key]} for ${role}`}
                        checked={permissions[role][key]}
                        disabled={role === "Admin"}
                        onChange={() => togglePermission(role, key)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </form>
  );
}
