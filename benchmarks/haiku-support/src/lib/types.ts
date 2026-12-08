export type Priority = "Low" | "Normal" | "High" | "Urgent";
export type TicketStatus = "Open" | "Pending" | "Solved";
export type Category = "Billing" | "Technical" | "Account" | "Feature request" | "Integration";
export type Plan = "Free" | "Starter" | "Growth" | "Enterprise";
export type AgentRole = "Admin" | "Agent" | "Viewer";
export type PermissionKey = "viewTickets" | "replyToTickets" | "deleteTickets" | "manageAutomations" | "manageBilling";

export interface Message {
  id: string;
  author: string;
  role: "customer" | "agent";
  body: string;
  sentAt: string;
}

export interface Ticket {
  id: string;
  subject: string;
  customerEmail: string;
  priority: Priority;
  status: TicketStatus;
  category: Category;
  assignee: string;
  createdAt: string;
  /** Time by which the first response must arrive. */
  slaDueAt: string;
  /** Minutes from creation to first agent reply, or null if none yet. */
  firstResponseMinutes: number | null;
  csat: number | null;
  messages: Message[];
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  company: string;
  plan: Plan;
  signedUpAt: string;
}

export interface AutomationRule {
  id: string;
  name: string;
  trigger: string;
  conditions: string[];
  action: string;
  enabled: boolean;
}

export interface Agent {
  id: string;
  name: string;
  email: string;
  role: AgentRole;
  permissions: Record<PermissionKey, boolean>;
}

export interface NewTicketInput {
  subject: string;
  customerEmail: string;
  priority: Priority;
  category: Category;
}
