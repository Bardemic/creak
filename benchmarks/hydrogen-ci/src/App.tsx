import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Sidebar, TopHeader } from './components/AppShell';
import { LogDrawer } from './components/LogDrawer';
import { PipelinesView } from './components/PipelinesView';
import { RunnersView } from './components/RunnersView';
import { SecretsView } from './components/SecretsView';
import { SettingsView } from './components/SettingsView';
import { TriggerRunModal } from './components/TriggerRunModal';
import {
  createSampleSteps,
  INITIAL_RUNNERS,
  INITIAL_RUNS,
  INITIAL_SECRETS,
  INITIAL_SETTINGS,
  INITIAL_TEAM,
} from './data/mockData';
import {
  BuildRunner,
  EnvSecret,
  NavTab,
  PipelineRun,
  TeamMember,
  TeamRole,
  WorkspaceSettings,
} from './types';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('pipelines');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = window.localStorage.getItem('piperun-theme');
    if (saved) return saved === 'dark';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  const [runs, setRuns] = useState<PipelineRun[]>(INITIAL_RUNS);
  const [runners, setRunners] = useState<BuildRunner[]>(INITIAL_RUNNERS);
  const [secrets, setSecrets] = useState<EnvSecret[]>(INITIAL_SECRETS);
  const [team, setTeam] = useState<TeamMember[]>(INITIAL_TEAM);
  const [settings, setSettings] = useState<WorkspaceSettings>(INITIAL_SETTINGS);

  const [inspectedRunId, setInspectedRunId] = useState<string | null>(null);
  const [triggerModalOpen, setTriggerModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('piperun-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const inspectedRun = runs.find((r) => r.id === inspectedRunId) ?? null;
  const runningCount = runs.filter((r) => r.status === 'running').length;
  const onlineRunners = runners.filter((r) => r.status !== 'offline').length;

  const handleRerun = (sourceRun: PipelineRun) => {
    const nextNumber = Math.max(...runs.map((r) => r.runNumber)) + 1;
    const newId = `run-${nextNumber}`;
    const newRun: PipelineRun = {
      ...sourceRun,
      id: newId,
      runNumber: nextNumber,
      status: 'running',
      durationSec: 1,
      ageLabel: 'just now',
      createdAtMs: Date.now(),
      trigger: 'manual',
      steps: createSampleSteps(sourceRun.workflow, 'running', sourceRun.branch, sourceRun.sha),
    };
    setRuns((prev) => [newRun, ...prev]);
    setInspectedRunId(newId);
    showToast(`Triggered rerun #${nextNumber} for ${sourceRun.workflow}`);
  };

  const handleTriggerRun = (payload: {
    workflow: string;
    branch: string;
    commitRef: string;
    reason: string;
  }) => {
    const nextNumber = Math.max(...runs.map((r) => r.runNumber)) + 1;
    const newId = `run-${nextNumber}`;
    const resolvedSha =
      payload.commitRef === 'HEAD'
        ? Math.random().toString(16).slice(2, 9)
        : payload.commitRef.slice(0, 7);

    const idleRunner =
      runners.find((r) => r.status === 'idle')?.name ?? 'iad-cloud-x64-01';

    const newRun: PipelineRun = {
      id: newId,
      runNumber: nextNumber,
      workflow: payload.workflow,
      commitMessage:
        payload.reason ||
        `manual: trigger ${payload.workflow} on ${payload.branch} (${payload.commitRef})`,
      branch: payload.branch,
      sha: resolvedSha,
      authorName: 'Devon Brooks',
      authorEmail: 'devon.brooks@acme.dev',
      durationSec: 1,
      ageLabel: 'just now',
      createdAtMs: Date.now(),
      status: 'running',
      runnerName: idleRunner,
      trigger: 'manual',
      steps: createSampleSteps(payload.workflow, 'running', payload.branch, resolvedSha),
    };

    setRuns((prev) => [newRun, ...prev]);
    setActiveTab('pipelines');
    setInspectedRunId(newId);
    showToast(`Dispatched run #${nextNumber} (${payload.workflow})`);
  };

  const handleToggleRunnerState = (runnerId: string) => {
    setRunners((prev) =>
      prev.map((r) => {
        if (r.id !== runnerId) return r;
        if (r.status === 'offline') {
          showToast(`Runner ${r.name} reconnected to pool`);
          return { ...r, status: 'idle', cpuPercent: 11, uptime: '0d 01m' };
        }
        if (r.status === 'draining') {
          showToast(`Runner ${r.name} resumed accepting leases`);
          return { ...r, status: 'idle', currentJob: undefined };
        }
        showToast(`Runner ${r.name} set to draining`);
        return { ...r, status: 'draining', currentJob: 'draining after current lease' };
      })
    );
  };

  const handleAddSecret = (
    secret: Omit<EnvSecret, 'id' | 'updatedAt' | 'updatedBy' | 'lastUsed'>
  ) => {
    const next: EnvSecret = {
      ...secret,
      id: `sec-${Date.now()}`,
      updatedAt: 'just now',
      updatedBy: 'Devon Brooks',
      lastUsed: 'Never',
    };
    setSecrets((prev) => [next, ...prev]);
    showToast(`Added secret ${secret.key}`);
  };

  const handleDeleteSecret = (id: string) => {
    const target = secrets.find((s) => s.id === id);
    setSecrets((prev) => prev.filter((s) => s.id !== id));
    if (target) showToast(`Deleted secret ${target.key}`);
  };

  const handleSaveSettings = (next: WorkspaceSettings) => {
    setSettings(next);
    showToast('Workspace execution settings saved');
  };

  const handleUpdateMemberRole = (memberId: string, role: TeamRole) => {
    setTeam((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, role } : m))
    );
    showToast(`Updated team role to ${role}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        mobileNavOpen={mobileNavOpen}
        onSetMobileNavOpen={setMobileNavOpen}
        runningCount={runningCount}
        onlineRunners={onlineRunners}
        totalRunners={runners.length}
        secretsCount={secrets.length}
      />

      <div className="flex min-h-screen flex-col lg:pl-64">
        <TopHeader
          activeTab={activeTab}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((prev) => !prev)}
          onOpenTriggerModal={() => setTriggerModalOpen(true)}
          onSetMobileNavOpen={setMobileNavOpen}
        />

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {activeTab === 'pipelines' && (
            <PipelinesView
              runs={runs}
              activeRunnersCount={onlineRunners}
              totalRunnersCount={runners.length}
              onInspectRun={(run) => setInspectedRunId(run.id)}
              onRerun={handleRerun}
            />
          )}

          {activeTab === 'runners' && (
            <RunnersView
              runners={runners}
              onToggleRunnerState={handleToggleRunnerState}
              onInspectRunId={(runId) => {
                setActiveTab('pipelines');
                setInspectedRunId(runId);
              }}
            />
          )}

          {activeTab === 'secrets' && (
            <SecretsView
              secrets={secrets}
              onAddSecret={handleAddSecret}
              onDeleteSecret={handleDeleteSecret}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              team={team}
              onSaveSettings={handleSaveSettings}
              onUpdateMemberRole={handleUpdateMemberRole}
            />
          )}
        </main>
      </div>

      <LogDrawer
        run={inspectedRun}
        onClose={() => setInspectedRunId(null)}
        onRerun={handleRerun}
      />

      <TriggerRunModal
        open={triggerModalOpen}
        onClose={() => setTriggerModalOpen(false)}
        onTrigger={handleTriggerRun}
      />

      {toastMessage && (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-900 px-3.5 py-2.5 text-xs font-medium text-white shadow-lg dark:border-slate-700 dark:bg-slate-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

export default App;
