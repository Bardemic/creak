export type PipelineStatus = 'Healthy' | 'Failed' | 'Delayed' | 'Running' | 'Scheduled'
export type Pipeline = {
  id: string
  name: string
  detail: string
  status: PipelineStatus
  source: string
  target: string
  schedule: string
  lastRun: string
  duration: string
  rows: string
  owner: string
}
export type QueryStatus = 'Completed' | 'Running' | 'Failed' | 'Queued'
export type Query = {
  id: string
  name: string
  user: string
  tier: string
  duration: string
  scanned: string
  status: QueryStatus
  started: string
  sql: string
}
export type Table = {
  name: string
  schema: string
  description: string
  owner: string
  rows: string
  size: string
  freshness: string
  tags: string[]
  columns: [name: string, type: string, description: string][]
}
export type Warehouse = {
  name: string
  tier: string
  region: string
  provider: string
  status: 'Running' | 'Suspended'
  utilization: number
  usage: string
}

export const warehouseSeed: Warehouse[] = [
  { name: 'compute-prod', tier: 'Large', region: 'US East (N. Virginia)', provider: 'Snowflake', status: 'Running', utilization: 68, usage: '6.4 cr / hr' },
  { name: 'analytics-wh', tier: 'Medium', region: 'US East (N. Virginia)', provider: 'Snowflake', status: 'Running', utilization: 34, usage: '2.1 cr / hr' },
  { name: 'dev-sandbox', tier: 'X-Small', region: 'US West (Oregon)', provider: 'Snowflake', status: 'Suspended', utilization: 0, usage: '0 cr / hr' },
]

export const pipelineSeed: Pipeline[] = [
  { id: 'p01', name: 'orders_ingestion', detail: 'Commerce transactions', status: 'Healthy', source: 'PostgreSQL', target: 'raw.orders', schedule: 'Every 15 min', lastRun: '10:30 UTC', duration: '1m 42s', rows: '128,490', owner: 'Commerce' },
  { id: 'p02', name: 'orders_daily', detail: 'Daily order aggregates', status: 'Failed', source: 'dbt', target: 'mart.orders_daily', schedule: 'Daily at 09:00', lastRun: '09:14 UTC', duration: '48s', rows: '0', owner: 'Commerce' },
  { id: 'p03', name: 'stripe_to_warehouse', detail: 'Payment event ingestion', status: 'Delayed', source: 'Stripe', target: 'raw.stripe_events', schedule: 'Every 30 min', lastRun: '08:42 UTC', duration: '4m 18s', rows: '18,261', owner: 'Finance' },
  { id: 'p04', name: 'customer_360', detail: 'Unified customer model', status: 'Healthy', source: 'dbt', target: 'analytics.customer_360', schedule: 'Every hour', lastRun: '10:00 UTC', duration: '3m 09s', rows: '492,016', owner: 'Data Platform' },
  { id: 'p05', name: 'product_events', detail: 'Product usage events', status: 'Running', source: 'Segment', target: 'raw.product_events', schedule: 'Every 15 min', lastRun: '10:41 UTC', duration: '32s', rows: '64,302', owner: 'Product' },
  { id: 'p06', name: 'marketing_attribution', detail: 'Multi-touch attribution', status: 'Healthy', source: 'dbt', target: 'analytics.attribution', schedule: 'Every 6 hours', lastRun: '06:00 UTC', duration: '2m 21s', rows: '216,304', owner: 'Growth' },
  { id: 'p07', name: 'usage_rollup', detail: 'Hourly account usage', status: 'Healthy', source: 'dbt', target: 'mart.usage_hourly', schedule: 'Every hour', lastRun: '10:05 UTC', duration: '58s', rows: '95,280', owner: 'Product' },
  { id: 'p08', name: 'subscription_mrr', detail: 'Recurring revenue model', status: 'Healthy', source: 'PostgreSQL', target: 'mart.subscription_mrr', schedule: 'Daily at 07:00', lastRun: '07:00 UTC', duration: '1m 05s', rows: '48,612', owner: 'Finance' },
]

export const incidents = [
  { title: 'Schema drift detected', table: 'mart.orders_daily', check: 'Schema validation', severity: 'Critical', time: 'Today, 09:14', status: 'Open', pipeline: 'p02' },
  { title: 'Freshness SLA breached', table: 'raw.stripe_events', check: 'Freshness', severity: 'Warning', time: 'Today, 08:42', status: 'Investigating', pipeline: 'p03' },
  { title: 'Null rate above threshold', table: 'analytics.customer_360', check: 'Column quality', severity: 'Warning', time: 'Yesterday, 16:08', status: 'Resolved', pipeline: 'p04' },
]

