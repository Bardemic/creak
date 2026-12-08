import type {
  AppState,
  Health,
  Incident,
  IncidentStatus,
  Monitor,
  Region,
  Settings,
  Severity,
} from '../types';

/** The signed-in user for this demo console. */
export const CURRENT_USER = 'Dana Okafor';

/** Small seeded PRNG so the demo data is stable between reloads. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildHistory(random: () => number, dipChance: number, maxDip: number): number[] {
  return Array.from({ length: 30 }, () => {
    let value = 100 - random() * 0.05;
    if (random() < dipChance) value -= random() * maxDip;
    return Math.round(Math.max(value, 0) * 100) / 100;
  });
}

interface MonitorSeed {
  id: string;
  name: string;
  target: string;
  region: Region;
  group: string;
  health: Health;
  paused?: boolean;
  latencyMs: number;
  p95Ms: number;
  intervalSec: number;
  dipChance: number;
  maxDip: number;
}

const MONITOR_SEEDS: MonitorSeed[] = [
  { id: 'mon-api', name: 'Public API', target: 'https://api.pulsecheck.app/v1/health', region: 'US East', group: 'Core API', health: 'operational', latencyMs: 84, p95Ms: 212, intervalSec: 30, dipChance: 0.05, maxDip: 0.4 },
  { id: 'mon-webhooks', name: 'Webhook dispatcher', target: 'https://hooks.pulsecheck.app/ping', region: 'EU Central', group: 'Core API', health: 'degraded', latencyMs: 310, p95Ms: 890, intervalSec: 60, dipChance: 0.25, maxDip: 1.2 },
  { id: 'mon-ingest', name: 'Metrics ingest', target: 'ingest.pulsecheck.app:443', region: 'US East', group: 'Data', health: 'operational', latencyMs: 58, p95Ms: 143, intervalSec: 30, dipChance: 0.03, maxDip: 0.2 },
  { id: 'mon-search', name: 'Search index', target: 'https://search.pulsecheck.app/_cluster/health', region: 'EU West', group: 'Data', health: 'degraded', latencyMs: 644, p95Ms: 1210, intervalSec: 60, dipChance: 0.3, maxDip: 1.5 },
  { id: 'mon-postgres', name: 'Postgres replica', target: 'db-replica-1.internal:5432', region: 'AP Southeast', group: 'Data', health: 'operational', latencyMs: 22, p95Ms: 61, intervalSec: 30, dipChance: 0.02, maxDip: 0.1 },
  { id: 'mon-dashboard', name: 'Dashboard app', target: 'https://app.pulsecheck.app', region: 'US East', group: 'Web', health: 'operational', latencyMs: 142, p95Ms: 336, intervalSec: 60, dipChance: 0.05, maxDip: 0.3 },
  { id: 'mon-marketing', name: 'Marketing site', target: 'https://www.pulsecheck.app', region: 'EU West', group: 'Web', health: 'operational', latencyMs: 96, p95Ms: 201, intervalSec: 300, dipChance: 0.02, maxDip: 0.2 },
  { id: 'mon-status', name: 'Public status page', target: 'https://status.pulsecheck.app', region: 'SA East', group: 'Web', health: 'operational', latencyMs: 188, p95Ms: 402, intervalSec: 60, dipChance: 0.03, maxDip: 0.3 },
  { id: 'mon-auth', name: 'Auth service', target: 'https://auth.pulsecheck.app/healthz', region: 'US West', group: 'Identity', health: 'operational', latencyMs: 73, p95Ms: 165, intervalSec: 30, dipChance: 0.04, maxDip: 0.3 },
  { id: 'mon-billing', name: 'Billing API', target: 'https://billing.pulsecheck.app/health', region: 'US East', group: 'Identity', health: 'operational', latencyMs: 121, p95Ms: 289, intervalSec: 60, dipChance: 0.05, maxDip: 0.4 },
  { id: 'mon-sms', name: 'SMS gateway', target: 'https://sms.pulsecheck.app/status', region: 'EU Central', group: 'Notifications', health: 'down', latencyMs: 2400, p95Ms: 3100, intervalSec: 30, dipChance: 0.35, maxDip: 4 },
  { id: 'mon-email', name: 'Email relay', target: 'smtp.pulsecheck.app:587', region: 'US West', group: 'Notifications', health: 'operational', paused: true, latencyMs: 49, p95Ms: 118, intervalSec: 60, dipChance: 0.02, maxDip: 0.2 },
  { id: 'mon-cdn', name: 'Edge CDN', target: 'https://cdn.pulsecheck.app/favicon.ico', region: 'AP Southeast', group: 'Edge', health: 'operational', latencyMs: 34, p95Ms: 77, intervalSec: 60, dipChance: 0.02, maxDip: 0.1 },
];

function seedMonitors(): Monitor[] {
  const random = createRandom(42);
  return MONITOR_SEEDS.map((seed) => ({
    id: seed.id,
    name: seed.name,
    target: seed.target,
    region: seed.region,
    group: seed.group,
    health: seed.health,
    paused: seed.paused ?? false,
    latencyMs: seed.latencyMs,
    p95Ms: seed.p95Ms,
    intervalSec: seed.intervalSec,
    history: buildHistory(random, seed.dipChance, seed.maxDip),
  }));
}

function seedIncidents(now: number): Incident[] {
  const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

  const update = (id: string, minutes: number, status: IncidentStatus, message: string, author: string) => ({
    id,
    at: ago(minutes),
    status,
    message,
    author,
  });

  const incident = (
    id: string,
    title: string,
    severity: Severity,
    status: IncidentStatus,
    startedMinutes: number,
    serviceIds: string[],
    updates: ReturnType<typeof update>[],
  ): Incident => ({ id, title, severity, status, startedAt: ago(startedMinutes), serviceIds, updates });

  return [
    incident('inc-sms', 'SMS delivery failures in EU Central', 'major', 'identified', 190, ['mon-sms'], [
      update('inc-sms-1', 190, 'investigating', 'Requests to the SMS gateway in EU Central are timing out. We are investigating.', 'Priya Raman'),
      update('inc-sms-2', 120, 'identified', 'A connection pool setting changed in the last deploy. Rolling back the change.', 'Marcus Chen'),
      update('inc-sms-3', 40, 'identified', 'Rollback is 60% complete. Delivery retries continue to drain the queue.', 'Priya Raman'),
    ]),
    incident('inc-search', 'Search index under load', 'minor', 'investigating', 55, ['mon-search'], [
      update('inc-search-1', 55, 'investigating', 'Query latency is rising in EU West. Shards are rebalancing across nodes.', 'Jonas Weber'),
    ]),
    incident('inc-webhooks', 'Webhook retries elevated', 'minor', 'identified', 300, ['mon-webhooks'], [
      update('inc-webhooks-1', 300, 'investigating', 'Delivery retries rose for EU Central endpoints.', 'Marcus Chen'),
      update('inc-webhooks-2', 210, 'identified', 'A slow receiver is causing a queue backlog. Scaling workers to clear it.', 'Marcus Chen'),
    ]),
    incident('inc-auth', 'Login latency spike', 'major', 'resolved', 60 * 48, ['mon-auth'], [
      update('inc-auth-1', 60 * 48, 'investigating', 'p95 login latency passed 1.5 s in US West.', 'Lee Park'),
      update('inc-auth-2', 60 * 47 - 10, 'identified', 'Cache node eviction storm. Failing over to the standby cluster.', 'Jonas Weber'),
      update('inc-auth-3', 60 * 45, 'resolved', 'Latency is back at baseline. Root cause is documented in the post-incident review.', 'Dana Okafor'),
    ]),
    incident('inc-api', 'Elevated 5xx errors in US East', 'critical', 'resolved', 60 * 26, ['mon-api', 'mon-dashboard'], [
      update('inc-api-1', 60 * 26, 'investigating', 'Error rate on the public API exceeded 2% in US East.', 'Marcus Chen'),
      update('inc-api-2', 60 * 25 - 30, 'identified', 'A bad deploy reached the gateway pool. Rolling back.', 'Marcus Chen'),
      update('inc-api-3', 60 * 24, 'resolved', 'Error rate is below 0.1%. Monitoring confirmed for 30 minutes.', 'Dana Okafor'),
    ]),
    incident('inc-maintenance', 'Scheduled maintenance: replica upgrade', 'maintenance', 'resolved', 60 * 24 * 5, ['mon-postgres'], [
      update('inc-maintenance-1', 60 * 24 * 5, 'monitoring', 'Upgrade window opened. The replica is offline for about 20 minutes.', 'Lee Park'),
      update('inc-maintenance-2', 60 * 24 * 5 - 25, 'resolved', 'Upgrade complete. Replica lag is back to normal.', 'Lee Park'),
    ]),
  ];
}

function seedSettings(): Settings {
  const random = createRandom(7);
  const hex = Array.from({ length: 32 }, () => Math.floor(random() * 16).toString(16)).join('');

  return {
    routing: {
      monitor_down: ['email', 'sms', 'pagerduty', 'slack'],
      monitor_degraded: ['slack'],
      incident_opened: ['slack', 'pagerduty', 'email'],
      incident_resolved: ['email', 'slack'],
    },
    webhookUrl: 'https://hooks.pulsecheck.app/v1/receivers/acme-ops-7f3a9c',
    signingSecret: `demo_sig_${hex}`,
    policies: [
      {
        id: 'pol-default',
        name: 'Default: primary on-call',
        steps: [
          { id: 'step-1', afterMinutes: 0, target: 'Primary on-call (PagerDuty)' },
          { id: 'step-2', afterMinutes: 10, target: 'Secondary on-call' },
          { id: 'step-3', afterMinutes: 30, target: 'Engineering manager' },
        ],
      },
      {
        id: 'pol-fast',
        name: 'Core API: fast escalation',
        steps: [
          { id: 'step-4', afterMinutes: 0, target: 'Primary on-call (PagerDuty)' },
          { id: 'step-5', afterMinutes: 5, target: 'Secondary on-call' },
          { id: 'step-6', afterMinutes: 15, target: 'Platform lead' },
        ],
      },
      {
        id: 'pol-business',
        name: 'Business hours only',
        steps: [
          { id: 'step-7', afterMinutes: 0, target: 'Support queue (Slack #ops)' },
          { id: 'step-8', afterMinutes: 30, target: 'On-call engineer' },
        ],
      },
    ],
    activePolicyId: 'pol-default',
    members: [
      { id: 'mem-dana', name: 'Dana Okafor', email: 'dana@acme.example', role: 'Owner' },
      { id: 'mem-marcus', name: 'Marcus Chen', email: 'marcus@acme.example', role: 'Admin' },
      { id: 'mem-priya', name: 'Priya Raman', email: 'priya@acme.example', role: 'Responder' },
      { id: 'mem-jonas', name: 'Jonas Weber', email: 'jonas@acme.example', role: 'Responder' },
      { id: 'mem-lee', name: 'Lee Park', email: 'lee@acme.example', role: 'Viewer' },
    ],
  };
}

export function createInitialState(): AppState {
  const now = Date.now();
  return {
    monitors: seedMonitors(),
    incidents: seedIncidents(now),
    settings: seedSettings(),
  };
}
