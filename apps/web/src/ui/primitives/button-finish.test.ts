import { readFileSync } from "node:fs";
import { resolve as resolvePath } from "node:path";
import { describe, expect, test } from "vitest";
import { FINISH_ROLES, FINISH_THEMES, ROLE_COLOURS, SHIPPED_TONAL_EDGE, colour, finishCss, lowestContrast as lowest, resolve, themeTokens, type Finish, type FinishRole, type FinishTheme } from "./button-finish";

/* Primitives/Button › Finish options holds AA (T8a): every option's text against every stop of its gradient, at rest and
 * hovered, in both themes; today's finish against what lies under its words. The roles' colours it checks are the ones
 * styles/components.css gives them, so the check cannot drift from the buttons it stands for. */

const read = (file: string) => readFileSync(resolvePath(process.cwd(), file), "utf8");
const components = read("src/ui/styles/components.css").replace(/\/\*[\s\S]*?\*\//g, "");
const tokens = themeTokens(read("src/ui/styles/tokens.css"));
const lowestContrast = (theme: FinishTheme, role: FinishRole, finish: Finish, where?: "edges" | "words") => lowest(tokens, theme, role, finish, where);
/** The declarations of the rule whose selector is exactly `selector`. */
function rule(selector: string) {
  const at = components.indexOf(`\n${selector} {`);
  if (at < 0) throw new Error(`no rule ${selector}`);
  const body = components.slice(components.indexOf("{", at) + 1, components.indexOf("}", at));
  return Object.fromEntries(body.split(";").map((part) => part.split(/:(.*)/s).map((side) => side.trim())).filter(([name]) => name));
}

describe.each(FINISH_THEMES)("%s", (theme) => {
  test.each(FINISH_ROLES)("%s: the gradient and the layered finish hold 4.5:1 against every stop, at rest and hovered", (role) => {
    expect(lowestContrast(theme, role, "gradient")).toBeGreaterThanOrEqual(4.5);
    expect(lowestContrast(theme, role, "layered")).toBeGreaterThanOrEqual(4.5);
  });
  test.each(FINISH_ROLES)("%s: today's finish holds 4.5:1 under its words", (role) => {
    expect(lowestContrast(theme, role, "flat", "words")).toBeGreaterThanOrEqual(4.5);
  });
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
  // Today's gloss on danger, which the check lays under its text: 10% white, clear by 55%.
  expect(rule(".ui-button--danger")["--b-gloss"]).toBe("linear-gradient(180deg, rgb(255 255 255 / 10%) 0%, transparent 55%)");
});

test("the tonal edge the story marks as shipped is the one the tokens and the stylesheet ship", () => {
  expect(Math.round(colour(resolve(tokens.light, "var(--sv-button-tonal-edge)"))[3] * 100)).toBe(SHIPPED_TONAL_EDGE.light);
  expect(tokens.dark["--sv-button-tonal-edge"]).toBe("initial");
  expect(rule(".ui-button--tonal")["--b-ring"]).toBe(`var(--sv-button-tonal-edge, color-mix(in srgb, var(--sv-accent) ${SHIPPED_TONAL_EDGE.dark}%, transparent))`);
});

test("the options live in the story's own stylesheet, scoped to its panels, never pressed or unavailable", () => {
  const css = finishCss();
  expect(css.split("\n")).toHaveLength(FINISH_THEMES.length * FINISH_ROLES.length * 2);
  for (const line of css.split("\n")) expect(line).toMatch(/^\[data-finish-theme="(light|dark)"\] \[data-finish="(gradient|layered)"\] \.ui-button--\w+:not\(:active, :disabled, \[aria-disabled="true"\]\) \{/);
  expect(components).not.toMatch(/data-finish/);
});
