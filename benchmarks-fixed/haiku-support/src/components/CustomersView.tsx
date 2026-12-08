import { useMemo, useState } from "react";
import { Avatar } from "./Badges";
import { SearchIcon } from "./Icons";
import type { Customer, Ticket } from "../lib/types";

interface CustomersViewProps {
  customers: Customer[];
  tickets: Ticket[];
}

export function CustomersView({ customers, tickets }: CustomersViewProps) {
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const openByEmail = new Map<string, number>();
    for (const ticket of tickets) {
      if (ticket.status === "Solved") continue;
      openByEmail.set(ticket.customerEmail, (openByEmail.get(ticket.customerEmail) ?? 0) + 1);
    }

    const needle = query.trim().toLowerCase();
    return customers
      .filter((c) =>
        needle === ""
          ? true
          : [c.name, c.company, c.email, c.plan].some((field) => field.toLowerCase().includes(needle)),
      )
      .map((customer) => ({ customer, openTickets: openByEmail.get(customer.email) ?? 0 }))
      .sort((a, b) => b.openTickets - a.openTickets || a.customer.name.localeCompare(b.customer.name));
  }, [customers, tickets, query]);

  return (
    <>
      <div className="page-header">
        <div>
          <h2>Customers</h2>
          <p className="muted">
            {customers.length} accounts. Sorted by open ticket count.
          </p>
        </div>
      </div>

      <section className="card">
        <div className="filter-bar filter-bar-compact">
          <div className="search">
            <SearchIcon />
            <input
              className="input"
              type="search"
              placeholder="Search by name, company, email, or plan"
              aria-label="Search customers"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <span className="muted">{rows.length} shown</span>
        </div>

        <div className="customer-row list-head">
          <span>Customer</span>
          <span className="hide-mobile">Contact email</span>
          <span className="hide-tablet hide-mobile">Plan</span>
          <span className="cell-end">Open tickets</span>
        </div>

        {rows.map(({ customer, openTickets }) => (
          <div key={customer.id} className="customer-row list-row">
            <div className="customer-name">
              <Avatar name={customer.name} />
              <div>
                <div className="customer-title truncate">{customer.name}</div>
                <div className="muted truncate customer-company">{customer.company}</div>
              </div>
            </div>
            <span className="truncate hide-mobile" title={customer.email}>{customer.email}</span>
            <span className="hide-tablet hide-mobile">
              <span className={`plan-pill ${customer.plan === "Enterprise" ? "plan-enterprise" : ""}`}>
                {customer.plan}
              </span>
            </span>
            <span className="count-badge cell-end">{openTickets}</span>
          </div>
        ))}

        {rows.length === 0 && <div className="empty">No customers match this search.</div>}
      </section>
    </>
  );
}
