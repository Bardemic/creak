export const severities = ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'] as const
export type Severity = typeof severities[number]
export type Status = 'Triggered' | 'Acknowledged' | 'Mitigated' | 'Resolved'

export const people = [
  { name: 'Maya Chen', email: 'maya.chen@signalops.io', zone: 'America/Los_Angeles', slack: '@maya', phone: '+1 415 555 0132', bg: '#d9e1fb', skin: '#df9e77', hair: '#2d2337', shirt: '#5567a6' },
  { name: 'Jordan Lee', email: 'jordan.lee@signalops.io', zone: 'America/Chicago', slack: '@jordan', phone: '+1 312 555 0186', bg: '#e6d9fc', skin: '#bb7856', hair: '#2e2536', shirt: '#6a4f91' },
  { name: 'Priya Shah', email: 'priya.shah@signalops.io', zone: 'Europe/London', slack: '@priya', phone: '+44 20 7946 0139', bg: '#fae4cb', skin: '#b87b54', hair: '#30262a', shirt: '#95663e' },
  { name: 'Alex Rivera', email: 'alex.rivera@signalops.io', zone: 'America/New_York', slack: '@alex', phone: '+1 646 555 0172', bg: '#d0ede6', skin: '#d39b78', hair: '#4c3327', shirt: '#39776e' },
  { name: 'Sam Okafor', email: 'sam.okafor@signalops.io', zone: 'Europe/Berlin', slack: '@sam', phone: '+49 30 555 0188', bg: '#f6dadd', skin: '#995b42', hair: '#292435', shirt: '#875a76' },
  { name: 'Nina Park', email: 'nina.park@signalops.io', zone: 'Asia/Seoul', slack: '@nina', phone: '+82 2 555 0146', bg: '#d7e9fa', skin: '#e1a887', hair: '#2c313e', shirt: '#557e9e' },
] as const

export const services = [
  { slug: 'checkout-payments-gateway-us-east-1-primary', name: 'Checkout Gateway', team: 'Payments', uptime: 99.91, latency: 241, icon: 'credit', color: 'violet', urls: ['/v2/checkout', '/v2/payments/authorize'] },
  { slug: 'payments-webhook-processor-prod', name: 'Payments Webhooks', team: 'Payments', uptime: 99.95, latency: 83, icon: 'branch', color: 'blue', urls: ['/v1/webhooks/deliver', '/v1/webhooks/retry'] },
  { slug: 'auth-session-edge-worker', name: 'Auth Session Edge', team: 'Identity', uptime: 99.97, latency: 57, icon: 'shield', color: 'teal', urls: ['/v1/session/refresh', '/v1/session/verify'] },
  { slug: 'search-indexer-eu-central-1', name: 'Search Indexer', team: 'Search', uptime: 99.93, latency: 198, icon: 'search', color: 'orange', urls: ['/v1/index/write', '/v1/index/status'] },
  { slug: 'edge-dns-resolver-prod', name: 'Edge DNS Resolver', team: 'Platform', uptime: 99.99, latency: 19, icon: 'globe', color: 'blue', urls: ['/dns-query', '/health/ready'] },
  { slug: 'notification-dispatcher-prod', name: 'Notification Dispatcher', team: 'Messaging', uptime: 99.98, latency: 104, icon: 'bell', color: 'violet', urls: ['/v1/notifications/send', '/v1/notifications/status'] },
  { slug: 'inventory-sync-worker-prod', name: 'Inventory Sync', team: 'Commerce', uptime: 99.99, latency: 128, icon: 'layers', color: 'teal', urls: ['/v1/inventory/sync', '/v1/inventory/changes'] },
  { slug: 'public-api-gateway-prod', name: 'Public API Gateway', team: 'Platform', uptime: 99.96, latency: 142, icon: 'activity', color: 'orange', urls: ['/v3/requests', '/health/ready'] },
] as const

export type TimelineEvent = { id: string; at: number; title: string; text: string; type: 'alert' | 'person' | 'note' | 'check'; severity?: Severity }
export type Incident = {
  id: string
  title: string
  service: number
  severity: Severity
  status: Status
  responder: number | null
  startedAt: number
  resolvedAt?: number
  customers: number
  events: TimelineEvent[]
}

