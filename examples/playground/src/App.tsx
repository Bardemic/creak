export function MemberRow() {
  return (
    <div className="member-card">
      <div className="member-row">
        <div className="avatar-squish">JP</div>
        <div className="member-text-wrap">
          <span className="member-email">jo@example.com</span>
        </div>
      </div>
    </div>
  );
}

export function App() {
  return (
    <main className="page">
      <header>
        <h1>Creak UI Craft Playground</h1>
        <p>Intentional frontend craft bugs &amp; clean baselines for verifying Creak rules.</p>
      </header>

      <section className="card">
        <h2>1. State Contrast &amp; Focus Indicators</h2>
        <div className="row">
          <button className="btn-good">Clean Primary Button</button>
          <button className="btn-bad-hover">Broken Hover Contrast</button>
          <button className="btn-no-focus">No Focus Ring</button>
          <span className="gradient-pill">Low Contrast Gradient</span>
        </div>
      </section>

      <section className="card">
        <h2>2. Data Stress: Flex Truncate, Avatar Squish &amp; Button Wrap</h2>
        <div className="row">
          <MemberRow />
          <button className="btn-narrow-wrap">Save Workspace Settings</button>
        </div>
      </section>

      <section className="card">
        <h2>3. Layout Shift: Numeric Jitter, Interaction Shift &amp; Unsized Media</h2>
        <div className="row">
          <div className="metric-row">
            <span className="metric-value-jitter">$1,248.50</span>
            <span>USD</span>
          </div>
          <div className="metric-row">
            <span className="metric-value-good">$1,248.50</span>
            <span>USD (tabular)</span>
          </div>
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="tab-shift">Shifts On Hover</button>
          <button className="btn-good">Neighbor Tab</button>
        </div>
        <div style={{ marginTop: 12 }}>
          <img className="unsized-hero" src="/hero-banner.svg" alt="Hero banner" />
          <p>Content below unsized image jumps when the banner loads.</p>
        </div>
      </section>

      <section className="card">
        <h2>4. Mobile, Touch &amp; Viewport</h2>
        <div className="row">
          <input className="input-tiny-font" type="email" placeholder="you@example.com" />
          <button className="btn-tiny-target" aria-label="Close">×</button>
          <div className="occluded-wrap">
            <button className="btn-good">Occluded Action</button>
            <div className="occluding-overlay" />
          </div>
          <button className="btn-sticky-hover">Sticky Touch Hover</button>
        </div>
        <div style={{ marginTop: 12 }}>
          <div className="overflow-banner">
            Fixed 460px banner that bleeds off 375px mobile viewports
          </div>
        </div>
      </section>

      <section className="card">
        <h2>5. Clipping &amp; Layout-Thrashing Motion</h2>
        <div className="row">
          <div className="clipped-box">
            <button className="btn-clipped-ring">Clipped Focus Ring</button>
          </div>
          <button className="btn-transition-all">Uses transition-all</button>
        </div>
      </section>

      <section className="card">
        <h2>6. Typography, Wrapping, Collision, Clip &amp; Pluralization</h2>
        <div className="row" style={{ alignItems: "flex-start", gap: 18 }}>
          <div>
            <h3 className="orphan-heading">Build faster interfaces that feel great</h3>
            <p className="break-all-prose">
              Enterprise authentication settings and organization permissions update immediately.
            </p>
          </div>
          <a href="#more" className="stranded-icon-link">
            View details{" "}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </a>
          <div className="collision-banner">
            <p>Fill every single job application in one click and track every update right here automatically.</p>
            <button className="collision-cta">Try now</button>
          </div>
          <div className="silent-clip-box">Unclipped long subscription plan title</div>
          <div className="tight-leading-box">Typography descenders gypq 🚀</div>
          <span>1 projects remaining</span>
        </div>
      </section>

      <section className="card">
        <h2>7. TS-Style Suppressions (@creak-ignore)</h2>
        <div className="row">
          {/* @creak-ignore state-contrast -- intentionally muted watermark */}
          <span className="watermark-muted">Draft v0.1 watermark (suppressed)</span>
        </div>
      </section>
    </main>
  );
}
