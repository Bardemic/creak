export type Env = "production" | "preview";
export type Status = "ready" | "building" | "error" | "canceled";

export interface Author { name: string; email: string; color: string }
export interface Deployment {
  id: string;
  env: Env;
  status: Status;
  branch: string;
  sha: string;
  message: string;
  url: string;
  author: Author;
  duration: string;
  age: string;
  current?: boolean;
}

export const authors: Author[] = [
  { name: "Maya Okonkwo", email: "maya.okonkwo@northwind-labs.example.com", color: "#6366f1" },
  { name: "Liam Hartmann", email: "liam.hartmann@northwind-labs.example.com", color: "#0ea5e9" },
  { name: "Priya Raghunathan", email: "priya.raghunathan-venkataraman@northwind-labs.example.com", color: "#10b981" },
  { name: "Tomás Villanueva", email: "tomas.v@northwind-labs.example.com", color: "#f59e0b" },
  { name: "Jun Takahashi", email: "jun.takahashi@northwind-labs.example.com", color: "#ec4899" },
];
const [maya, liam, priya, tomas, jun] = authors;

const long = "feat/enterprise-sso-saml-jit-provisioning-multi-region-failover-v2";
const mk = (
  n: number, env: Env, status: Status, branch: string, sha: string, message: string,
  author: Author, duration: string, age: string, current = false,
): Deployment => ({
  id: `dpl_${(1000 + n).toString(36)}Xk${n}`, env, status, branch, sha, message, author, duration, age, current,
  url: env === "production"
    ? "https://app-production-us-east.shipyard-cloud-edge.example.com"
    : `https://app-${branch.replace(/[^a-z0-9]+/gi, "-").slice(0, 40).toLowerCase()}-${sha.slice(0, 7)}.preview.shipyard-cloud-edge.example.com`,
});

export const initialDeployments: Deployment[] = [
  mk(1, "production", "ready", "main", "a3f9c2e81b", "Merge pull request #482 from northwind/fix-checkout-race: serialize cart mutations to prevent duplicate order submissions under high latency", maya, "42s", "12 minutes ago", true),
  mk(2, "preview", "building", long, "7be1d40c93", "Add SAML JIT provisioning with automatic regional failover for identity provider metadata refresh and assertion consumer endpoints", priya, "1m 44s", "just now"),
  mk(3, "preview", "ready", "fix/auth-cookie", "c81e5a7f02", "Fix SameSite cookie attribute on cross-origin auth redirect", liam, "18s", "38 minutes ago"),
  mk(4, "preview", "error", "feat/billing-usage-meter", "92d0b3a6e4", "Wire usage meter to Stripe metered billing API; failing type check in invoice preview", tomas, "3m 12s", "1 hour ago"),
  mk(5, "production", "ready", "main", "5f2a8c1d77", "Bump edge runtime to 2.14 and enable streaming SSR for dashboard routes", maya, "51s", "3 hours ago"),
  mk(6, "preview", "ready", "chore/deps-2026-12", "e07b94d3a1", "Update dependencies", jun, "29s", "4 hours ago"),
  mk(7, "preview", "canceled", "feat/command-palette", "14c6fa0b58", "Add command palette with fuzzy search across projects, deployments, and domains", jun, "7s", "5 hours ago"),
  mk(8, "production", "ready", "main", "b9d31e6c40", "Hotfix: revert image optimizer change that caused 502s on cold start in eu-west", liam, "47s", "yesterday"),
  mk(9, "preview", "ready", "refactor/log-viewer-virtualization", "3a7c0e9f12", "Virtualize build log viewer so 50k+ line logs render without blocking the main thread", priya, "1m 08s", "yesterday"),
  mk(10, "preview", "error", "fix/webhook-signature-verify", "d48e2b7a96", "Verify webhook HMAC signatures using timing-safe comparison", tomas, "22s", "yesterday"),
  mk(11, "production", "ready", "main", "60af7d3c18", "Release v3.8.0: team audit log, domain verification improvements, faster cold starts", maya, "1m 02s", "2 days ago"),
  mk(12, "preview", "ready", "docs/runbook-incident-response", "f19c4e0a73", "Add incident response runbook", jun, "18s", "2 days ago"),
  mk(13, "preview", "ready", "feat/env-var-bulk-import", "8c35b1d9e2", "Bulk import environment variables from .env files with conflict resolution and per-target selection", liam, "1m 31s", "3 days ago"),
  mk(14, "preview", "canceled", "perf/bundle-split-routes", "27e8a4c05b", "Split route bundles and lazy-load charting library", priya, "11s", "3 days ago"),
  mk(15, "production", "error", "main", "c4b60d8e35", "Migrate session store to regional Redis cluster (rolled back after health check failures)", tomas, "3m 12s", "4 days ago"),
  mk(16, "preview", "ready", "fix/i18n-date-format", "09d7e3b4a8", "Use locale-aware relative time formatting in the activity feed", maya, "24s", "5 days ago"),
];

