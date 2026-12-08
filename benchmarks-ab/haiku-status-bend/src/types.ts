export type MonitorStatus = 'operational' | 'degraded' | 'down';
export type Region = 'US East' | 'US West' | 'EU West' | 'EU Central' | 'AP Southeast' | 'AP Northeast' | 'SA East';
export type Protocol = 'HTTPS' | 'TCP';
export type ServiceGroup = 'Core API' | 'Customer web' | 'Identity' | 'Data pipeline';

export interface Monitor {
  id: string;
  name: string;
  protocol: Protocol;
  target: string;
  region: Region;
  group: ServiceGroup;
  intervalSeconds: number;
  status: MonitorStatus;
  paused: boolean;
  latencyMs: number;
  p95Ms: number;
  /** Daily uptime percentages, oldest first, 30 entries. */
  history: number[];
}

export type Severity = 'critical' | 'major' | 'minor';
export type IncidentStatus = 'investigating' | 'identified' | 'monitoring' | 'resolved';

export interface IncidentUpdate {
  id: string;
  at: string;
  status: IncidentStatus;
  message: string;
  author: string;
}

export interface Incident {
  id: string;
  code: string;
  title: string;
  severity: Severity;
  status: IncidentStatus;
  serviceIds: string[];
  startedAt: string;
  updates: IncidentUpdate[];
}

export type Role = 'Owner' | 'Admin' | 'Editor' | 'Viewer';

export interface Member {
  id: string;
  name: string;
  email: string;
  role: Role;
  lastActiveAt: string;
}

export type Channel = 'Email' | 'Slack' | 'SMS' | 'PagerDuty';
export type Routing = Record<Channel, Record<Severity, boolean>>;
export type EscalationId = 'fast' | 'standard' | 'business';

export interface AppData {
  monitors: Monitor[];
  incidents: Incident[];
  members: Member[];
  routing: Routing;
  escalation: EscalationId;
  autoIncidents: boolean;
  quietHours: boolean;
  webhookUrl: string;
  signingSecret: string;
}
