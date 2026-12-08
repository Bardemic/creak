export {
  analyzeProject,
  humanReport,
  type ProjectAnalysisReport,
} from "./analyze.ts";
export {
  analyzeJSX,
  creakCompiler,
  jsxProgram,
  type AncestryFrame,
  type CreakVitePlugin,
  type ElementFact,
  type Kind,
  type Slot,
} from "./ast-jsx.ts";
export {
  analyzeTailwind,
  type TailwindAnalysisResult,
} from "./tailwind-analyzer.ts";
export {
  analyzeCSS,
  bindingWrapFindings,
  controlSizeFindings,
  hiddenBox,
  type ClassFact,
  type IdentifierSite,
} from "./css-analyzer.ts";
export {
  discoverRoutes,
  executionPlan,
  executePlan,
  type Case,
  type Evidence,
  type Fixture,
  type RouteInfo,
} from "./router-discovery.ts";
export {
  verifyInBrowser,
  type BrowserAdapter,
  type BrowserContextLike,
  type BrowserLike,
  type PageLike,
} from "./browser-harness.ts";
export {
  describe,
  line,
  measuredTruncation,
  parse,
  sources,
  walk,
  type Finding as CompilerFinding,
  type Source,
} from "./project.ts";
