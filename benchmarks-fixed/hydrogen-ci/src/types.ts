export type NavTab = 'pipelines' | 'runners' | 'secrets' | 'settings';

export type RunStatus = 'succeeded' | 'running' | 'failed' | 'queued' | 'canceled';

export interface LogStep {
  id: string;
  name: string;
  status: RunStatus;
  durationSec: number;
  lines: string[];
}

export interface PipelineRun {
  id: string;
  runNumber: number;
  workflow: string;
  commitMessage: string;
  branch: string;
  sha: string;
  authorName: string;
  authorEmail: string;
  durationSec: number;
  ageLabel: string;
  createdAtMs: number;
  status: RunStatus;
  runnerName: string;
  trigger: 'push' | 'pull_request' | 'manual' | 'schedule';
  steps: LogStep[];
}

export type RunnerStatus = 'busy' | 'idle' | 'offline' | 'draining';

export interface BuildRunner {
  id: string;
  name: string;
  provider: 'self-hosted' | 'cloud';
  osArch: string;
  region: string;
  status: RunnerStatus;
  cpuPercent: number;
  memoryUsedGb: number;
  memoryTotalGb: number;
  currentJob?: string;
  currentRunId?: string;
  uptime: string;
  tags: string[];
}

export type SecretScope = 'Production' | 'Staging' | 'All Environments' | 'Preview';

export interface EnvSecret {
  id: string;
  key: string;
  value: string;
  scope: SecretScope;
  updatedAt: string;
  updatedBy: string;
  lastUsed: string;
}

export type TeamRole = 'Admin' | 'Maintainer' | 'Developer' | 'Viewer';

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: TeamRole;
  lastActive: string;
}

export interface WorkspaceSettings {
  defaultTimeoutMin: string;
  concurrencyLimit: number;
  autoCancelRedundant: boolean;
  requireForkApproval: boolean;
  retentionDays: string;
  artifactCompression: boolean;
}
