import type {
  Agent,
  AutomationRule,
  Category,
  Customer,
  Plan,
  Priority,
  Ticket,
  TicketStatus,
} from "./types";
import { NOW_MS, slaTargetMinutes } from "./format";

/** Small seeded PRNG (mulberry32) so the dataset is identical on every load. */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = createRng(20261206);
const pick = <T,>(items: readonly T[]): T => items[Math.floor(rand() * items.length)]!;
const between = (min: number, max: number): number => min + Math.floor(rand() * (max - min + 1));

export const AGENTS: Agent[] = [
  {
    id: "agent-1",
    name: "Maya Chen",
    email: "maya.chen@deskflow.io",
    role: "Admin",
    permissions: { viewTickets: true, replyToTickets: true, deleteTickets: true, manageAutomations: true, manageBilling: true },
  },
  {
    id: "agent-2",
    name: "Jordan Reyes",
    email: "jordan.reyes@deskflow.io",
    role: "Agent",
    permissions: { viewTickets: true, replyToTickets: true, deleteTickets: false, manageAutomations: false, manageBilling: false },
  },
  {
    id: "agent-3",
    name: "Priya Natarajan",
    email: "priya.n@deskflow.io",
    role: "Agent",
    permissions: { viewTickets: true, replyToTickets: true, deleteTickets: false, manageAutomations: true, manageBilling: false },
  },
  {
    id: "agent-4",
    name: "Liam O'Connor",
    email: "liam.oconnor@deskflow.io",
    role: "Agent",
    permissions: { viewTickets: true, replyToTickets: true, deleteTickets: false, manageAutomations: false, manageBilling: false },
  },
  {
    id: "agent-5",
    name: "Sofia Almeida",
    email: "sofia.almeida@deskflow.io",
    role: "Viewer",
    permissions: { viewTickets: true, replyToTickets: false, deleteTickets: false, manageAutomations: false, manageBilling: false },
  },
];

const FIRST_NAMES = ["Ava", "Ben", "Carmen", "Dev", "Elena", "Farid", "Grace", "Hiro", "Isla", "Jonas", "Kira", "Leo", "Mei", "Nadia", "Oscar", "Paula", "Quinn", "Ravi", "Sana", "Tomas", "Uma", "Victor", "Wren", "Yusuf"];
const LAST_NAMES = ["Abbott", "Brooks", "Castillo", "Dubois", "Eriksen", "Fischer", "Gupta", "Holm", "Ivanova", "Jensen", "Kowalski", "Lindqvist", "Moreau", "Novak", "Okafor", "Park", "Rossi", "Silva", "Tanaka", "Underwood", "Varga", "Walsh", "Xu", "Yilmaz"];
const COMPANIES = ["Northwind Labs", "Brightline Health", "Harbor & Pine", "Kestrel Logistics", "Lumen Works", "Atlas Dental Group", "Verdant Foods", "Pixelstone Studio", "Orbit Analytics", "Cobalt Retail", "Meridian Legal", "Tallgrass Energy", "Ironbridge Motors", "Foxglove Bakery", "Summit Cloud", "Quarry Books", "Bluefin Marine", "Redwood Credit", "Sable & Co", "Juniper Travel", "Granite Insurance", "Helix Biotech", "Marlow Fitness", "Paper Crane Media"];
const PLANS: Plan[] = ["Free", "Starter", "Growth", "Enterprise"];

export const CUSTOMERS: Customer[] = COMPANIES.map((company, i) => {
  const name = `${FIRST_NAMES[i]} ${LAST_NAMES[i]}`;
  const domain = company.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 12) + ".com";
  const signupDaysAgo = between(20, 900);
  return {
    id: `cust-${String(i + 1).padStart(3, "0")}`,
    name,
    email: `${FIRST_NAMES[i]!.toLowerCase()}.${LAST_NAMES[i]!.toLowerCase()}@${domain}`,
    company,
    plan: i % 7 === 0 ? "Enterprise" : i % 3 === 0 ? "Growth" : i % 4 === 0 ? "Free" : i % 5 === 0 ? "Starter" : pick(PLANS),
    signedUpAt: new Date(NOW_MS - signupDaysAgo * 86400000).toISOString(),
  };
});

const SUBJECTS: Record<Category, string[]> = {
  Billing: [
    "Invoice shows duplicate seat charge",
    "Need VAT number added to receipts",
    "Upgrade to Growth plan not reflected",
    "Refund request for unused annual months",
  ],
  Technical: [
    "Dashboard charts stop loading after login",
    "Webhook deliveries failing with 502",
    "CSV export truncates at 500 rows",
    "Mobile app crashes when opening attachments",
    "Search returns no results for archived tickets",
  ],
  Account: [
    "Cannot reset password, link expired",
    "Add teammate with Viewer role",
    "Two-factor codes not arriving by SMS",
    "Transfer workspace ownership",
  ],
  "Feature request": [
    "Support bulk close for spam tickets",
    "Add Slack notifications for breached SLAs",
    "Allow custom fields on ticket forms",
    "Dark mode for the customer portal",
  ],
  Integration: [
    "Salesforce sync skips contacts without email",
    "Zapier trigger fires twice per ticket",
    "Shopify order lookup returns wrong customer",
    "Jira link does not update ticket status",
  ],
};

