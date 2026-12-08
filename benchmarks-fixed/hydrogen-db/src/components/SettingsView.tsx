import React, { useState } from 'react';
import {
  BellRing,
  Check,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { MAINTENANCE_WINDOWS } from '../data/seed';
import { TeamMember, TeamRole, WebhookSettings } from '../types';

interface SettingsViewProps {
  maintenanceWindow: string;
  autoMinorUpgrade: boolean;
  webhook: WebhookSettings;
  team: TeamMember[];
  onSaveMaintenance: (windowSlot: string, autoUpgrade: boolean) => void;
  onSaveWebhook: (next: WebhookSettings) => void;
  onTestWebhook: () => void;
  onUpdateRole: (memberId: string, role: TeamRole) => void;
  onInviteMember: (name: string, email: string, role: TeamRole) => void;
  onRemoveMember: (memberId: string) => void;
}

const ROLE_OPTIONS: TeamRole[] = ['Owner', 'Admin', 'DBA', 'Developer', 'Read-Only'];

export const SettingsView: React.FC<SettingsViewProps> = ({
  maintenanceWindow,
  autoMinorUpgrade,
  webhook,
  team,
  onSaveMaintenance,
  onSaveWebhook,
  onTestWebhook,
  onUpdateRole,
  onInviteMember,
  onRemoveMember,
}) => {
  const [windowSlot, setWindowSlot] = useState(maintenanceWindow);
  const [autoUpgrade, setAutoUpgrade] = useState(autoMinorUpgrade);
  const [webhookDraft, setWebhookDraft] = useState<WebhookSettings>(webhook);
  const [showSecret, setShowSecret] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<TeamRole>('Developer');
  const [lastTestStatus, setLastTestStatus] = useState<string | null>(null);

  const handleMaintenanceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveMaintenance(windowSlot, autoUpgrade);
  };

  const handleWebhookSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveWebhook(webhookDraft);
  };

  const handleTest = () => {
    onTestWebhook();
    setLastTestStatus('200 OK · Delivered in 38ms');
  };

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim() || !inviteEmail.trim()) return;
    onInviteMember(inviteName.trim(), inviteEmail.trim(), inviteRole);
    setInviteName('');
    setInviteEmail('');
    setInviteRole('Developer');
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Maintenance Window & Upgrades */}
      <form
        onSubmit={handleMaintenanceSubmit}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 shadow-2xs"
      >
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Maintenance Window
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Preferred UTC slot for OS kernel patches and PostgreSQL minor point releases
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div>
            <label
              htmlFor="maintenance-window-select"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Scheduled Maintenance Slot
            </label>
            <div className="relative">
              <select
                id="maintenance-window-select"
                value={windowSlot}
                onChange={(e) => setWindowSlot(e.target.value)}
                className="w-full appearance-none rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-3 pr-8 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              >
                {MAINTENANCE_WINDOWS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                Automatic Minor Version Upgrades
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Apply security patches (e.g. 17.2 → 17.3) with rolling failover
              </p>
            </div>
            <input
              type="checkbox"
              checked={autoUpgrade}
              onChange={(e) => setAutoUpgrade(e.target.checked)}
              aria-label="Enable automatic minor version upgrades"
              className="h-4 w-4 shrink-0 rounded accent-sky-600"
            />
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-700"
          >
            <Check className="w-3.5 h-3.5 shrink-0" />
            Save Maintenance Policy
          </button>
        </div>
      </form>

      {/* Alert Webhook */}
      <form
        onSubmit={handleWebhookSubmit}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 shadow-2xs"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Alert Webhook
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Receive signed JSON payloads for cluster anomalies, failover, and backup alerts
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={webhookDraft.enabled}
            aria-label="Toggle alert webhook"
            onClick={() =>
              setWebhookDraft((prev) => ({ ...prev, enabled: !prev.enabled }))
            }
            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
              webhookDraft.enabled ? 'bg-sky-600' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                webhookDraft.enabled ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="webhook-url-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Endpoint URL
            </label>
            <input
              id="webhook-url-input"
              type="url"
              value={webhookDraft.url}
              onChange={(e) =>
                setWebhookDraft((prev) => ({ ...prev, url: e.target.value }))
              }
              placeholder="https://hooks.example.com/vaultsql"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
          </div>

          <div>
            <label
              htmlFor="webhook-secret-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              HMAC Signing Secret
            </label>
            <div className="flex items-center gap-2">
              <input
                id="webhook-secret-input"
                type={showSecret ? 'text' : 'password'}
                readOnly
                value={webhookDraft.signingSecret}
                className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm font-mono text-slate-700 dark:text-slate-300"
              />
              <button
                type="button"
                onClick={() => setShowSecret((s) => !s)}
                className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                aria-label={showSecret ? 'Hide signing secret' : 'Show signing secret'}
              >
                {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
          {[
            { key: 'highCpu' as const, label: 'CPU > 85% (5m)' },
            { key: 'replicationLag' as const, label: 'Replica lag > 500ms' },
            { key: 'backupFailed' as const, label: 'Snapshot failure' },
            { key: 'connectionSaturation' as const, label: 'Pool saturation > 90%' },
          ].map((ev) => (
            <label
              key={ev.key}
              className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
            >
              <input
                type="checkbox"
                checked={webhookDraft.events[ev.key]}
                onChange={(e) =>
                  setWebhookDraft((prev) => ({
                    ...prev,
                    events: { ...prev.events, [ev.key]: e.target.checked },
                  }))
                }
                className="shrink-0 rounded accent-sky-600"
              />
              <span>{ev.label}</span>
            </label>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
            {lastTestStatus ?? ''}
          </div>
          <div className="flex items-center gap-2 justify-end">
            <button
              type="button"
              onClick={handleTest}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Send className="w-3.5 h-3.5" />
              Test Webhook
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-700"
            >
              <Check className="w-3.5 h-3.5 shrink-0" />
              Save Webhook
            </button>
          </div>
        </div>
      </form>

      {/* Team Access Roles */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4 shadow-2xs">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Team Access Roles
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Role-based access control for cluster provisioning, backups, and SQL diagnostics
            </p>
          </div>
        </div>

        <form
          onSubmit={handleInviteSubmit}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3"
        >
          <input
            type="text"
            value={inviteName}
            onChange={(e) => setInviteName(e.target.value)}
            placeholder="Full name"
            aria-label="Team member full name"
            className="sm:col-span-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          />
          <input
            type="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="colleague@acmecorp.io"
            aria-label="Team member email"
            className="sm:col-span-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          />
          <div className="relative sm:col-span-2">
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as TeamRole)}
              aria-label="New member role"
              className="w-full appearance-none rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-2.5 pr-8 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus-visible:ring-2 focus-visible:ring-sky-500/40"
            >
              {ROLE_OPTIONS.filter((r) => r !== 'Owner').map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
          <button
            type="submit"
            className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-600 hover:bg-sky-700 text-white"
          >
            <UserPlus className="w-3.5 h-3.5 shrink-0" />
            Invite
          </button>
        </form>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {team.map((member) => {
            const initials = member.name
              .split(' ')
              .map((p) => p[0])
              .join('')
              .slice(0, 2)
              .toUpperCase();

            return (
              <div
                key={member.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center shrink-0">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p
                        title={member.name}
                        className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate"
                      >
                        {member.name}
                      </p>
                      {member.mfaEnabled && (
                        <span
                          title="MFA Enforced"
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          MFA
                        </span>
                      )}
                    </div>
                    <p
                      title={`${member.email} · active ${member.lastActive}`}
                      className="text-xs text-slate-500 dark:text-slate-400 truncate"
                    >
                      {member.email} · active {member.lastActive}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center">
                  <div className="relative">
                    <select
                      value={member.role}
                      onChange={(e) => onUpdateRole(member.id, e.target.value as TeamRole)}
                      aria-label={`Role for ${member.name}`}
                      className="appearance-none rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-2.5 pr-8 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                    >
                      {ROLE_OPTIONS.map((role) => (
                        <option key={role} value={role}>
                          {role}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                  </div>

                  {member.role !== 'Owner' && (
                    <button
                      type="button"
                      onClick={() => onRemoveMember(member.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      aria-label={`Remove ${member.name}`}
                      title="Remove member"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