type IncidentSeed = [number, string, number, Severity, Status, number | null, number, number, string]
const seeds: IncidentSeed[] = [
  [1042, 'Checkout API error rate spike', 0, 'SEV-1', 'Triggered', 0, 862, 12400, 'HTTP 5xx crossed 5% for 3 minutes in us-east-1.'],
  [1041, 'Elevated HTTP 502 Bad Gateway errors on checkout-payments-gateway-us-east-1-primary after canary rollout v4.18.2-rc7', 0, 'SEV-1', 'Acknowledged', 1, 1488, 3200, 'Canary error budget depleted after the 10% rollout.'],
  [1040, 'Webhook delivery backlog growing', 1, 'SEV-2', 'Acknowledged', 2, 2167, 764, 'Oldest delivery exceeded 120 seconds.'],
  [1039, 'Session refresh failures on edge', 2, 'SEV-2', 'Triggered', null, 2712, 48, 'Token refresh failures crossed 2% in two edge regions.'],
  [1038, 'DNS timeout', 4, 'SEV-3', 'Mitigated', 3, 3879, 1, 'One tenant reported intermittent DNS lookup failures.'],
  [1037, 'Search indexing lag in EU Central', 3, 'SEV-3', 'Acknowledged', 4, 4955, 210, 'Index lag reached 9 minutes in eu-central-1.'],
  [1036, 'Inventory sync retries above baseline', 6, 'SEV-4', 'Triggered', 5, 6960, 16, 'Retry volume crossed the daily threshold.'],
  [1035, 'Duplicate push notifications', 5, 'SEV-3', 'Resolved', 5, 15541, 327, 'Duplicate delivery IDs appeared in the push queue.'],
  [1034, 'Public API requests throttled', 7, 'SEV-2', 'Resolved', 3, 21905, 1860, 'Rate limiting affected requests below the published quota.'],
  [1033, 'Search replicas failed readiness checks', 3, 'SEV-3', 'Resolved', 4, 29218, 84, 'Two replicas failed readiness during a shard move.'],
  [1032, 'Webhook signatures rejected after key rotation', 1, 'SEV-2', 'Resolved', 2, 38142, 513, 'Verification rejected signatures from the prior active key.'],
  [1031, 'Expired session cache entries', 2, 'SEV-4', 'Resolved', 0, 48825, 12, 'Cache entries persisted after session expiry.'],
  [1030, 'Inventory snapshot export stalled', 6, 'SEV-3', 'Resolved', 1, 64420, 36, 'Snapshot export paused during a storage maintenance window.'],
  [1029, 'Edge resolver certificate renewal delay', 4, 'SEV-4', 'Resolved', 3, 80210, 0, 'Certificate renewal exceeded its scheduled window.'],
]

export function makeIncidents(now: number): Incident[] {
  return seeds.map(([number, title, service, severity, status, responder, age, customers, description]) => {
    const id = 'INC-' + number
    const startedAt = now - age * 1000
    const resolvedAt = status === 'Resolved' ? startedAt + 38 * 60_000 : undefined
    const events: TimelineEvent[] = [
      { id: id + '-triggered', at: startedAt, title: 'Alert triggered', text: description, type: 'alert' },
    ]
    if (responder !== null) {
      events.unshift({ id: id + '-paged', at: startedAt + 60_000, title: 'On-call engineer paged', text: people[responder].name + ' received a page.', type: 'person' })
    }
    if (status === 'Acknowledged' || status === 'Mitigated') {
      events.unshift({ id: id + '-ack', at: startedAt + 258_000, title: 'Incident acknowledged', text: 'The responder is investigating the alert.', type: 'check' })
    }
    if (status === 'Mitigated') {
      events.unshift({ id: id + '-mitigated', at: startedAt + 780_000, title: 'Impact mitigated', text: 'Traffic moved to healthy resolvers. Monitoring continues.', type: 'check' })
    }
    if (resolvedAt !== undefined) {
      events.unshift({ id: id + '-resolved', at: resolvedAt, title: 'Incident resolved', text: 'Metrics returned to normal and the responder closed the incident.', type: 'check' })
    }
    return { id, title, service, severity, status, responder, startedAt, resolvedAt, customers, events }
  })
}

export const rotations = [
  { name: 'Platform Engineering', services: 'Public API Gateway · Edge DNS Resolver', primary: 3, secondary: 4, hours: '08:00–20:00 UTC' },
  { name: 'Payments & Commerce', services: 'Checkout Gateway · Payments Webhooks · Inventory Sync', primary: 0, secondary: 1, hours: '12:00–00:00 UTC' },
  { name: 'Product Infrastructure', services: 'Auth Session Edge · Search Indexer · Notification Dispatcher', primary: 2, secondary: 5, hours: '00:00–12:00 UTC' },
]

export type Rule = {
  id: number
  name: string
  service: number
  severity: Severity
  condition: string
  enabled: boolean
}

export const initialRules: Rule[] = [
  { id: 1, name: 'Checkout error rate above 5%', service: 0, severity: 'SEV-1', condition: 'HTTP 5xx > 5% for 3 minutes', enabled: true },
  { id: 2, name: 'Webhook delivery lag', service: 1, severity: 'SEV-2', condition: 'Oldest queued event > 120s for 5 minutes', enabled: true },
  { id: 3, name: 'Search indexing delay', service: 3, severity: 'SEV-3', condition: 'Indexing lag > 8 minutes', enabled: true },
  { id: 4, name: 'Inventory retry volume', service: 6, severity: 'SEV-4', condition: 'Retries > 60 in 10 minutes', enabled: false },
  { id: 5, name: 'Session refresh failures', service: 2, severity: 'SEV-2', condition: 'Token refresh failure rate > 2%', enabled: true },
]
