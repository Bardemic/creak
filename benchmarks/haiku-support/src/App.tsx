import { useCallback, useEffect, useState } from "react";
import { AutomationsView } from "./components/AutomationsView";
import { CustomersView } from "./components/CustomersView";
import { MoonIcon, PlusIcon, SunIcon } from "./components/Icons";
import { NewTicketModal } from "./components/NewTicketModal";
import { Sidebar, type View } from "./components/Sidebar";
import { SettingsView } from "./components/SettingsView";
import { TicketsView } from "./components/TicketsView";
import { NOW_ISO, NOW_MS, slaTargetMinutes } from "./lib/format";
import { AGENTS, CUSTOMERS, SEED_TICKETS } from "./lib/seed";
import { useTheme } from "./lib/theme";
import type { NewTicketInput, Ticket } from "./lib/types";

const VIEW_TITLES: Record<View, string> = {
  tickets: "Tickets",
  customers: "Customers",
  automations: "Automations",
  settings: "Settings",
};

/** The agent signed in to this demo console. */
const CURRENT_AGENT = AGENTS[0]!.name;

export default function App() {
  const [view, setView] = useState<View>("tickets");
  const [tickets, setTickets] = useState<Ticket[]>(SEED_TICKETS);
  const [isNewTicketOpen, setIsNewTicketOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const updateTicket = useCallback((id: string, patch: Partial<Ticket>) => {
    setTickets((current) => current.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  const addReply = useCallback((id: string, body: string) => {
    setTickets((current) =>
      current.map((t) => {
        if (t.id !== id) return t;
        // The first agent reply sets the first-response time and moves the ticket to Pending.
        const firstResponseMinutes =
          t.firstResponseMinutes ?? Math.max(1, Math.round((NOW_MS - Date.parse(t.createdAt)) / 60000));
        return {
          ...t,
          firstResponseMinutes,
          status: t.status === "Open" ? "Pending" : t.status,
          assignee: t.assignee === "Unassigned" ? CURRENT_AGENT : t.assignee,
          messages: [
            ...t.messages,
            {
              id: `${t.id}-reply-${t.messages.length}`,
              author: CURRENT_AGENT,
              role: "agent",
              body,
              sentAt: NOW_ISO,
            },
          ],
        };
      }),
    );
  }, []);

  const createTicket = useCallback(
    (input: NewTicketInput) => {
      const highest = tickets.reduce((max, t) => Math.max(max, Number(t.id.replace("DF-", ""))), 0);
      const id = `DF-${highest + 1}`;
      const target = slaTargetMinutes(input.priority);
      const ticket: Ticket = {
        id,
        subject: input.subject,
        customerEmail: input.customerEmail,
        priority: input.priority,
        status: "Open",
        category: input.category,
        assignee: "Unassigned",
        createdAt: NOW_ISO,
        slaDueAt: new Date(NOW_MS + target * 60000).toISOString(),
        firstResponseMinutes: null,
        csat: null,
        messages: [
          {
            id: `${id}-open`,
            author: input.customerEmail,
            role: "customer",
            body: input.subject,
            sentAt: NOW_ISO,
          },
        ],
      };
      setTickets((current) => [ticket, ...current]);
      setIsNewTicketOpen(false);
      setToast(`${id} created for ${input.customerEmail}.`);
      setView("tickets");
    },
    [tickets],
  );

  const closeNewTicket = useCallback(() => setIsNewTicketOpen(false), []);

  return (
    <div className="app">
      <Sidebar activeView={view} onNavigate={setView} />

      <div className="main">
        <header className="topbar">
          <h1 className="topbar-title">{VIEW_TITLES[view]}</h1>
          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-icon"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {theme === "dark" ? <SunIcon /> : <MoonIcon />}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              aria-label="New ticket"
              onClick={() => setIsNewTicketOpen(true)}
            >
              <PlusIcon />
              <span className="btn-label">New ticket</span>
            </button>
          </div>
        </header>

        <main className="content">
          {view === "tickets" && (
            <TicketsView tickets={tickets} onUpdateTicket={updateTicket} onAddReply={addReply} />
          )}
          {view === "customers" && <CustomersView customers={CUSTOMERS} tickets={tickets} />}
          {view === "automations" && <AutomationsView />}
          {view === "settings" && <SettingsView />}
        </main>
      </div>

      {isNewTicketOpen && <NewTicketModal onClose={closeNewTicket} onCreate={createTicket} />}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
