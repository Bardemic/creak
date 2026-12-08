export const REGIONS = ['US East', 'US West', 'EU West', 'EU Central', 'AP Southeast', 'SA East'] as const;
export type Region = (typeof REGIONS)[number];

export type Health = 'operational' | 'degraded' | 'down';

export const SEVERITIES = ['critical', 'major', 'minor', 'maintenance'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const INCIDENT_STATUSES = ['investigating', 'identified', 'monitoring', 'resolved'] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

export const ROLES = ['Owner', 'Admin', 'Responder', 'Viewer'] as const;
export type MemberRole = (typeof ROLES)[number];

export const CHANNELS = [
  { id: 'email', label: 'Email' },
  { id: 'sms', label: 'SMS' },
  { id: 'slack', label: 'Slack' },
  { id: 'pagerduty', label: 'PagerDuty' },
] as const;
export type Channel = (typeof CHANNELS)[number]['id'];

export const ALERT_EVENTS = [
  { id: 'monitor_down', label: 'Monitor down', description: 'An endpoint fails its checks.' },
  { id: 'monitor_degraded', label: 'Monitor degraded', description: 'Latency or error rate passes its threshold.' },
  { id: 'incident_opened', label: 'Incident opened', description: 'A new incident is created.' },
  { id: 'incident_resolved', label: 'Incident resolved', description: 'An incident is marked resolved.' },
] as const;
export type AlertEvent = (typeof ALERT_EVENTS)[number]['id'];

export interface Monitor {
  id: string;
  name: string;
  target: string;
  region: Region;
  group: string;
  health: Health;
  paused: boolean;
  latencyMs: number;
  p95Ms: number;
  intervalSec: number;
  /** Daily uptime percentages, oldest first. Empty until the first check runs. */
  history: number[];
}

export interface IncidentUpdate {
  id: string;
  at: string;
  status: IncidentStatus;
  message: string;
  author: string;
}

export interface Incident {
  id: string;
  title: string;
  severity: Severity;
  status: IncidentStatus;
  startedAt: string;
  serviceIds: string[];
  updates: IncidentUpdate[];
}

export interface EscalationStep {
  id: string;
  afterMinutes: number;
  target: string;
}

export interface EscalationPolicy {
  id: string;
  name: string;
  steps: EscalationStep[];
}

export interface Member {
  id: string;
  name: string;
  email: string;
  role: MemberRole;
}

export type AlertRouting = Record<AlertEvent, Channel[]>;

export interface Settings {
  routing: AlertRouting;
  webhookUrl: string;
  signingSecret: string;
  policies: EscalationPolicy[];
  activePolicyId: string;
  members: Member[];
}

export interface AppState {
  monitors: Monitor[];
  incidents: Incident[];
  settings: Settings;
}
