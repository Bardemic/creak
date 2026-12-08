import React, { useState } from "react";

function DotIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="8" cy="8" r="5" />
    </svg>
  );
}

function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CleanMode() {
  const [view, setView] = useState<"board" | "table">("board");
  return (
    <main className="lab-shell">
      <div className="lab-card">
        <h1 className="clean-gradient-hero">Precision Baseline</h1>
        <p style={{ margin: "6px 0 12px", color: "var(--muted)", fontSize: 13 }}>
          All patterns below are intentionally clean craft — Creak should emit zero findings here (0.1 hours · © 2026 · Jan 22 · 30d).
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <div className="clean-segmented" role="group" aria-label="View switch">
            <button type="button" className={view === "board" ? "active" : ""} onClick={() => setView("board")}>
              Board
            </button>
            <button type="button" className={view === "table" ? "active" : ""} onClick={() => setView("table")}>
              Table
            </button>
          </div>
          <a href="#details" className="clean-dark-link">View deployment logs</a>
          <div className="clean-inset-wrap">
            <button type="button" className="clean-inset-btn">Inset Focus Ring</button>
          </div>
          <button type="button" className="clean-expanded-icon" aria-label="Close panel">×</button>
          <button type="button" className="clean-workspace-btn">
            <DotIcon />
            <span>
              <span style={{ display: "block", fontSize: 13, fontWeight: 600 }}>Acme Studio</span>
              <span style={{ display: "block", fontSize: 11, color: "var(--muted)" }}>Billing workspace</span>
            </span>
          </button>
        </div>
      </div>

      <div className="lab-card">
        <h2 className="lab-title">Aligned Toolbar & Flexbox §4.5 Truncation with Tooltip</h2>
        <div className="clean-toolbar">
          <input type="search" className="clean-ctrl" placeholder="Search items..." aria-label="Search items" />
          <div className="clean-select-wrap">
            <select className="clean-ctrl" aria-label="Status filter" defaultValue="All">
              <option value="All">All</option>
              <option value="Active">Active</option>
            </select>
            <ChevronIcon className="clean-select-chevron" />
          </div>
          <button type="button" className="clean-ctrl" style={{ cursor: "pointer" }}>Apply</button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, maxWidth: 260, marginTop: 12 }}>
          <DotIcon />
          <span
            className="truncate"
            style={{ fontSize: 13 }}
            title="anastasia.konstantinidou@enterprise-holdings.example.com"
          >
            anastasia.konstantinidou@enterprise-holdings.example.com
          </span>
        </div>
      </div>

      <div className="lab-card">
        <h2 className="lab-title">Aligned Multi-Column Rows & Variable-Width 2-Col List</h2>
        <ul className="clean-aligned-list">
          <li>
            <span>dpl_01</span>
            <span className="truncate" title="Fix checkout race">Fix checkout race</span>
            <span>Maya Okonkwo</span>
            <span style={{ textAlign: "right" }}>12 minutes ago</span>
          </li>
          <li>
            <span>dpl_02</span>
            <span className="truncate" title="Add SAML JIT">Add SAML JIT</span>
            <span>Priya Raghunathan</span>
            <span style={{ textAlign: "right" }}>just now</span>
          </li>
          <li>
            <span>dpl_03</span>
            <span className="truncate" title="Upgrade edge runtime">Upgrade edge runtime</span>
            <span>Liam Hartmann</span>
            <span style={{ textAlign: "right" }}>3 hours ago</span>
          </li>
        </ul>
        <ul className="clean-kv-list" style={{ marginTop: 12 }}>
          <li><span>us-east-1</span><span>18ms</span></li>
          <li><span>eu-central-1</span><span>31ms · degraded</span></li>
          <li><span>ap-southeast-1</span><span>49ms</span></li>
        </ul>
      </div>

      <div className="lab-card">
        <h2 className="lab-title">Kanban Columns & Concentric Nested Surface & SVG Chart</h2>
        <div className="clean-kanban">
          <div className="clean-kanban-col">
            <strong style={{ fontSize: 12 }}>Lead</strong>
            <article className="clean-kanban-card">Northstar Health</article>
            <article className="clean-kanban-card">Atlas Freight</article>
            <article className="clean-kanban-card">Velo</article>
          </div>
          <div className="clean-kanban-col">
            <strong style={{ fontSize: 12 }}>Qualified</strong>
            <article className="clean-kanban-card">Meridian Financial</article>
          </div>
          <div className="clean-kanban-col">
            <strong style={{ fontSize: 12 }}>Closed Won</strong>
            <article className="clean-kanban-card">Cedar &amp; Finch</article>
            <article className="clean-kanban-card">LumenGrid</article>
          </div>
        </div>
        <div className="clean-concentric-outer" style={{ marginTop: 12 }}>
          <div className="clean-concentric-inner">Concentric inner card (16px outer − 8px padding = 8px inner).</div>
        </div>
        <svg width="160" height="28" style={{ marginTop: 10 }}>
          <text x="4" y="18" fontSize="12" fill="currentColor">$160k</text>
        </svg>
      </div>

      {/* Adversarial Clean Patterns (Opus Round 4 FP Gauntlet #1–#12 — MUST emit 0 findings!) */}
      <div className="lab-card">
        <h2 className="lab-title">Adversarial Precision Gauntlet (12 Common Clean Patterns)</h2>

        {/* #5 Nav with active link pill (32px) and primary CTA button (40px) */}
        <nav className="clean-adv-nav" aria-label="Primary">
          <div className="clean-adv-nav-links">
            <a href="#features" className="clean-nav-pill" aria-current="page">Features</a>
            <a href="#pricing" className="clean-nav-link">Pricing</a>
            <button type="button" className="clean-nav-cta">Sign up</button>
          </div>
        </nav>

        {/* #1 Right-aligned trailing group (name flex-1, badge, button — like TeamView) */}
        <ul className="clean-team-list" style={{ marginTop: 12 }}>
          <li>
            <span className="clean-team-name">Maya Okonkwo</span>
            <span className="clean-role-badge">Owner</span>
            <button type="button" className="clean-row-btn">Remove</button>
          </li>
          <li>
            <span className="clean-team-name">Priya Raghunathan</span>
            <span className="clean-role-badge">Developer</span>
            <button type="button" className="clean-row-btn">Remove</button>
          </li>
          <li>
            <span className="clean-team-name">Liam Hartmann</span>
            <span className="clean-role-badge">Admin</span>
            <button type="button" className="clean-row-btn">Remove</button>
          </li>
        </ul>

        {/* #2 Activity feed lines (dot, name, verb — does NOT span row width) */}
        <ul className="clean-feed-list" style={{ marginTop: 12 }}>
          <li>
            <span className="clean-feed-dot" />
            <strong>Maya</strong>
            <span>deployed production v2.14</span>
          </li>
          <li>
            <span className="clean-feed-dot" />
            <strong>Christopher</strong>
            <span>updated billing webhook</span>
          </li>
          <li>
            <span className="clean-feed-dot" />
            <strong>Jo</strong>
            <span>invited 2 teammates</span>
          </li>
        </ul>

        {/* #3 8px dialog/card with 24px padding and an 8px inner notice */}
        <div className="clean-shadcn-dialog" style={{ marginTop: 12 }}>
          <div className="clean-shadcn-notice">
            API keys rotate automatically every 90 days.
          </div>
        </div>

        {/* #4 2-column settings grid with items-start (Profile + Password cards) */}
        <div className="clean-settings-grid" style={{ marginTop: 12 }}>
          <div className="clean-settings-card">
            <strong>Profile</strong>
            <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--muted)" }}>
              Update your display name, timezone, and avatar preferences across workspaces.
            </p>
            <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--muted)" }}>
              Changes sync immediately across audit logs and team notifications.
            </p>
          </div>
          <div className="clean-settings-card">
            <strong>Password</strong>
            <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--muted)" }}>
              Last changed 14 days ago.
            </p>
          </div>
        </div>

        {/* #6 select multiple, #7 corner notification dot SVG, #8 Radix tooltip trigger, #10 lone View all button, #11 tight metric + caption, #12 disabled 13px input */}
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 20, marginTop: 14 }}>
          <select multiple size={2} className="clean-multi-select" aria-label="Regions" defaultValue={["us-east"]}>
            <option value="us-east">us-east-1</option>
            <option value="eu-west">eu-west-1</option>
          </select>

          <button type="button" className="clean-bell-btn" aria-label="Notifications">
            Inbox
            <svg width="10" height="10" viewBox="0 0 10 10" className="clean-notif-dot" aria-hidden="true">
              <circle cx="5" cy="5" r="5" fill="#ef4444" />
            </svg>
          </button>

          <div style={{ maxWidth: 160 }}>
            <span className="truncate" data-state="closed" style={{ display: "block", fontSize: 13 }}>
              radix.tooltip.trigger.long.identifier@enterprise.example.com
            </span>
          </div>

          <button type="button" className="clean-view-all-btn">View all</button>

          <div className="clean-metric-pair">
            <div className="clean-big-metric">99.98%</div>
            <div className="clean-metric-caption">Uptime over 30 days</div>
          </div>

          <input type="text" disabled value="read-only-token" className="clean-disabled-input" aria-label="Disabled token" />
        </div>

        {/* #9 Native browser checkbox in a table row */}
        <table className="clean-mini-table" style={{ marginTop: 12 }}>
          <tbody>
            <tr>
              <td><input type="checkbox" aria-label="Select row 1" /></td>
              <td>prod-api-gateway</td>
              <td>Healthy</td>
            </tr>
            <tr>
              <td><input type="checkbox" aria-label="Select row 2" /></td>
              <td>edge-worker-eu</td>
              <td>Healthy</td>
            </tr>
          </tbody>
        </table>
      </div>
    </main>
  );
}

