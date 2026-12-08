export type NavTab = 'endpoints' | 'deliveries' | 'catalog' | 'settings';

export type ThemeMode = 'light' | 'dark';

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
  avgLatencyMs: number;
  deliveries24h: number;
  signingSecret: string;
  createdAt: string;
  lastTriggeredAt: string;
}

export type DeliveryStatusCategory = 'all' | '2xx' | '4xx' | '5xx';

export interface WebhookDelivery {
  id: string;
  eventType: string;
  endpointId: string;
  endpointName: string;
  endpointUrl: string;
  httpStatus: number;
  durationMs: number;
  timestamp: string;
  attempt: number;
  maxAttempts: number;
  requestHeaders: Record<string, string>;
  payload: Record<string, unknown>;
  responseHeaders: Record<string, string>;
  responseBody: string;
  replayedFromId?: string;
}

export type EventCategory = 'Payments' | 'Identity' | 'Orders' | 'Subscriptions' | 'System';

export interface EventSchemaDefinition {
  id: string;
  name: string;
  category: EventCategory;
  version: string;
  description: string;
  subscriberCount: number;
  avgPayloadBytes: number;
  schema: Record<string, unknown>;
  samplePayload: Record<string, unknown>;
}

export type RetryBackoffPolicy = 'exponential' | 'linear' | 'fibonacci' | 'fixed';

export interface ApiKeyRecord {
  id: string;
  label: string;
  prefix: string;
  maskedValue: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string;
  revoked: boolean;
}

export interface GatewaySettings {
  retryPolicy: RetryBackoffPolicy;
  maxRetries: number;
  initialDelaySeconds: number;
  rateLimitRps: number;
  burstCapacity: number;
  timeoutMs: number;
  alerts: {
    endpointDegraded: boolean;
    consecutiveFailures: boolean;
    latencySpike: boolean;
    dailyDigest: boolean;
    slackChannel: string;
    pagerDutyEnabled: boolean;
  };
}
