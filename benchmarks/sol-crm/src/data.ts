export const stages = [
  { name: 'Lead', rate: 10, color: 'slate' },
  { name: 'Qualified', rate: 30, color: 'blue' },
  { name: 'Proposal', rate: 60, color: 'violet' },
  { name: 'Negotiation', rate: 80, color: 'amber' },
  { name: 'Closed Won', rate: 100, color: 'green' },
] as const

export type Stage = (typeof stages)[number]['name']

export function stageInfo(stage: Stage) {
  return stages.find((item) => item.name === stage)!
}

export const owners = [
  { id: 'maya', name: 'Maya Chen', initials: 'MC', color: 'violet', title: 'Sales Director', role: 'Admin' },
  { id: 'jordan', name: 'Jordan Lee', initials: 'JL', color: 'blue', title: 'Account Executive', role: 'Member' },
  { id: 'samira', name: 'Samira Patel', initials: 'SP', color: 'amber', title: 'Account Executive', role: 'Member' },
  { id: 'alex', name: 'Alex Rivera', initials: 'AR', color: 'green', title: 'Customer Success Lead', role: 'Viewer' },
] as const

export type OwnerId = (typeof owners)[number]['id']
export type Account = {
  name: string
  initials: string
  industry: string
  size: string
  location: string
  website: string
  contact: { name: string; email: string; title: string; status: 'Active' | 'Prospect' | 'Inactive'; pastDeals: number }
}
export type Deal = {
  id: string
  account: string
  title: string
  value: number
  stage: Stage
  close: string
  owner: OwnerId
  tags: string[]
  tasks: { id: string; text: string; done: boolean }[]
}
export type Entry = { id: string; dealId: string; type: 'Note' | 'Call' | 'Stage change' | 'Deal created'; text: string; time: string; owner: OwnerId }

export const tags = ['Enterprise', 'Expansion', 'Security Review', 'Multi-Year'] as const

