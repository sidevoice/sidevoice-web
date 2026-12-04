import { hostRules } from "./lint/host-rules.mjs";
import { uiRules } from "./lint/ui-rules.mjs";

// The host boundary, then the components module's (custom rules only: they add to the host rules, never replace them).
export default [{ ignores: ["dist/**", "test-results/**", "playwright-report/**"] }, ...hostRules, ...uiRules];
