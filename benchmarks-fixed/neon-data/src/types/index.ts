export type NavPage = 'overview' | 'pipelines' | 'catalog' | 'queries' | 'settings';

export type TimeRange = '1h' | '6h' | '24h' | '7d' | '30d';

export type ThemeMode = 'light' | 'dark';

export type WorkspaceId = 'prod-us-east-1' | 'analytics-eu-west' | 'staging-ml';

export interface WorkspaceOption {
  id: WorkspaceId;
  name: string;
  region: string;
  environment: 'Production' | 'Analytics' | 'Staging';
}

export interface KpiMetric {
  id: string;
  label: string;
  value: string;
  subtext: string;
  delta: string;
  deltaPositive: boolean;
  sparkline: number[];
}

export interface TelemetryPoint {
  label: string;
  timestamp: string;
  queries: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  errors: number;
}

export type ClusterState = 'running' | 'scaling' | 'idle' | 'suspended';

export interface WarehouseCluster {
  id: string;
  name: string;
  tier: 'Small' | 'Medium' | 'Large' | 'X-Large' | '2X-Large';
  state: ClusterState;
  activeQueries: number;
  queuedQueries: number;
  utilizationPct: number;
  creditsPerHour: number;
  nodesActive: number;
  nodesMax: number;
  autoSuspendMins: number;
}

export type IncidentSeverity = 'critical' | 'warning' | 'info';
export type IncidentStatus = 'open' | 'acknowledged' | 'resolved';

export interface DataIncident {
  id: string;
  title: string;
  category: 'Schema Drift' | 'Freshness SLA' | 'Null Anomaly' | 'Volume Drop' | 'Cost Spike';
  asset: string;
  assetType: 'table' | 'pipeline';
  severity: IncidentSeverity;
  status: IncidentStatus;
  detectedAt: string;
  summary: string;
  impactedModels: number;
}

export type PipelineStatus = 'succeeded' | 'running' | 'warning' | 'failed' | 'paused';

export interface PipelineStage {
  id: string;
  name: string;
  status: 'succeeded' | 'running' | 'warning' | 'failed' | 'pending';
  durationSec: number;
  offsetSec: number;
  detail: string;
}

export interface PipelineLogEntry {
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  stage: string;
  message: string;
}

export interface Pipeline {
  id: string;
  name: string;
  source: string;
  destination: string;
  engine: 'dbt Cloud' | 'Airflow' | 'Fivetran' | 'Spark' | 'StrataSync';
  status: PipelineStatus;
  schedule: string;
  cron: string;
  lastRunAt: string;
  lastRunId: string;
  durationSec: number;
  rowsProcessed: number;
  bytesProcessedMb: number;
  creditsUsed: number;
  owner: string;
  ownerInitials: string;
  warehouse: string;
  slaTargetMins: number;
  tags: string[];
  stages: PipelineStage[];
  logs: PipelineLogEntry[];
}

export type FreshnessState = 'fresh' | 'warning' | 'stale';

export interface TableColumn {
  name: string;
  type: string;
  nullable: boolean;
  isPrimaryKey?: boolean;
  isForeignKey?: boolean;
  isPii?: boolean;
  nullRatePct: number;
  description: string;
}

export interface QualityAssertion {
  name: string;
  type: 'Not Null' | 'Unique' | 'Freshness' | 'Volume' | 'Accepted Values';
  status: 'passed' | 'warning' | 'failed';
  lastChecked: string;
}

export interface CatalogTable {
  id: string;
  schema: 'mart' | 'staging' | 'raw' | 'ml_features' | 'finance';
  name: string;
  modelType: 'TABLE' | 'INCREMENTAL' | 'VIEW' | 'MATERIALIZED';
  owner: string;
  team: string;
  description: string;
  rowCount: number;
  sizeGb: number;
  freshnessState: FreshnessState;
  lastUpdatedAgo: string;
  slaWindow: string;
  tags: string[];
  upstream: string[];
  downstream: string[];
  columns: TableColumn[];
  sampleSql: string;
  assertions: QualityAssertion[];
}

export type QueryStatus = 'running' | 'succeeded' | 'queued' | 'failed';
export type WarehouseTier = 'X-Small' | 'Small' | 'Medium' | 'Large' | 'X-Large' | '2X-Large';

export interface QueryRecord {
  id: string;
  status: QueryStatus;
  sql: string;
  executionMs: number;
  bytesScannedMb: number;
  rowsReturned: number;
  warehouse: string;
  tier: WarehouseTier;
  user: string;
  clientApp: string;
  startedAt: string;
  credits: number;
  partitionsScanned: number;
  partitionsTotal: number;
  cacheHitPct: number;
  errorMessage?: string;
  breakdown: {
    compileMs: number;
    queueMs: number;
    ioMs: number;
    computeMs: number;
    transferMs: number;
  };
}

export interface WarehouseConnection {
  id: string;
  name: string;
  provider: 'Snowflake' | 'BigQuery' | 'Databricks' | 'PostgreSQL' | 'Apache Iceberg';
  host: string;
  region: string;
  status: 'connected' | 'degraded' | 'disconnected';
  latencyMs: number;
  lastTested: string;
  tablesSynced: number;
}

export interface ApiKeyItem {
  id: string;
  name: string;
  prefix: string;
  secret: string;
  scope: 'Admin' | 'Orchestrator' | 'Read-Only' | 'CI/CD';
  createdAt: string;
  lastUsed: string;
  status: 'active' | 'revoked';
}

export interface AlertThresholds {
  p95LatencyMs: number;
  dailyCreditBudget: number;
  pipelineSlaMinPct: number;
  freshnessMultiplier: number;
  slackEnabled: boolean;
  pagerDutyEnabled: boolean;
  emailEnabled: boolean;
  webhookEnabled: boolean;
}

export interface UserPreferences {
  defaultTimeRange: TimeRange;
  compactTables: boolean;
  sqlFontSize: '12px' | '13px' | '14px';
  timezone: 'UTC' | 'America/New_York' | 'America/Los_Angeles' | 'Europe/London';
  liveQueryPulse: boolean;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: 'default' | 'success' | 'warning' | 'error';
}
