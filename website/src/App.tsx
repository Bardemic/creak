import { useEffect, useState } from "react";

const GITHUB_URL = "https://github.com/Bardemic/creak";

function GitHubIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.02c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5 1 .11-.78.42-1.3.76-1.6-2.66-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.24 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.62-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.7.82.58A12 12 0 0 0 12 .5Z" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
  );
}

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
          <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="icon-link" aria-label="GitHub">
            <GitHubIcon />
          </a>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setManualTheme(theme === "dark" ? "light" : "dark")}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          >
            {theme === "dark" ? <SunIcon /> : <MoonIcon />}
          </button>
        </div>
      </header>

      <main className="hero">
        <h1>Catch broken UI before you ship.</h1>
        <p className="lead">
          Creak checks your app across screen sizes, themes, and interactive states, then hands your agent the exact
          broken element and why it failed. Less guesswork, fewer wasted tokens, and no noisy false positives.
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
      </main>
    </div>
  );
}