export const catalog: Table[] = [
  {
    name: 'orders_daily', schema: 'mart', description: 'Daily order totals by market and sales channel.', owner: 'Commerce', rows: '2.84M', size: '1.24 GB', freshness: '24 hours', tags: ['Production', 'Commerce'],
    columns: [['order_date', 'DATE', 'UTC date of the order'], ['market', 'VARCHAR', 'Customer market code'], ['channel', 'VARCHAR', 'Sales channel'], ['order_count', 'INTEGER', 'Number of confirmed orders'], ['gross_revenue', 'DECIMAL(18,2)', 'Revenue before refunds'], ['loaded_at', 'TIMESTAMP', 'Time this row entered the warehouse']],
  },
  {
    name: 'customer_360', schema: 'analytics', description: 'Unified profiles for customers across orders, billing, and product activity.', owner: 'Data Platform', rows: '492.02K', size: '842 MB', freshness: '1 hour', tags: ['Production', 'PII'],
    columns: [['customer_id', 'VARCHAR', 'Unique customer ID'], ['account_id', 'VARCHAR', 'Parent account ID'], ['email', 'VARCHAR', 'Primary email address'], ['lifetime_value', 'DECIMAL(18,2)', 'Total net revenue'], ['last_seen_at', 'TIMESTAMP', 'Most recent product activity']],
  },
  {
    name: 'stripe_events', schema: 'raw', description: 'Payment, refund, and subscription events from Stripe.', owner: 'Finance', rows: '18.26M', size: '8.40 GB', freshness: '30 min', tags: ['Source', 'Finance'],
    columns: [['event_id', 'VARCHAR', 'Stripe event ID'], ['event_type', 'VARCHAR', 'Type of Stripe event'], ['object', 'VARIANT', 'Stripe object payload'], ['created_at', 'TIMESTAMP', 'Event creation time'], ['received_at', 'TIMESTAMP', 'Warehouse arrival time']],
  },
  {
    name: 'product_events', schema: 'raw', description: 'Product usage events from web and mobile clients.', owner: 'Product', rows: '246.1M', size: '112.6 GB', freshness: '15 min', tags: ['Source', 'Events'],
    columns: [['event_id', 'VARCHAR', 'Unique event ID'], ['user_id', 'VARCHAR', 'User who sent the event'], ['event_name', 'VARCHAR', 'Name of the product action'], ['properties', 'VARIANT', 'Event properties'], ['recorded_at', 'TIMESTAMP', 'Time of the product action']],
  },
  {
    name: 'subscription_mrr', schema: 'mart', description: 'Monthly recurring revenue by account and subscription plan.', owner: 'Finance', rows: '48.61K', size: '78 MB', freshness: '24 hours', tags: ['Production', 'Finance'],
    columns: [['account_id', 'VARCHAR', 'Account that owns the subscription'], ['month', 'DATE', 'First day of the reporting month'], ['plan', 'VARCHAR', 'Subscription plan name'], ['mrr', 'DECIMAL(18,2)', 'Monthly recurring revenue in USD']],
  },
  {
    name: 'attribution', schema: 'analytics', description: 'Marketing touchpoints and their share of each conversion.', owner: 'Growth', rows: '216.30K', size: '318 MB', freshness: '6 hours', tags: ['Marketing'],
    columns: [['conversion_id', 'VARCHAR', 'Unique conversion ID'], ['campaign_id', 'VARCHAR', 'Campaign that drove the touchpoint'], ['channel', 'VARCHAR', 'Marketing channel name'], ['credit', 'FLOAT', 'Share of the conversion assigned to this touchpoint']],
  },
  {
    name: 'usage_hourly', schema: 'mart', description: 'Hourly compute usage and request counts by account.', owner: 'Product', rows: '8.34M', size: '2.1 GB', freshness: '1 hour', tags: ['Production', 'Events'],
    columns: [['hour', 'TIMESTAMP', 'Start of the reporting hour'], ['account_id', 'VARCHAR', 'Account that used the resources'], ['requests', 'INTEGER', 'Count of requests'], ['compute_seconds', 'FLOAT', 'Total compute time in seconds']],
  },
]

