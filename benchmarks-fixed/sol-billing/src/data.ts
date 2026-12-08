export const workspaces = ['Acme Studio', 'Acme Sandbox'] as const
export type Workspace = typeof workspaces[number]
export const statuses = ['Paid', 'Open', 'Past Due', 'Void'] as const
export type Status = typeof statuses[number]
export type Invoice = {
  id: string
  company: string
  email: string
  amount: number
  seats: number
  status: Status
  due: string
  color: string
  credits: { amount: number; reason: string; note: string }[]
  refunded: number
  reminders: number
}

const invoiceRows: [string, string, number, number, Status, string, string][] = [
  ['Kestrel', 'billing@kestrel.design', 4900, 1, 'Paid', '2026-12-06', 'violet'],
  ['Northstar Consolidated Industrial Logistics & Freight Holdings LLC', 'accounts.payable.northamerica@northstar-industrial-holdings.example.com', 14820075, 240, 'Open', '2026-12-15', 'blue'],
  ['株式会社ミライテック', 'keiri@mirai-tech.example.jp', 1245000, 48, 'Paid', '2026-12-05', 'rose'],
  ['Common Ground Coffee Co.', 'finance@commonground.coffee', 14700, 3, 'Past Due', '2026-12-02', 'amber'],
  ['Signal House', 'ap@signalhouse.io', 238000, 28, 'Paid', '2026-12-03', 'teal'],
  ['Alpine Robotics GmbH', 'buchhaltung@alpine-robotics.de', 864000, 72, 'Open', '2026-12-12', 'blue'],
  ['Juniper & Finch', 'bills@juniperandfinch.com', 89000, 12, 'Void', '2026-12-01', 'violet'],
  ['Mosaic Health Network', 'billing@mosaichealth.org', 447500, 50, 'Past Due', '2026-11-28', 'rose'],
  ['Intercontinental Renewable Energy Research Cooperative', 'accounts.payable.emea@intercontinental-renewable-research.example.org', 2950000, 156, 'Paid', '2026-11-27', 'amber'],
  ['Pine', 'hello@pine.studio', 4900, 1, 'Paid', '2026-11-26', 'teal'],
  ['Société d’Architecture Belvédère', 'comptabilite@belvedere.fr', 71600, 8, 'Open', '2026-12-17', 'blue'],
  ['Goodform Digital', 'billing@goodform.dev', 52500, 7, 'Void', '2026-11-24', 'violet'],
  ['Trillium Supply Partners', 'operations@trilliumsupply.com', 1074600, 108, 'Paid', '2026-11-23', 'teal'],
  ['Estúdio Horizonte São Paulo', 'financeiro@estudiohorizonte.com.br', 29400, 6, 'Past Due', '2026-11-22', 'rose'],
  ['Orchard Analytics', 'payables@orchardanalytics.io', 219900, 25, 'Paid', '2026-11-21', 'amber'],
  ['Vector Scientific Instruments', 'accounts@vectorscientific.co.uk', 604500, 65, 'Open', '2026-12-20', 'blue'],
  ['Little Light', 'ops@littlelight.studio', 9800, 2, 'Paid', '2026-11-19', 'violet'],
  ['Atlas Water District', 'invoices@atlaswater.example.gov', 720500, 90, 'Past Due', '2026-11-17', 'teal'],
]

export const invoices: Invoice[] = invoiceRows.map(([company, email, amount, seats, status, due, color], index) => ({
  id: `INV-2026-${1084 - index}`, company, email, amount, seats, status, due, color,
  credits: [], refunded: 0, reminders: 0,
}))

export const roles = ['Owner', 'Billing admin', 'Analyst', 'Viewer'] as const
export type Role = typeof roles[number]
export type Member = { id: string; name: string; email: string; role: Role; lastActive: string; color: string }
export const members: Member[] = [
  { id: '1', name: 'Olivia Martin', email: 'olivia@acmestudio.co', role: 'Owner', lastActive: 'Dec 6, 2026, 10:42 AM', color: 'violet' },
  { id: '2', name: 'Marcus Chen', email: 'marcus.chen@acmestudio.co', role: 'Billing admin', lastActive: 'Dec 6, 2026, 9:18 AM', color: 'blue' },
  { id: '3', name: 'Priya Shah', email: 'priya.shah@acmestudio.co', role: 'Billing admin', lastActive: 'Dec 5, 2026, 4:51 PM', color: 'rose' },
  { id: '4', name: 'James O’Connor', email: 'james.oconnor@acmestudio.co', role: 'Analyst', lastActive: 'Dec 4, 2026, 2:09 PM', color: 'amber' },
  { id: '5', name: 'Nadia Ferreira', email: 'nadia.ferreira@acmestudio.co', role: 'Viewer', lastActive: 'Dec 3, 2026, 11:30 AM', color: 'teal' },
  { id: '6', name: 'Theo Park', email: 'theo.park@acmestudio.co', role: 'Analyst', lastActive: 'Dec 1, 2026, 3:44 PM', color: 'blue' },
]

export const plans = [
  { name: 'Starter', price: 4900, seats: 10, features: ['10 team seats', 'Invoices and payment reminders', 'Email support'] },
  { name: 'Growth', price: 19900, seats: 50, features: ['50 team seats', 'Revenue and retention reporting', 'Priority email support'] },
  { name: 'Enterprise', price: 79900, seats: 250, features: ['250 team seats', 'Custom billing controls', 'Dedicated account support'] },
] as const
export type Plan = typeof plans[number]['name']

export const periods = ['7d', '30d', '90d', 'YTD'] as const
export type Period = typeof periods[number]
export const metrics = {
  '7d': { mrr: 14736500, active: 408, pastDue: 12, retention: 113.6, changes: ['2.4%', '6', '2', '0.8 pp'], days: ['Nov 30', 'Dec 2', 'Dec 4', 'Dec 6'], values: [138, 140, 139, 143, 144, 145, 149] },
  '30d': { mrr: 14892050, active: 412, pastDue: 14, retention: 114.2, changes: ['8.2%', '24', '3', '2.1 pp'], days: ['Nov 7', 'Nov 12', 'Nov 18', 'Nov 24', 'Nov 30', 'Dec 6'], values: [107, 108, 113, 111, 116, 115, 121, 123, 120, 126, 126, 132, 130, 136, 135, 140, 142, 141, 146, 149] },
  '90d': { mrr: 14258750, active: 396, pastDue: 21, retention: 111.8, changes: ['16.7%', '58', '6', '4.5 pp'], days: ['Sep 8', 'Sep 30', 'Oct 22', 'Nov 13', 'Dec 6'], values: [103, 106, 110, 109, 116, 120, 124, 122, 129, 130, 138, 143] },
  YTD: { mrr: 13468025, active: 378, pastDue: 32, retention: 109.6, changes: ['28.4%', '102', '9', '6.8 pp'], days: ['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Dec'], values: [81, 85, 86, 90, 96, 95, 108, 111, 116, 121, 128, 135] },
}

export const money = (amount: number) => new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD',
}).format(amount / 100)
export const dateLabel = (date: string) => new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
}).format(new Date(date))
export const availableCredit = (invoice: Invoice) =>
  invoice.amount - invoice.refunded - invoice.credits.reduce((total, credit) => total + credit.amount, 0)

export function invoiceTotals(invoice: Invoice) {
  const subtotal = Math.round(invoice.amount / 1.08)
  const base = Math.round(subtotal * 0.8)
  return { subtotal, base, extra: subtotal - base, tax: invoice.amount - subtotal }
}