const rows: [string, string, string, number, Stage, string, OwnerId, string[], string, string, string, string, string][] = [
  ['Northstar Health', 'NH', 'Patient data integration', 154000, 'Lead', '2027-01-22', 'maya', ['Enterprise'], 'Healthcare', 'Boston, MA', 'Elena Brooks', 'VP, Clinical Operations', 'northstarhealth.example.com'],
  ['Velo', 'V', 'Sales enablement pilot', 8400, 'Lead', '2026-12-18', 'jordan', [], 'Logistics', 'Denver, CO', 'Owen Alvarez', 'Head of Sales', 'velo.example.com'],
  ['Cedar & Finch', 'CF', 'Retail analytics rollout', 92000, 'Lead', '2027-01-08', 'samira', ['Expansion'], 'Retail', 'Portland, OR', 'Naomi Price', 'Director of Analytics', 'cedarandfinch.example.com'],
  ['Brightline Solar', 'BS', 'Field service reporting', 48200, 'Lead', '2027-01-19', 'alex', [], 'Energy', 'Phoenix, AZ', 'Leo Martin', 'Operations Manager', 'brightlinesolar.example.com'],
  ['Harper Foods', 'HF', 'Supplier onboarding', 64000, 'Lead', '2027-01-28', 'maya', [], 'Food distribution', 'Madison, WI', 'Nia Coleman', 'Procurement Lead', 'harperfoods.example.com'],
  ['Ironwood Media', 'IM', 'Campaign operations suite', 110000, 'Lead', '2027-02-05', 'jordan', ['Multi-Year'], 'Media', 'New York, NY', 'Rosa Moran', 'Director of Marketing Operations', 'ironwoodmedia.example.com'],
  ['Meridian Financial', 'MF', 'Risk operations platform', 180000, 'Qualified', '2027-01-15', 'samira', ['Security Review'], 'Financial services', 'Chicago, IL', 'Daniel Okafor', 'Head of Operational Risk', 'meridianfinancial.example.com'],
  ['Atlas Freight', 'AF', 'Fleet analytics adoption', 76000, 'Qualified', '2026-12-21', 'alex', ['Expansion'], 'Logistics', 'Memphis, TN', 'Avery Scott', 'Fleet Systems Manager', 'atlasfreight.example.com'],
  ['Bloomfield Labs', 'BL', 'Lab workflow integration', 72000, 'Qualified', '2027-01-12', 'maya', [], 'Life sciences', 'San Diego, CA', 'Priya Raman', 'Director of Laboratory Systems', 'bloomfieldlabs.example.com'],
  ['Redwood Networks', 'RN', 'Network assurance program', 128000, 'Qualified', '2027-01-28', 'jordan', ['Enterprise'], 'Telecommunications', 'San Jose, CA', 'Evan Romero', 'VP, Infrastructure', 'redwoodnetworks.example.com'],
  ['Praxis Robotics', 'PR', 'Production reporting', 96000, 'Qualified', '2027-02-02', 'samira', [], 'Robotics', 'Pittsburgh, PA', 'June Ito', 'Manufacturing Systems Lead', 'praxisrobotics.example.com'],
  ['Juniper Works', 'JW', 'Customer support migration', 48000, 'Qualified', '2027-02-11', 'alex', [], 'Software', 'Austin, TX', 'Jamie Ward', 'Head of Support', 'juniperworks.example.com'],
  ['Continental Precision Aerospace Manufacturing Corporation', 'CP', 'Global procurement modernization', 320000, 'Proposal', '2027-01-29', 'maya', ['Enterprise', 'Multi-Year'], 'Aerospace manufacturing', 'Wichita, KS', 'Katherine Montgomery', 'Director of Global Procurement', 'continental-precision-aerospace.example.com'],
  ['LumenGrid', 'LG', 'Operations platform rollout', 99400, 'Proposal', '2026-12-23', 'jordan', ['Security Review'], 'Utilities', 'Houston, TX', 'Gabriel Flores', 'VP, Grid Operations', 'lumengrid.example.com'],
  ['Westlake Therapeutics', 'WT', 'Research data platform', 142000, 'Proposal', '2027-01-14', 'samira', ['Enterprise'], 'Biotechnology', 'Cambridge, MA', 'Amelia Foster', 'Head of Research Systems', 'westlaketherapeutics.example.com'],
  ['Fieldstone Capital', 'FC', 'Portfolio reporting upgrade', 86000, 'Proposal', '2027-01-20', 'alex', ['Expansion'], 'Asset management', 'Charlotte, NC', 'Miles Howard', 'VP, Portfolio Operations', 'fieldstonecapital.example.com'],
  ['Portside Uniforms', 'PU', 'Inventory planning platform', 78000, 'Proposal', '2027-01-22', 'maya', [], 'Manufacturing', 'Baltimore, MD', 'Jules Moreno', 'Director of Inventory', 'portsideuniforms.example.com'],
  ['Sable Insurance', 'SI', 'Claims operations modernization', 120000, 'Proposal', '2027-02-04', 'jordan', ['Security Review'], 'Insurance', 'Hartford, CT', 'Morgan Hayes', 'Claims Operations VP', 'sableinsurance.example.com'],
  ['Pioneer Systems', 'PS', 'Enterprise renewal and expansion', 235000, 'Negotiation', '2026-12-16', 'samira', ['Expansion', 'Multi-Year'], 'Software', 'Seattle, WA', 'Caleb Thompson', 'Chief Operating Officer', 'pioneersystems.example.com'],
  ['Orchard Bank', 'OB', 'Compliance automation', 168000, 'Negotiation', '2026-12-22', 'maya', ['Security Review'], 'Banking', 'New York, NY', 'Mina Shah', 'Chief Compliance Officer', 'orchardbank.example.com'],
  ['Forge Industrial', 'FI', 'Multi-site deployment', 112000, 'Negotiation', '2027-01-08', 'jordan', ['Enterprise'], 'Industrial equipment', 'Detroit, MI', 'Luca Rossi', 'Director of Manufacturing', 'forgeindustrial.example.com'],
  ['Alder Bio', 'AB', 'Clinical operations workspace', 96000, 'Negotiation', '2027-01-13', 'alex', [], 'Biotechnology', 'San Francisco, CA', 'Sofia Reyes', 'Clinical Systems Lead', 'alderbio.example.com'],
  ['Mariner Hotels', 'MH', 'Group sales expansion', 72000, 'Negotiation', '2027-01-18', 'samira', ['Expansion'], 'Hospitality', 'Miami, FL', 'Cameron King', 'Head of Group Sales', 'marinerhotels.example.com'],
  ['Granite Materials', 'GM', 'Distributor operations platform', 184000, 'Negotiation', '2027-01-26', 'alex', ['Enterprise'], 'Building materials', 'Salt Lake City, UT', 'Drew Brooks', 'VP, Distribution', 'granitematerials.example.com'],
  ['Evergreen Energy', 'EE', 'Commercial reporting rollout', 114000, 'Closed Won', '2026-12-04', 'jordan', ['Enterprise'], 'Renewable energy', 'Boulder, CO', 'Taylor Green', 'Director of Commercial Systems', 'evergreenenergy.example.com'],
  ['Mosaic Studio', 'MS', 'Team workspace expansion', 36000, 'Closed Won', '2026-12-02', 'alex', ['Expansion'], 'Design services', 'Los Angeles, CA', 'Ivy Kim', 'Operations Director', 'mosaicstudio.example.com'],
  ['Summit Distribution', 'SD', 'Warehouse analytics', 84500, 'Closed Won', '2026-11-25', 'maya', [], 'Wholesale', 'Columbus, OH', 'Emmett Lake', 'VP, Warehousing', 'summitdistribution.example.com'],
  ['Cobalt Secure', 'CS', 'Partner onboarding platform', 62000, 'Closed Won', '2026-11-20', 'samira', ['Multi-Year'], 'Cybersecurity', 'Arlington, VA', 'Adrian Bell', 'Director of Partnerships', 'cobaltsecure.example.com'],
]

