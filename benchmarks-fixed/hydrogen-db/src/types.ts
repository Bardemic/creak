export type TabId = 'clusters' | 'insights' | 'backups' | 'settings';

export type Region = 'us-east-1' | 'us-west-2' | 'eu-central-1' | 'ap-southeast-1';

export type ClusterStatus = 'Healthy' | 'Degraded' | 'Scaling' | 'Maintenance';

export type PostgresVersion = '17.2' | '16.6' | '15.10' | '14.15';

export type InstanceTier =
  | 'db-micro-2'
  | 'db-standard-4'
  | 'db-compute-8'
  | 'db-memory-16'
  | 'db-dedicated-32';

export interface Cluster {
  id: string;
  name: string;
  host: string;
  port: number;
  version: PostgresVersion;
  region: Region;
  tier: InstanceTier;
  cpuPercent: number;
  ramPercent: number;
  storageUsedGb: number;
  storageTotalGb: number;
  qps: number;
  p99LatencyMs: number;
  activeConnections: number;
  maxConnections: number;
  replicas: number;
  status: ClusterStatus;
  createdAt: string;
}

export type IndexHintSeverity = 'critical' | 'warning' | 'info' | 'optimal';

export interface SlowQuery {
  id: string;
  clusterId: string;
  clusterName: string;
  database: string;
  querySnippet: string;
  avgLatencyMs: number;
  p95LatencyMs: number;
  callsPerMin: number;
  rowsScannedAvg: number;
  indexHint: string;
  hintSeverity: IndexHintSeverity;
  suggestedDdl: string;
  applied?: boolean;
}

export interface SnapshotSchedule {
  id: string;
  name: string;
  clusterScope: string;
  cadence: string;
  retention: string;
  lastSizeGb: number;
  lastTimestamp: string;
  nextRun: string;
  enabled: boolean;
  latestSnapshotId: string;
}

export interface BackupSnapshot {
  id: string;
  clusterId: string;
  clusterName: string;
  scheduleName: string;
  type: 'Automated' | 'Manual';
  sizeGb: number;
  timestamp: string;
  retentionDays: number;
  status: 'Verified' | 'Restoring' | 'Archived';
  region: Region;
}

export type TeamRole = 'Owner' | 'Admin' | 'DBA' | 'Developer' | 'Read-Only';

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: TeamRole;
  mfaEnabled: boolean;
  lastActive: string;
}

export interface WebhookSettings {
  url: string;
  signingSecret: string;
  enabled: boolean;
  events: {
    highCpu: boolean;
    replicationLag: boolean;
    backupFailed: boolean;
    connectionSaturation: boolean;
  };
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone?: 'success' | 'info' | 'warning';
}
