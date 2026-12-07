import { readFileSync } from "node:fs";
import { resolve as resolvePath } from "node:path";
import { describe, expect, test } from "vitest";
import { FINISH_ROLES, FINISH_THEMES, ROLE_COLOURS, SHIPPED_TONAL_EDGE, colour, contrast, gradientOf, lowestContrast as lowest, over, resolve, themeTokens, type FinishRole, type FinishTheme } from "./button-finish";

/* The buttons' finish (decided 2026-12-03: the top-lit gradient) holds AA: every raised role's text against every stop of its
 * gradient, at rest and hovered, in both themes. The gradients are read from the tokens and the roles' colours from the rules
 * styles/components.css gives them, so the check cannot drift from the buttons it stands for. */

const read = (file: string) => readFileSync(resolvePath(process.cwd(), file), "utf8");
const components = read("src/ui/styles/components.css").replace(/\/\*[\s\S]*?\*\//g, "");
const tokens = themeTokens(read("src/ui/styles/tokens.css"));
const lowestContrast = (theme: FinishTheme, role: FinishRole, where?: "edges" | "words") => lowest(tokens, theme, role, where);
/** The declarations of the rule whose selector is exactly `selector`. */
function rule(selector: string) {
  const at = components.indexOf(`\n${selector} {`);
  if (at < 0) throw new Error(`no rule ${selector}`);
  const body = components.slice(components.indexOf("{", at) + 1, components.indexOf("}", at));
  return Object.fromEntries(body.split(";").map((part) => part.split(/:(.*)/s).map((side) => side.trim())).filter(([name]) => name));
}
const CLEAR = "linear-gradient(transparent, transparent)";

describe.each(FINISH_THEMES)("%s", (theme) => {
  test.each(FINISH_ROLES)("%s: its text holds 4.5:1 against every stop of its gradient, at rest and hovered", (role) => {
    expect(lowestContrast(theme, role)).toBeGreaterThanOrEqual(4.5);
  });
  test.each(FINISH_ROLES)("%s: its gradient is a top-lit one (white at the top, a shade at the foot, 12%% at most)", (role) => {
    const gradient = gradientOf(tokens, theme, role);
    expect(gradient.light).toBeLessThanOrEqual(0.6);
    expect(gradient.dark).toBeGreaterThan(0);
    expect(gradient.dark).toBeLessThanOrEqual(0.12);
  });
  test("a secondary in the danger's words holds 4.5:1 on its gradient, at rest and hovered", () => {
    const scope = tokens[theme];
    const at = (value: string) => colour(resolve(scope, value));
    const surface = at("var(--sv-surface)");
    const ink = over(at("var(--sv-danger)"), surface);
    const { light, dark, shade } = gradientOf(tokens, theme, "secondary");
    for (const fill of ["var(--sv-button-secondary-bg)", "var(--sv-danger-soft)"]) {
      const under = over(at(fill), surface);
      for (const stop of [under, over([255, 255, 255, light], under), over([...shade, dark], under)]) expect(contrast(ink, stop)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

test("every raised role wears its own token's gradient, and loses it pressed (and unavailable)", () => {
  for (const role of FINISH_ROLES) {
    expect(rule(`.ui-button--${role}`)["--b-gloss"], role).toBe(`var(--sv-button-${role}-gloss)`);
    expect(rule(`.ui-button--${role}:not(:disabled, [aria-disabled="true"]):active`)["--b-gloss"], `${role} pressed`).toBe(CLEAR);
  }
  expect(rule(`.ui-button:is(:disabled, [aria-disabled="true"]):not([aria-busy="true"], [data-loading])`)["--b-gloss"]).toBe(CLEAR);
  // Hovered, only the fill changes: the gradient stays.
  for (const role of FINISH_ROLES) expect(components).not.toMatch(new RegExp(`\\.ui-button--${role}:not\\(:disabled, \\[aria-disabled="true"\\]\\):hover \\{[^}]*--b-gloss`));
  // No option scope or old token is left.
  expect(components + read("src/ui/styles/tokens.css")).not.toMatch(/data-finish|--sv-button-gloss\b/);
});

test("the roles' fill and text are the ones the stylesheet gives them", () => {
  for (const role of FINISH_ROLES) {
    const declared = rule(`.ui-button--${role}`);
    expect(declared["--b-bg"], role).toBe(ROLE_COLOURS[role].bg);
    expect(declared["--b-fg"], role).toBe(ROLE_COLOURS[role].fg);
  }
  expect(components).toContain(`.ui-button--tonal:not(:disabled, [aria-disabled="true"]):hover { --b-bg: ${ROLE_COLOURS.tonal.hover};`);
  expect(components).toContain(`.ui-button--primary:not(:disabled, [aria-disabled="true"]):hover { --b-bg: ${ROLE_COLOURS.primary.hover}; }`);
  expect(components).toContain(`.ui-button--secondary:not(:disabled, [aria-disabled="true"]):hover { --b-bg: ${ROLE_COLOURS.secondary.hover};`);
  expect(components).toContain(`.ui-button--danger:not(:disabled, [aria-disabled="true"]):hover { --b-bg: ${ROLE_COLOURS.danger.hover}; }`);
});

test("the tonal edge the story marks as shipped is the one the tokens and the stylesheet ship", () => {
  expect(Math.round(colour(resolve(tokens.light, "var(--sv-button-tonal-edge)"))[3] * 100)).toBe(SHIPPED_TONAL_EDGE.light);
  expect(tokens.dark["--sv-button-tonal-edge"]).toBe("initial");
  expect(rule(".ui-button--tonal")["--b-ring"]).toBe(`var(--sv-button-tonal-edge, color-mix(in srgb, var(--sv-accent) ${SHIPPED_TONAL_EDGE.dark}%, transparent))`);
});