export const accounts: Account[] = rows.map(([name, initials, , , stage, , , , industry, location, contact, title, domain], index) => ({
  name, initials, industry, location,
  size: index === 12 ? '5,001–10,000 employees' : index % 3 === 0 ? '501–1,000 employees' : '51–200 employees',
  website: index === 12 ? 'https://procurement.continental-precision-aerospace.example.com/vendor-portal/rfp-2026' : 'https://' + domain,
  contact: {
    name: contact,
    email: contact.toLowerCase().replaceAll(' ', '.') + '@' + domain,
    title,
    status: stage === 'Lead' ? 'Prospect' : 'Active',
    pastDeals: index === 12 ? 13 : 0,
  },
}))

accounts.push({
  name: 'Tern Advisory', initials: 'TA', industry: 'Consulting', location: 'Minneapolis, MN', size: '11–50 employees',
  website: 'https://ternadvisory.example.com',
  contact: { name: 'Quinn Sullivan', email: 'quinn.sullivan@ternadvisory.example.com', title: 'Managing Partner', status: 'Inactive', pastDeals: 0 },
})

export function accountInfo(name: string) {
  return accounts.find((account) => account.name === name)!
}

export function ownerInfo(id: OwnerId) {
  return owners.find((owner) => owner.id === id)!
}

export function initialTasks(stage: Stage): Deal['tasks'] {
  return [
    { id: 'discovery', text: 'Confirm business goals with the primary contact', done: stage !== 'Lead' },
    { id: 'scope', text: 'Review scope and success criteria', done: stage === 'Negotiation' || stage === 'Closed Won' },
    { id: 'signoff', text: 'Confirm the decision date and approval process', done: stage === 'Closed Won' },
  ]
}

export const initialDeals: Deal[] = rows.map(([account, , title, value, stage, close, owner, dealTags], index) => ({
  id: String(index + 1), account, title, value, stage, close, owner, tags: dealTags, tasks: initialTasks(stage),
}))

export const initialEntries: Entry[] = [
  { id: 'a1', dealId: '13', type: 'Note', text: 'Katherine confirmed that procurement will review the proposal with finance next week.', time: '2026-12-06T15:30:00Z', owner: 'maya' },
  { id: 'a2', dealId: '19', type: 'Call', text: 'Pioneer approved the account expansion. Legal will review the updated term sheet.', time: '2026-12-05T17:00:00Z', owner: 'samira' },
  { id: 'a3', dealId: '25', type: 'Stage change', text: 'Moved Evergreen Energy from Negotiation to Closed Won.', time: '2026-12-04T14:00:00Z', owner: 'jordan' },
]
