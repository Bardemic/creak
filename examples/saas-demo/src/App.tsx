import React, { useEffect, useState } from "react";
import { UsageCard } from "./components/UsageCard";

const MEMBERS = [
  {
    id: "1",
    initials: "AK",
    name: "Anastasia Konstantinidou-Vandenberg",
    email: "anastasia.konstantinidou-vandenberg+enterprise-billing@northstar-global-holdings.example.com",
    role: "Owner",
  },
  {
    id: "2",
    initials: "MJ",
    name: "Marcus Jensen",
    email: "marcus@northstar.example.com",
    role: "Admin",
  },
];

export function App() {
  const [dark, setDark] = useState(false);
  const [requests, setRequests] = useState(184210);
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setRequests((n) => n + 137);
    }, 350);
    return () => window.clearInterval(id);
  }, []);

  const seatCount = 1;

  return (
    <div className="mp-shell">
      <header className="mp-header">
        <div className="mp-brand">
          <span>MetricPulse</span>
          <span style={{ fontSize: 12, color: "var(--muted)", fontWeight: 400 }}>
            {seatCount} seats active
          </span>
        </div>

        <div className="mp-toolbar">
          <input
            type="search"
            className="mp-search"
            placeholder="Filter workspaces..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Filter workspaces"
          />
          <button
            type="button"
            className="mp-btn"
            onClick={() => setDark((d) => !d)}
          >
            {dark ? "Light mode" : "Dark mode"}
          </button>
          <button
            type="button"
            className="mp-btn mp-btn-primary"
            onClick={() => setModalOpen(true)}
          >
            Upgrade Plan
          </button>
          <div style={{ position: "relative" }}>
            <button
              type="button"
              className="mp-btn mp-btn-clean"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
            >
              Actions
            </button>
            {menuOpen && (
              <div
                role="menu"
                style={{
                  position: "absolute",
                  right: 0,
                  top: "100%",
                  marginTop: 6,
                  width: 200,
                  background: "var(--surface)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  padding: 6,
                  boxShadow: "0 8px 20px rgba(0,0,0,0.08)",
                  zIndex: 20,
                }}
              >
                <button type="button" role="menuitem" className="mp-btn" style={{ width: "100%", border: "none", justifyContent: "flex-start" }}>
                  Export CSV Report
                </button>
                <button type="button" role="menuitem" className="mp-btn" style={{ width: "100%", border: "none", justifyContent: "flex-start" }}>
                  Rotate API Key
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main>
        <h1 className="mp-hero-title">
          Monitor every workspace billing quota and API burst cleanly
        </h1>
        <p className="mp-subtitle">
          Real-time seat consumption, invoice webhooks, and regional throughput limits.
        </p>

        <section className="mp-grid-3">
          <div className="mp-card">
            <div className="mp-card-label">API Requests (live)</div>
            <div className="mp-metric-jitter">{requests.toLocaleString()}</div>
          </div>

          <div className="mp-card">
            <div className="mp-card-label">P95 Gateway Latency</div>
            <div className="mp-metric-clean">42.8 ms</div>
          </div>

          <UsageCard
            title="Monthly Active Workspaces"
            value="1,248"
            delta="+8.4% vs last 30d"
            status="healthy"
          />
        </section>

        <section className="mp-split">
          <div className="mp-card" style={{ overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <h2 style={{ margin: 0, fontSize: 15 }}>Workspace Members</h2>
              <button type="button" className="mp-icon-btn mp-no-focus" aria-label="Refresh members">
                ↻
              </button>
            </div>
            {MEMBERS.map((m) => (
              <div key={m.id} className="mp-member-row">
                <span className="mp-avatar-squish">{m.initials}</span>
                <div className="mp-member-meta">
                  <div className="mp-truncate" style={{ fontSize: 13, fontWeight: 600 }}>
                    {m.name}
                  </div>
                  <div className="mp-truncate" style={{ fontSize: 12, color: "var(--muted)" }}>
                    {m.email}
                  </div>
                </div>
                <span style={{ fontSize: 11, color: "var(--muted)", flexShrink: 0 }}>{m.role}</span>
              </div>
            ))}
          </div>

          <div className="mp-card">
            <h2 style={{ margin: "0 0 8px", fontSize: 15 }}>Webhook Delivery Note</h2>
            <p className="mp-note-breakall">
              Configure idempotency keys and exponential backoff intervals before enabling production invoice notifications.
            </p>
            <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 12 }}>
              <div className="mp-clipped-wrap">
                <button type="button" className="mp-clipped-btn">
                  Test Webhook
                </button>
              </div>
              <button type="button" className="mp-btn mp-bad-motion">
                Sync Quotas
              </button>
            </div>
          </div>
        </section>

        <section>
          <div className="mp-wide-strip">
            <span>us-east-1: 18ms</span>
            <span>us-west-2: 24ms</span>
            <span>eu-central-1: 31ms</span>
            <span>ap-southeast-1: 49ms</span>
            <span>sa-east-1: 62ms</span>
          </div>
        </section>
      </main>

      {modalOpen && (
        <div className="mp-modal-backdrop" role="dialog" aria-modal="true" aria-label="Upgrade plan">
          <div className="mp-modal">
            <h3 style={{ margin: "0 0 8px" }}>Upgrade to Enterprise</h3>
            <p style={{ margin: "0 0 16px", fontSize: 13, color: "var(--muted)" }}>
              Includes SAML SSO, dedicated webhook workers, and 99.99% SLA.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="mp-btn" onClick={() => setModalOpen(false)}>
                Cancel
              </button>
              <button type="button" className="mp-btn mp-btn-clean" onClick={() => setModalOpen(false)}>
                Confirm Upgrade
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
