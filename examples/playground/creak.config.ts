import { defineCreakConfig } from "@creak/core";

export default defineCreakConfig({
  rootDir: "examples/playground",
  rules: {
    "state-contrast": "error",
    "missing-focus-indicator": "error",
    "flex-truncate-min-w": "error",
    "flex-item-squish": "error",
    "control-text-wrap": "warn",
    "numeric-jitter": "warn",
    "unsized-media": "error",
    "layout-shift": "error",
    "interaction-shift": "error",
    "horizontal-overflow": "error",
    "mobile-input-zoom": "warn",
    "hit-target": "warn",
    "touch-hover": "warn",
    "clipped-focus": "warn",
    "layout-animation": "warn",
  },
  ignore: [
    // Example config-level allowlist for intentional horizontal carousels
    {
      rule: "horizontal-overflow",
      selector: "[data-carousel]",
      reason: "Intentional horizontal scroll carousel",
    },
  ],
});
