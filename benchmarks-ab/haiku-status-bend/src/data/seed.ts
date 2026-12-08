import type { AppData, Incident, Member, Monitor, MonitorStatus, Routing, ServiceGroup } from '../types';
import { ago, HOUR, MINUTE } from '../lib/clock';

/** Small deterministic PRNG (mulberry32) so seed history never changes between loads. */
function createRng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

interface HistoryOptions {
  seed: number;
  faultChance: number;
  faultDepth: number;
  /** Values forced onto the most recent days, newest last. */
  tail?: number[];
}

export function buildHistory({ seed, faultChance, faultDepth, tail = [] }: HistoryOptions): number[] {
  const rng = createRng(seed);
  const days = Array.from({ length: 30 }, () => {
    if (rng() < faultChance) {
      return Math.round((100 - rng() * faultDepth) * 100) / 100;
    }
    return 100;
  });
  tail.forEach((value, index) => {
    days[days.length - tail.length + index] = value;
  });
  return days;
}

interface MonitorSeed extends Omit<Monitor, 'status' | 'paused' | 'history'> {
  faultChance: number;
  faultDepth: number;
  seed: number;
  tail?: number[];
  paused?: boolean;
  status: MonitorStatus;
}

const MONITOR_SEEDS: MonitorSeed[] = [
  { id: 'mon-orders', name: 'Orders API', protocol: 'HTTPS', target: 'https://api.northwind.example/v2/orders/health', region: 'US East', group: 'Core API', intervalSeconds: 30, latencyMs: 142, p95Ms: 310, status: 'operational', faultChance: 0.03, faultDepth: 4, seed: 11 },
  { id: 'mon-catalog', name: 'Catalog API', protocol: 'HTTPS', target: 'https://api.northwind.example/v2/catalog/health', region: 'US East', group: 'Core API', intervalSeconds: 30, latencyMs: 98, p95Ms: 190, status: 'operational', faultChance: 0.02, faultDepth: 2, seed: 12 },
  { id: 'mon-checkout', name: 'Checkout service', protocol: 'HTTPS', target: 'https://checkout.northwind.example/healthz', region: 'EU West', group: 'Core API', intervalSeconds: 30, latencyMs: 421, p95Ms: 780, status: 'degraded', faultChance: 0.12, faultDepth: 3, tail: [99.2, 98.7, 98.9], seed: 13 },
  { id: 'mon-webhooks', name: 'Webhook relay', protocol: 'HTTPS', target: 'https://hooks.northwind.example/status', region: 'EU Central', group: 'Core API', intervalSeconds: 60, latencyMs: 203, p95Ms: 402, status: 'operational', faultChance: 0.05, faultDepth: 2, seed: 14 },
  { id: 'mon-storefront-us', name: 'Storefront (US)', protocol: 'HTTPS', target: 'https://www.northwind.example/', region: 'US West', group: 'Customer web', intervalSeconds: 60, latencyMs: 268, p95Ms: 455, status: 'operational', faultChance: 0.02, faultDepth: 1, seed: 15 },
  { id: 'mon-storefront-eu', name: 'Storefront (EU)', protocol: 'HTTPS', target: 'https://shop.northwind.example/', region: 'EU Central', group: 'Customer web', intervalSeconds: 60, latencyMs: 176, p95Ms: 289, status: 'operational', faultChance: 0.02, faultDepth: 1, seed: 16 },
  { id: 'mon-cdn', name: 'Image CDN', protocol: 'HTTPS', target: 'https://cdn.northwind.example/healthz', region: 'AP Southeast', group: 'Customer web', intervalSeconds: 30, latencyMs: 64, p95Ms: 121, status: 'operational', faultChance: 0.06, faultDepth: 2, seed: 17 },
  { id: 'mon-sso', name: 'SSO login', protocol: 'HTTPS', target: 'https://auth.northwind.example/.well-known/openid-configuration', region: 'US East', group: 'Identity', intervalSeconds: 30, latencyMs: 0, p95Ms: 0, status: 'down', faultChance: 0.09, faultDepth: 6, tail: [97.4, 96.1, 91.8], seed: 18 },
  { id: 'mon-token', name: 'Token refresh', protocol: 'HTTPS', target: 'https://auth.northwind.example/oauth/token', region: 'EU West', group: 'Identity', intervalSeconds: 30, latencyMs: 124, p95Ms: 261, status: 'operational', faultChance: 0.02, faultDepth: 1, seed: 19 },
  { id: 'mon-ledger', name: 'Ledger replica', protocol: 'TCP', target: 'ledger-replica.internal:5432', region: 'AP Northeast', group: 'Data pipeline', intervalSeconds: 60, latencyMs: 38, p95Ms: 74, status: 'operational', faultChance: 0.04, faultDepth: 3, seed: 20 },
  { id: 'mon-queue', name: 'Event queue', protocol: 'TCP', target: 'queue.northwind.example:9092', region: 'US East', group: 'Data pipeline', intervalSeconds: 60, latencyMs: 19, p95Ms: 44, status: 'operational', faultChance: 0.05, faultDepth: 2, seed: 21 },
  { id: 'mon-analytics', name: 'Analytics ingest', protocol: 'HTTPS', target: 'https://ingest.metrics.northwind.example/v1/health', region: 'SA East', group: 'Data pipeline', intervalSeconds: 120, latencyMs: 712, p95Ms: 1320, status: 'degraded', faultChance: 0.14, faultDepth: 5, tail: [99.6, 98.1, 97.3], seed: 22 },
  { id: 'mon-mail', name: 'Transactional email', protocol: 'TCP', target: 'mail.northwind.example:587', region: 'US West', group: 'Core API', intervalSeconds: 300, latencyMs: 91, p95Ms: 166, status: 'operational', faultChance: 0.03, faultDepth: 2, paused: true, seed: 23 },
];