export const querySeed: Query[] = [
  { id: 'q_9f31a', name: 'Revenue by sales channel', user: 'm.chen', tier: 'Large', duration: '1.28 s', scanned: '284 MB', status: 'Completed', started: '10:42:08', sql: "SELECT channel, SUM(gross_revenue) AS revenue\nFROM mart.orders_daily\nWHERE order_date >= CURRENT_DATE - INTERVAL '30 days'\nGROUP BY channel\nORDER BY revenue DESC;" },
  { id: 'q_9f329', name: 'Customer cohort analysis', user: 'a.patel', tier: 'Medium', duration: '3.84 s', scanned: '1.42 GB', status: 'Running', started: '10:42:05', sql: 'SELECT DATE_TRUNC(\'month\', last_seen_at) AS cohort,\n       COUNT(DISTINCT customer_id) AS customers\nFROM analytics.customer_360\nGROUP BY 1\nORDER BY 1 DESC;' },
  { id: 'q_9f2ed', name: 'Payment events summary', user: 'dbt-service', tier: 'Large', duration: '842 ms', scanned: '91 MB', status: 'Completed', started: '10:41:56', sql: 'SELECT event_type, COUNT(*) AS events\nFROM raw.stripe_events\nWHERE created_at >= CURRENT_DATE\nGROUP BY event_type;' },
  { id: 'q_9f1b2', name: 'Daily order validation', user: 'dbt-service', tier: 'Large', duration: '126 ms', scanned: '0 B', status: 'Failed', started: '10:41:31', sql: 'SELECT order_date, SUM(net_total) AS revenue\nFROM mart.orders_daily\nGROUP BY order_date;' },
  { id: 'q_9f197', name: 'Hourly product usage', user: 'j.wilson', tier: 'Medium', duration: '2.06 s', scanned: '636 MB', status: 'Completed', started: '10:41:12', sql: 'SELECT hour, SUM(requests) AS requests\nFROM mart.usage_hourly\nWHERE hour >= CURRENT_DATE\nGROUP BY hour\nORDER BY hour;' },
  { id: 'q_9f134', name: 'Top accounts by MRR', user: 's.lopez', tier: 'X-Small', duration: '—', scanned: '—', status: 'Queued', started: '10:40:58', sql: 'SELECT account_id, SUM(mrr) AS revenue\nFROM mart.subscription_mrr\nWHERE month = DATE_TRUNC(\'month\', CURRENT_DATE)\nGROUP BY account_id\nORDER BY revenue DESC\nLIMIT 100;' },
  { id: 'q_9f0d9', name: 'Campaign performance', user: 'a.patel', tier: 'Medium', duration: '684 ms', scanned: '46 MB', status: 'Completed', started: '10:40:32', sql: 'SELECT campaign_id, SUM(credit) AS conversions\nFROM analytics.attribution\nGROUP BY campaign_id\nORDER BY conversions DESC;' },
]

export const ranges = {
  '24 hours': {
    date: 'May 25, 2025',
    labels: ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00', '23:59'],
    credits: '184.6', queries: '48.2K', sla: '99.4%', freshness: '8m 24s', average: '1.28 s',
    changes: ['+4.2%', '+8.4%', '+0.3 pp', '−1m 12s'],
  },
  '7 days': {
    date: 'May 19 – 25, 2025',
    labels: ['May 19', 'May 20', 'May 21', 'May 22', 'May 23', 'May 24', 'May 25'],
    credits: '1,284.6', queries: '48.2K', sla: '99.4%', freshness: '8m 24s', average: '1.28 s',
    changes: ['+8.2%', '+12.5%', '+0.6 pp', '−2m 10s'],
  },
  '30 days': {
    date: 'Apr 26 – May 25, 2025',
    labels: ['Apr 26', 'Apr 30', 'May 5', 'May 10', 'May 15', 'May 20', 'May 25'],
    credits: '5,317.2', queries: '43.8K', sla: '99.1%', freshness: '9m 06s', average: '1.46 s',
    changes: ['+6.1%', '+9.7%', '+0.4 pp', '−1m 44s'],
  },
} as const
export type Range = keyof typeof ranges

export const querySeries: Record<Range, { volume: number[]; latency: number[] }> = {
  '7 days': {
    volume: [36, 34, 42, 40, 53, 51, 61, 52, 45, 46, 62, 67, 78, 69, 59, 57, 66, 59, 69, 73, 85, 76, 71, 65, 75, 71, 87, 80, 92, 78, 82],
    latency: [25, 23, 28, 24, 32, 39, 31, 30, 26, 29, 40, 43, 39, 46, 33, 32, 30, 40, 41, 51, 46, 44, 37, 35, 41, 37, 45, 54, 48, 50, 44],
  },
  '24 hours': {
    volume: [18, 17, 16, 13, 12, 11, 15, 22, 35, 48, 64, 68, 72, 80, 74, 63, 59, 67, 76, 85, 81, 76, 70, 60, 53, 48, 34, 28, 24, 22, 19],
    latency: [19, 20, 18, 18, 17, 14, 20, 23, 18, 30, 37, 34, 32, 44, 48, 40, 37, 38, 39, 49, 53, 47, 43, 39, 29, 27, 29, 26, 23, 21, 18],
  },
  '30 days': {
    volume: [31, 39, 28, 38, 44, 41, 50, 54, 47, 48, 43, 62, 65, 55, 49, 70, 65, 71, 79, 68, 64, 67, 83, 86, 76, 71, 67, 77, 86, 85, 91],
    latency: [27, 32, 28, 28, 41, 33, 39, 28, 32, 37, 32, 39, 44, 46, 42, 38, 49, 40, 42, 44, 41, 46, 53, 49, 46, 52, 56, 47, 47, 50, 49],
  },
}