function BrokenMode() {
  return (
    <main className="lab-shell">
      <div className="lab-card">
        <h2 className="lab-title">1. Jagged Per-Row Grid Columns (auto track shifts fr columns)</h2>
        <ul className="bad-jagged-list">
          <li>
            <span>dpl_01</span>
            <span>Fix checkout race</span>
            <span>Maya Okonkwo</span>
            <span>12 minutes ago · Actions</span>
          </li>
          <li>
            <span>dpl_02</span>
            <span>Add SAML JIT</span>
            <span>Priya Raghunathan</span>
            <span>just now · Actions</span>
          </li>
          <li>
            <span>dpl_03</span>
            <span>Upgrade runtime</span>
            <span>Liam Hartmann</span>
            <span>38 minutes ago · Actions</span>
          </li>
        </ul>
      </div>

      <div className="lab-card">
        <h2 className="lab-title">2. Icon Misalignment, Mismatched Toolbar, Clipped Select, Mobile Input Zoom & Tiny Target</h2>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16 }}>
          <div className="bad-icon-row">
            <DotIcon />
            <span>Off-center icon label</span>
          </div>
          <div className="bad-toolbar">
            <input type="text" className="bad-tb-input" placeholder="Search..." aria-label="Bad search" />
            <select className="bad-tb-select" aria-label="Bad service select" defaultValue="Notification Delivery Service">
              <option value="Notification Delivery Service">Notification Delivery Service</option>
            </select>
            <button type="button" className="bad-tb-btn">Export</button>
          </div>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <button type="button" className="bad-tiny-btn" aria-label="Tiny edit">✎</button>
            <button type="button" className="bad-tiny-btn" aria-label="Tiny close">×</button>
          </div>
          <div className="bad-chevron-wrap">
            <select className="bad-custom-chevron-select" aria-label="Bad chevron role" defaultValue="Developer">
              <option value="Developer">Developer</option>
              <option value="Admin">Admin</option>
            </select>
            <ChevronIcon className="bad-jammed-chevron" />
          </div>
        </div>
      </div>

      <div className="lab-card">
        <h2 className="lab-title">3. Ragged Peer Card Heights</h2>
        <div className="bad-card-grid">
          {[
            { name: "Starter", body: "Basic analytics." },
            { name: "Growth", body: "Full SSO, audit logs, custom SLA, priority onboarding, and dedicated support channel for global teams." },
            { name: "Scale", body: "Custom volume pricing." },
          ].map((plan) => (
            <div key={plan.name} className="bad-peer-card">
              <strong>{plan.name}</strong>
              <p>{plan.body}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="lab-card">
        <h2 className="lab-title">4. Non-Concentric Radius, Card Bleed, Missing Tooltip, Missing min-w-0, Hover & Dark Contrast</h2>
        <div className="bad-concentric-outer" style={{ marginBottom: 12 }}>
          <div className="bad-concentric-inner">Non-concentric: 16px inner inside 16px outer with 14px padding.</div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16 }}>
          <div className="bad-kpi-bleed">
            <span style={{ fontSize: 11, color: "var(--muted)" }}>Weighted</span>
            <strong>$1,428,500</strong>
          </div>
          <div style={{ maxWidth: 180 }}>
            <p className="truncate" style={{ margin: 0, fontSize: 13 }}>
              priya.raghunathan-venkataraman@northwind-enterprise.example.com
            </p>
          </div>
          <div className="bad-flex-row">
            <DotIcon />
            <div className="bad-flex-wrapper">
              <div className="truncate" style={{ fontSize: 13 }}>
                missing.min.width.zero.long.email@enterprise-subdomain.example.com
              </div>
            </div>
          </div>
          <button type="button" className="bad-hover-btn">Broken Hover</button>
          <span className="bad-dark-dim">Dim dark-mode muted text</span>
        </div>
      </div>
    </main>
  );
}

export function App() {
  const mode = new URLSearchParams(window.location.search).get("mode") || "clean";
  return mode === "broken" ? <BrokenMode /> : <CleanMode />;
}
