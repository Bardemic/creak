export type NavView = 'endpoints' | 'deliveries' | 'catalog' | 'settings';

export type Theme = 'light' | 'dark';

export type EndpointStatus = 'active' | 'disabled' | 'degraded';

export interface WebhookEndpoint {
  id: string;
  name: string;
  url: string;
  description: string;
  events: string[];
  enabled: boolean;
  status: EndpointStatus;
  deliveryRate: number;
  deliveries24h: number;
  avgLatencyMs: number;
  secret: string;
  createdAt: string;
  lastTriggeredAt: string;
}

export type DeliveryStatusCategory = 'all' | '2xx' | '4xx' | '5xx';

export interface DeliveryAttempt {
  id: string;
  endpointId: string;
  endpointName: string;
  endpointUrl: string;
  eventType: string;
  httpStatus: number;
  durationMs: number;
  timestamp: string;
  attempt: number;
  maxAttempts: number;
  requestHeaders: Record<string, string>;
  payload: Record<string, unknown>;
  responseBody: string;
  replayedFromId?: string;
}

export type EventCategory = 'All' | 'Billing' | 'Orders' | 'Customers' | 'Security' | 'System';

export interface EventSchema {
  id: string;
  name: string;
  category: Exclude<EventCategory, 'All'>;
  version: string;
  description: string;
  subscriberCount: number;
  schema: Record<string, unknown>;
  samplePayload: Record<string, unknown>;
}

export type RetryPolicy = 'exponential' | 'linear' | 'fixed';

export interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  token: string;
  scope: 'read-only' | 'full-access' | 'ingest-only';
  createdAt: string;
  lastUsedAt: string;
  revoked: boolean;
}

export interface AlertPreferences {
  endpointDegraded: boolean;
  highFailureRate: boolean;
  rateLimitExceeded: boolean;
  weeklyDigest: boolean;
  slackChannel: string;
  alertEmail: string;
}

export interface GatewaySettings {
  retryPolicy: RetryPolicy;
  maxRetries: number;
  initialDelaySeconds: number;
  rateLimitRps: number;
  burstLimit: number;
  timeoutMs: number;
  alerts: AlertPreferences;
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone?: 'success' | 'info' | 'warning';
}