export interface EnvVar { id: string; key: string; value: string; targets: ("Production" | "Preview" | "Development")[]; updated: string }
export const initialEnvVars: EnvVar[] = [
  { id: "1", key: "DATABASE_URL", value: "postgres://app_rw:Zk9x2LpQ7vTnB4@db-prod.us-east-1.shipyard-internal.example.com:5432/app", targets: ["Production"], updated: "2 days ago" },
  { id: "2", key: "DATABASE_URL_PREVIEW", value: "postgres://app_preview:hP3mWq8Yc2Ds@db-preview.us-east-1.shipyard-internal.example.com:5432/app_preview", targets: ["Preview", "Development"], updated: "2 days ago" },
  { id: "3", key: "STRIPE_SECRET_KEY", value: "demo_live_51NfQ2eK7xPm0aVbTzH8wRcLy93", targets: ["Production"], updated: "1 week ago" },
  { id: "4", key: "STRIPE_SECRET_KEY_TEST", value: "demo_test_51NfQ2eK7xPm0aVbTzJ4uDq1Gs8", targets: ["Preview", "Development"], updated: "1 week ago" },
  { id: "5", key: "NEXT_PUBLIC_API_BASE_URL", value: "https://api.shipyard-cloud-edge.example.com/v2", targets: ["Production", "Preview", "Development"], updated: "3 weeks ago" },
  { id: "6", key: "SAML_IDP_METADATA_REFRESH_INTERVAL_SECONDS_WITH_JITTER", value: "3600", targets: ["Production", "Preview"], updated: "12 minutes ago" },
  { id: "7", key: "SESSION_COOKIE_SECRET", value: "b7e4a1c09d3f58a26e1b0c7d94f3a8e5", targets: ["Production", "Preview", "Development"], updated: "1 month ago" },
  { id: "8", key: "SENTRY_DSN", value: "https://3f9a1c@o412345.ingest.sentry.example.com/6021", targets: ["Production"], updated: "1 month ago" },
];

export interface Domain { id: string; name: string; ssl: "valid" | "pending" | "error"; target: string; records: { type: string; name: string; value: string }[] }
export const initialDomains: Domain[] = [
  { id: "d1", name: "app.northwind-labs.example.com", ssl: "valid", target: "Production", records: [{ type: "CNAME", name: "app", value: "cname.shipyard-cloud-edge.example.com" }] },
  { id: "d2", name: "northwind-labs.example.com", ssl: "valid", target: "Production (redirects to app.)", records: [{ type: "A", name: "@", value: "76.76.21.21" }, { type: "AAAA", name: "@", value: "2606:4700:3030::6815:2a15" }] },
  { id: "d3", name: "staging.northwind-labs.example.com", ssl: "pending", target: "Preview · main", records: [{ type: "CNAME", name: "staging", value: "cname.shipyard-cloud-edge.example.com" }, { type: "TXT", name: "_shipyard-challenge.staging", value: "sy-verify=9f2c1a7e4b3d" }] },
  { id: "d4", name: "enterprise-customer-portal.regional-failover.northwind-labs.example.com", ssl: "error", target: "Production", records: [{ type: "CNAME", name: "enterprise-customer-portal.regional-failover", value: "cname.shipyard-cloud-edge.example.com" }] },
];

export type Role = "Owner" | "Admin" | "Developer" | "Viewer";
export interface Member { id: string; name: string; email: string; role: Role; color: string; status?: "invited" }
export const initialMembers: Member[] = [
  { id: "m1", name: "Maya Okonkwo", email: "maya.okonkwo@northwind-labs.example.com", role: "Owner", color: maya.color },
  { id: "m2", name: "Liam Hartmann", email: "liam.hartmann@northwind-labs.example.com", role: "Admin", color: liam.color },
  { id: "m3", name: "Priya Raghunathan", email: "priya.raghunathan-venkataraman@northwind-labs.example.com", role: "Developer", color: priya.color },
  { id: "m4", name: "Tomás Villanueva", email: "tomas.v@northwind-labs.example.com", role: "Developer", color: tomas.color },
  { id: "m5", name: "Jun Takahashi", email: "jun.takahashi@northwind-labs.example.com", role: "Viewer", color: jun.color },
  { id: "m6", name: "Alexandra Wetherington-Nakamura", email: "alexandra.wetherington-nakamura.contractor@external-agency-partners.example.com", role: "Viewer", color: "#8b5cf6", status: "invited" },
];

export const projects = ["northwind-web", "northwind-api-gateway", "marketing-site", "docs-portal"];

export const logSteps = (d: Deployment) => {
  const failed = d.status === "error";
  const building = d.status === "building";
  const canceled = d.status === "canceled";
  const steps = [
    { t: "00:00", name: "Queued", detail: "Build accepted on shipyard-build-iad1-04", state: "ok" },
    { t: "00:02", name: "Cloning repository", detail: `Checked out ${d.branch} @ ${d.sha.slice(0, 7)}`, state: "ok" },
    { t: "00:05", name: "Restoring build cache", detail: "Restored 412 MB (hit rate 94%)", state: "ok" },
    { t: "00:08", name: "Installing dependencies", detail: "bun install — 1,284 packages, 3 updated", state: "ok" },
    { t: "00:15", name: "Running build", detail: "vite build — 2,147 modules transformed", state: failed ? "error" : "ok" },
    { t: "00:31", name: "Type checking", detail: failed ? "error TS2345: Argument of type 'string | undefined' is not assignable to parameter of type 'string'." : "0 errors, 0 warnings", state: failed ? "error" : "ok" },
    { t: "00:36", name: "Uploading build outputs", detail: "184 files, 6.2 MB to edge storage", state: "ok" },
    { t: "00:40", name: "Assigning URL & regions", detail: "iad1, sfo1, fra1, sin1, syd1", state: "ok" },
  ];
  const cut = failed ? 6 : building ? 5 : canceled ? 2 : 8;
  return steps.slice(0, cut).map((s, i) => ({
    ...s,
    state: building && i === cut - 1 ? "running" : canceled && i === cut - 1 ? "canceled" : s.state,
  }));
};