function buildMonitors(): Monitor[] {
  return MONITOR_SEEDS.map(({ faultChance, faultDepth, tail, seed, paused = false, ...rest }) => ({
    ...rest,
    paused,
    history: buildHistory({ seed, faultChance, faultDepth, tail }),
  }));
}

const INCIDENTS: Incident[] = [
  {
    id: 'inc-2041',
    code: 'INC-2041',
    title: 'Checkout latency elevated in EU West',
    severity: 'major',
    status: 'monitoring',
    serviceIds: ['mon-checkout'],
    startedAt: ago(2 * HOUR + 20 * MINUTE),
    updates: [
      { id: 'u-2041-1', at: ago(2 * HOUR + 20 * MINUTE), status: 'investigating', author: 'Ben Okafor', message: 'p95 latency on checkout rose above 700 ms. Investigating the payment-token cache.' },
      { id: 'u-2041-2', at: ago(1 * HOUR + 45 * MINUTE), status: 'identified', author: 'Ben Okafor', message: 'Cache node in eu-west-1b is evicting keys early. Rolling the node out of the pool.' },
      { id: 'u-2041-3', at: ago(1 * HOUR + 5 * MINUTE), status: 'monitoring', author: 'Chloe Park', message: 'Node drained. Latency is back near 400 ms. Watching for one more hour.' },
    ],
  },
  {
    id: 'inc-2040',
    code: 'INC-2040',
    title: 'SSO login failures for SAML tenants',
    severity: 'critical',
    status: 'investigating',
    serviceIds: ['mon-sso'],
    startedAt: ago(38 * MINUTE),
    updates: [
      { id: 'u-2040-1', at: ago(38 * MINUTE), status: 'investigating', author: 'Ana Ruiz', message: 'Users see HTTP 503 at the SSO entry point for SAML tenants. Paging identity on-call.' },
      { id: 'u-2040-2', at: ago(12 * MINUTE), status: 'investigating', author: 'Dev Patel', message: 'Discovery document returns 503 from the us-east-1 origin. Checking the load balancer target group.' },
    ],
  },
  {
    id: 'inc-2039',
    code: 'INC-2039',
    title: 'Analytics ingest delayed in SA East',
    severity: 'minor',
    status: 'identified',
    serviceIds: ['mon-analytics'],
    startedAt: ago(6 * HOUR),
    updates: [
      { id: 'u-2039-1', at: ago(6 * HOUR), status: 'investigating', author: 'Dev Patel', message: 'Event batches arrive 4 to 6 minutes late in sa-east-1.' },
      { id: 'u-2039-2', at: ago(5 * HOUR + 10 * MINUTE), status: 'identified', author: 'Dev Patel', message: 'Consumer group lag caused by a shard split. Scaling consumers. Data is not lost.' },
    ],
  },
  {
    id: 'inc-2038',
    code: 'INC-2038',
    title: 'Image CDN cache miss spike',
    severity: 'minor',
    status: 'resolved',
    serviceIds: ['mon-cdn'],
    startedAt: ago(1 * 24 * HOUR + 3 * HOUR),
    updates: [
      { id: 'u-2038-1', at: ago(1 * 24 * HOUR + 3 * HOUR), status: 'investigating', author: 'Elena Novak', message: 'Cache hit ratio dropped to 61% in ap-southeast-2.' },
      { id: 'u-2038-2', at: ago(1 * 24 * HOUR), status: 'resolved', author: 'Elena Novak', message: 'Origin header change reverted. Hit ratio is back above 96%.' },
    ],
  },
  {
    id: 'inc-2037',
    code: 'INC-2037',
    title: 'Orders API 5xx burst',
    severity: 'critical',
    status: 'resolved',
    serviceIds: ['mon-orders', 'mon-catalog'],
    startedAt: ago(3 * 24 * HOUR + 2 * HOUR),
    updates: [
      { id: 'u-2037-1', at: ago(3 * 24 * HOUR + 2 * HOUR), status: 'investigating', author: 'Ana Ruiz', message: 'Orders API returned 502 for about 9% of requests.' },
      { id: 'u-2037-2', at: ago(3 * 24 * HOUR + 1 * HOUR), status: 'identified', author: 'Ana Ruiz', message: 'A bad release exhausted the database connection pool.' },
      { id: 'u-2037-3', at: ago(3 * 24 * HOUR), status: 'resolved', author: 'Ana Ruiz', message: 'Rolled back to the previous release. Error rate is 0.02%.' },
    ],
  },
  {
    id: 'inc-2036',
    code: 'INC-2036',
    title: 'Planned failover: ledger replica',
    severity: 'minor',
    status: 'resolved',
    serviceIds: ['mon-ledger'],
    startedAt: ago(6 * 24 * HOUR),
    updates: [
      { id: 'u-2036-1', at: ago(6 * 24 * HOUR), status: 'monitoring', author: 'Chloe Park', message: 'Maintenance window started. Ledger replica failover in progress.' },
      { id: 'u-2036-2', at: ago(6 * 24 * HOUR - 40 * MINUTE), status: 'resolved', author: 'Chloe Park', message: 'Failover complete. No customer impact recorded.' },
    ],
  },
];

