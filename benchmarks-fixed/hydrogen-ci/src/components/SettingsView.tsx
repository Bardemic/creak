import { Check, ChevronDown, Save, Shield, Sliders, Users } from 'lucide-react';
import { useState } from 'react';
import { TeamMember, TeamRole, WorkspaceSettings } from '../types';

interface SettingsViewProps {
  settings: WorkspaceSettings;
  team: TeamMember[];
  onSaveSettings: (next: WorkspaceSettings) => void;
  onUpdateMemberRole: (memberId: string, role: TeamRole) => void;
}

const ROLES: TeamRole[] = ['Admin', 'Maintainer', 'Developer', 'Viewer'];

export function SettingsView({
  settings,
  team,
  onSaveSettings,
  onUpdateMemberRole,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<WorkspaceSettings>(settings);
  const [savedBanner, setSavedBanner] = useState(false);

  const handleSave = () => {
    onSaveSettings(draft);
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2200);
  };

  return (
    <div className="space-y-6">
      {/* Execution Limits & Timeouts */}
      <section className="rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Sliders className="h-4.5 w-4.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Pipeline Execution &amp; Concurrency
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configure job timeout defaults, runner concurrency caps, and cancellation policies.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSave}
            className="inline-flex shrink-0 self-start items-center gap-1.5 whitespace-nowrap rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 sm:self-auto"
          >
            {savedBanner ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0" />
                Saved
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5 shrink-0" />
                Save Settings
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 p-5 md:grid-cols-3">
          <div>
            <label
              htmlFor="default-timeout"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
            >
              Default Job Timeout
            </label>
            <div className="relative mt-1.5">
              <select
                id="default-timeout"
                value={draft.defaultTimeoutMin}
                onChange={(e) => setDraft({ ...draft, defaultTimeoutMin: e.target.value })}
                className="h-10 w-full appearance-none rounded-lg border border-slate-200 bg-slate-50 pl-3 pr-8 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
              >
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
                <option value="45">45 minutes</option>
                <option value="60">60 minutes</option>
                <option value="120">120 minutes</option>
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Applies when a workflow omits <code className="font-mono">timeout_minutes</code>.
            </p>
          </div>

          <div>
            <label
              htmlFor="concurrency-limit"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
            >
              Concurrency Limit
            </label>
            <div className="mt-1.5 flex items-center gap-3">
              <input
                id="concurrency-limit"
                type="number"
                min={1}
                max={64}
                value={draft.concurrencyLimit}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    concurrencyLimit: Math.max(1, Math.min(64, Number(e.target.value) || 1)),
                  })
                }
                className="h-10 w-28 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
              />
              <span className="text-xs text-slate-500 dark:text-slate-400">
                parallel jobs max
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Excess jobs queue cleanly in FIFO order.
            </p>
          </div>

          <div>
            <label
              htmlFor="retention-days"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300"
            >
              Log &amp; Artifact Retention
            </label>
            <div className="relative mt-1.5">
              <select
                id="retention-days"
                value={draft.retentionDays}
                onChange={(e) => setDraft({ ...draft, retentionDays: e.target.value })}
                className="h-10 w-full appearance-none rounded-lg border border-slate-200 bg-slate-50 pl-3 pr-8 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
              >
                <option value="30">30 days</option>
                <option value="60">60 days</option>
                <option value="90">90 days</option>
                <option value="180">180 days</option>
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Controls S3 log bundle and build artifact TTL.
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-200 border-t border-slate-200 px-5 dark:divide-slate-800 dark:border-slate-800">
          <label className="flex cursor-pointer items-center justify-between gap-4 py-3.5">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                Auto-cancel redundant branch runs
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Cancel older in-progress PR builds automatically when a new commit is pushed.
              </div>
            </div>
            <input
              type="checkbox"
              checked={draft.autoCancelRedundant}
              onChange={(e) => setDraft({ ...draft, autoCancelRedundant: e.target.checked })}
              className="h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-4 py-3.5">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                Require maintainer approval for external fork PRs
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Hold untrusted pull requests in queue before allocating self-hosted runners.
              </div>
            </div>
            <input
              type="checkbox"
              checked={draft.requireForkApproval}
              onChange={(e) => setDraft({ ...draft, requireForkApproval: e.target.checked })}
              className="h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
          </label>
        </div>
      </section>

      {/* Team Permissions */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Users className="h-4.5 w-4.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Team Permissions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Manage who can trigger production deploys, rotate secrets, and administer runners.
              </p>
            </div>
          </div>

          <div className="inline-flex min-w-0 self-start items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300 sm:self-auto">
            <Shield className="h-3 w-3 shrink-0" />
            <span className="min-w-0">SSO Enforced (Okta SAML)</span>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {team.map((member) => {
            const initials = member.name
              .split(' ')
              .map((n) => n[0])
              .join('')
              .slice(0, 2);

            return (
              <div
                key={member.id}
                className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                    {initials}
                  </div>
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white">
                      {member.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {member.email} · {member.lastActive}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <span className="text-xs text-slate-500 dark:text-slate-400 sm:hidden">Role</span>
                  <div className="relative">
                    <select
                      aria-label={`Role for ${member.name}`}
                      value={member.role}
                      onChange={(e) => onUpdateMemberRole(member.id, e.target.value as TeamRole)}
                      className="h-9 appearance-none rounded-lg border border-slate-200 bg-slate-50 pl-3 pr-8 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:focus:bg-slate-900"
                    >
                      {ROLES.map((role) => (
                        <option key={role} value={role}>
                          {role}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
