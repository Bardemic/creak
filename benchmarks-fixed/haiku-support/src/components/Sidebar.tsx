import type { ComponentType, SVGProps } from "react";
import { BoltIcon, SettingsIcon, TicketIcon, UsersIcon } from "./Icons";

export type View = "tickets" | "customers" | "automations" | "settings";

interface NavItem {
  view: View;
  label: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
}

export const NAV_ITEMS: NavItem[] = [
  { view: "tickets", label: "Tickets", Icon: TicketIcon },
  { view: "customers", label: "Customers", Icon: UsersIcon },
  { view: "automations", label: "Automations", Icon: BoltIcon },
  { view: "settings", label: "Settings", Icon: SettingsIcon },
];

interface SidebarProps {
  activeView: View;
  onNavigate: (view: View) => void;
}

export function Sidebar({ activeView, onNavigate }: SidebarProps) {
  return (
    <aside className="sidebar" aria-label="Primary">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          D
        </span>
        <span className="brand-text">DeskFlow</span>
      </div>

      <nav className="nav">
        {NAV_ITEMS.map(({ view, label, Icon }) => (
          <button
            key={view}
            type="button"
            className="nav-link"
            aria-current={activeView === view ? "page" : undefined}
            onClick={() => onNavigate(view)}
          >
            <Icon className="nav-icon" />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div>SLA policy: Standard</div>
        <div>Workspace: Northwind Support</div>
      </div>
    </aside>
  );
}