const MEMBERS: Member[] = [
  { id: 'mem-ana', name: 'Ana Ruiz', email: 'ana.ruiz@northwind.example', role: 'Owner', lastActiveAt: ago(14 * MINUTE) },
  { id: 'mem-ben', name: 'Ben Okafor', email: 'ben.okafor@northwind.example', role: 'Admin', lastActiveAt: ago(26 * MINUTE) },
  { id: 'mem-chloe', name: 'Chloe Park', email: 'chloe.park@northwind.example', role: 'Editor', lastActiveAt: ago(2 * HOUR) },
  { id: 'mem-dev', name: 'Dev Patel', email: 'dev.patel@northwind.example', role: 'Editor', lastActiveAt: ago(5 * HOUR) },
  { id: 'mem-elena', name: 'Elena Novak', email: 'elena.novak@northwind.example', role: 'Viewer', lastActiveAt: ago(1 * 24 * HOUR) },
];

const ROUTING: Routing = {
  Email: { critical: true, major: true, minor: false },
  Slack: { critical: true, major: true, minor: true },
  SMS: { critical: true, major: false, minor: false },
  PagerDuty: { critical: true, major: true, minor: false },
};

export function createSeedData(): AppData {
  return {
    monitors: buildMonitors(),
    incidents: INCIDENTS,
    members: MEMBERS,
    routing: ROUTING,
    escalation: 'standard',
    autoIncidents: true,
    quietHours: false,
    webhookUrl: 'https://hooks.northwind.example/pulsecheck/v1/ingest',
    signingSecret: 'demo_sig_7fK3qLx2aV8mNp4RtZ1yW6cB',
  };
}

export const SERVICE_GROUPS: ServiceGroup[] = ['Core API', 'Customer web', 'Identity', 'Data pipeline'];
