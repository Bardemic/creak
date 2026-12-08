import { useEffect, useState } from "react";
import { AB_ROWS } from "./data/benchmarks";

const GITHUB_URL = "https://github.com/Bardemic/creak";

export function App() {
  const [manualTheme, setManualTheme] = useState<"light" | "dark" | null>(() => {
    if (typeof window === "undefined") return null;
    const saved = window.localStorage.getItem("creak-theme");
    return saved === "light" || saved === "dark" ? saved : null;
  });
  const [osTheme, setOsTheme] = useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "dark";
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  });
  const theme = manualTheme ?? osTheme;
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const sync = () => setOsTheme(mq.matches ? "light" : "dark");
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    if (manualTheme) {
      try {
        window.localStorage.setItem("creak-theme", manualTheme);
      } catch {
        // ignore storage errors
      }
    }
  }, [theme, manualTheme]);

  const cmd = "bun run creak analyze ./src";

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(cmd);
    } catch {
      // ignore clipboard errors
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="page">
      <header className="top">
        <span className="wordmark">creak</span>
        <div className="top-links">
          <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="text-link">
            GitHub ↗
          </a>
          <button
            type="button"
            className="theme-btn"
            onClick={() => setManualTheme(theme === "dark" ? "light" : "dark")}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          >
            {theme === "dark" ? "Light" : "Dark"}
          </button>
        </div>
      </header>

      <main>
        <section className="hero">
          <h1>Catch broken UI before you ship.</h1>
          <p className="lead">
            Coding agents are great at building features, but bad at noticing unreadable contrast, clipped buttons, or
            broken mobile layouts. Creak inspects your app automatically and tells your agent the exact cause—so even
            cheap models ship clean UI without chasing false positives.
          </p>

          <div className="actions">
            <button type="button" className="cmd" onClick={copyCommand} aria-label="Copy command">
              <span className="cmd-prompt" aria-hidden="true">
                $
              </span>
              <span className="cmd-value">{cmd}</span>
              <span className="cmd-copy">{copied ? "Copied" : "Copy"}</span>
            </button>
            <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="primary-link">
              View on GitHub ↗
            </a>
          </div>
        </section>

        <section className="block" aria-labelledby="ab-title">
          <h2 id="ab-title">Same prompt · without vs with creak</h2>
          <dl className="rows">
            {AB_ROWS.map((row) => (
              <div key={row.model} className="row">
                <dt>
                  {row.model} <span className="muted">· {row.app}</span>
                </dt>
                <dd>
                  <span className="muted">{row.withoutCreak} UI issues</span>
                  <span className="score">→ {row.withCreak}</span>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className="foot">
        <span>MIT License</span>
        <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="text-link">
          github.com/Bardemic/creak
        </a>
      </footer>
    </div>
  );
}