const CATEGORIES = Object.keys(SUBJECTS) as Category[];
const PRIORITIES: Priority[] = ["Low", "Normal", "Normal", "High", "High", "Urgent"];
const AGENT_REPLIES = [
  "Thanks for the details. I am looking into this now and will update you within the hour.",
  "I reproduced the issue on our side. A fix is in review, and I will confirm once it ships.",
  "Could you send a screenshot and the time it last worked? That helps us trace the cause.",
  "I updated your billing record. You should see the change on your next invoice.",
  "Good news: the sync is running again. Please check your dashboard and tell me if anything is still missing.",
];
const CUSTOMER_OPENERS = [
  "Hi team, this started happening after yesterday's update. Our operations group is blocked until it is fixed.",
  "Hello, I need help with the following. It is time sensitive because we close our month-end on Friday.",
  "We noticed the problem this morning. Please advise on next steps when you can.",
  "Quick question, but it is blocking a customer demo later today.",
];

const TICKET_COUNT = 56;
const tickets: Ticket[] = [];

for (let i = 0; i < TICKET_COUNT; i += 1) {
  const category = pick(CATEGORIES);
  const priority = pick(PRIORITIES);
  const customer = pick(CUSTOMERS);
  const createdMsAgo = Math.floor(rand() * 7 * 24 * 60) + 5; // minutes ago, up to 7 days
  const createdMs = NOW_MS - createdMsAgo * 60000;
  const target = slaTargetMinutes(priority);
  const responded = rand() < 0.82;
  const rawResponse = Math.round(target * (0.12 + rand() * 1.5));
  const firstResponseMinutes = responded && rawResponse <= createdMsAgo ? rawResponse : null;

  let status: TicketStatus = "Open";
  if (firstResponseMinutes !== null) {
    status = rand() < 0.45 ? "Solved" : rand() < 0.5 ? "Pending" : "Open";
  }

  const assignee = rand() < 0.1 ? "Unassigned" : pick(AGENTS.slice(0, 4)).name;
  const messages: Ticket["messages"] = [
    {
      id: `m-${i}-0`,
      author: customer.name,
      role: "customer",
      body: `${pick(CUSTOMER_OPENERS)} ${pick(SUBJECTS[category])}.`,
      sentAt: new Date(createdMs).toISOString(),
    },
  ];
  if (firstResponseMinutes !== null) {
    messages.push({
      id: `m-${i}-1`,
      author: assignee === "Unassigned" ? "Support Team" : assignee,
      role: "agent",
      body: pick(AGENT_REPLIES),
      sentAt: new Date(createdMs + firstResponseMinutes * 60000).toISOString(),
    });
  }
  if (status === "Solved" && rand() < 0.5 && firstResponseMinutes !== null) {
    const followUpMs = Math.min(createdMs + (firstResponseMinutes + 90) * 60000, NOW_MS);
    messages.push({
      id: `m-${i}-2`,
      author: customer.name,
      role: "customer",
      body: "Thanks, that resolved it for us.",
      sentAt: new Date(followUpMs).toISOString(),
    });
  }

  tickets.push({
    id: `DF-${1040 + i}`,
    subject: pick(SUBJECTS[category]),
    customerEmail: customer.email,
    priority,
    status,
    category,
    assignee,
    createdAt: new Date(createdMs).toISOString(),
    slaDueAt: new Date(createdMs + target * 60000).toISOString(),
    firstResponseMinutes,
    csat: status === "Solved" && rand() < 0.7 ? between(3, 5) : null,
    messages,
  });
}

export const SEED_TICKETS: Ticket[] = tickets.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

export const AUTOMATIONS: AutomationRule[] = [
  {
    id: "rule-1",
    name: "Urgent tickets route to Tier 2",
    trigger: "Ticket created",
    conditions: ["Priority is Urgent", "Plan is Enterprise or Growth"],
    action: "Assign to Tier 2 queue and page on-call agent",
    enabled: true,
  },
  {
    id: "rule-2",
    name: "Billing questions go to Finance",
    trigger: "Ticket created",
    conditions: ["Category is Billing"],
    action: "Assign to Finance group and set status Pending",
    enabled: true,
  },
  {
    id: "rule-3",
    name: "Warn 30 minutes before SLA breach",
    trigger: "SLA timer updated",
    conditions: ["First response due in 30 minutes", "No agent reply yet"],
    action: "Send Slack alert to #support-escalations",
    enabled: true,
  },
  {
    id: "rule-4",
    name: "Auto-close solved tickets after 72 hours",
    trigger: "Scheduled, hourly",
    conditions: ["Status is Solved", "No customer reply for 72 hours"],
    action: "Set status to Closed and send CSAT survey",
    enabled: false,
  },
  {
    id: "rule-5",
    name: "Tag integration errors",
    trigger: "Message received",
    conditions: ["Body contains 'webhook' or 'sync'", "Category is Integration"],
    action: "Add tag integration-incident",
    enabled: true,
  },
  {
    id: "rule-6",
    name: "Route enterprise accounts to account managers",
    trigger: "Ticket created",
    conditions: ["Customer plan is Enterprise"],
    action: "Assign to account owner and copy manager",
    enabled: false,
  },
];

export const SEED_CUSTOMERS = CUSTOMERS;
export const SEED_AGENTS = AGENTS;
