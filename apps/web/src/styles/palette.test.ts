import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "vitest";

/* The decided look's colours (premium redesign, 2026-12-22; ui/styles/tokens.css): one violet, the accent (#6446be with white on it) in light and
 * its lightened self in Grafito, flat buttons in both — the primary the accent, the tonal its soft fill with its text, the secondary the
 * raised white with a fine neutral edge, the danger its flat fill — the tooltip the plain raised white, the person's bubble the accent's soft
 * fill. Mustard is the brand's and "needs attention"'s, never a button's. This reads ui/styles/tokens.css as written, resolves each theme's
 * tokens the way the browser does on one element (the light block, then the dark block over it, each later one winning), evaluates the sRGB
 * colour-mixes exactly, and holds each pair to WCAG 2 AA: text 4.5:1, marks and boundaries 3:1. */

type Rgba = [number, number, number, number];
type Declarations = Record<string, string>;
interface Rule { selector: string; declarations: Declarations }

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

/** The style rules of a stylesheet, those inside a conditional group (@media, @supports) among them; @font-face and
 *  @keyframes are left out. */
function rules(css: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const found: Rule[] = [];
  let depth = 0, start = 0, selector = "";
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "{") {
      if (depth === 0) { selector = text.slice(start, i).trim(); start = i + 1; }
      depth++;
    } else if (text[i] === "}") {
      depth--;
      if (depth === 0) {
        const body = text.slice(start, i);
        if (/^@(media|supports)\b/.test(selector)) found.push(...rules(body));
        else if (!selector.startsWith("@")) found.push({ selector: selector.replace(/\s+/g, " "), declarations: declarations(body) });
        start = i + 1;
      }
    }
  }
  return found;
}

/** `name: value` pairs, split at the semicolons outside parentheses. */
function declarations(body: string): Declarations {
  const out: Declarations = {};
  let depth = 0, from = 0;
  const take = (part: string) => {
    const colon = part.indexOf(":");
    if (colon > 0) out[part.slice(0, colon).trim()] = part.slice(colon + 1).trim();
  };
  for (let i = 0; i < body.length; i++) {
    if (body[i] === "(") depth++;
    else if (body[i] === ")") depth--;
    else if (body[i] === ";" && depth === 0) { take(body.slice(from, i)); from = i + 1; }
  }
  take(body.slice(from));
  return out;
}

/** Splits `text` at the commas outside parentheses. */
function args(text: string) {
  const parts: string[] = [];
  let depth = 0, from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth--;
    else if (text[i] === "," && depth === 0) { parts.push(text.slice(from, i).trim()); from = i + 1; }
  }
  parts.push(text.slice(from).trim());
  return parts;
}

/** The value of `name` on the one element `scope` describes, every var() resolved (with its fallback when unset). */
function resolveVar(scope: Declarations, name: string, seen: string[] = []): string {
  if (seen.includes(name)) throw new Error(`cycle: ${[...seen, name].join(" → ")}`);
  const value = scope[name];
  if (value === undefined || value === "initial") throw new Error(`${name} is not set`);
  return substitute(scope, value, [...seen, name]);
}

function substitute(scope: Declarations, value: string, seen: string[]): string {
  const at = value.indexOf("var(");
  if (at < 0) return value;
  let depth = 0, end = at + 4;
  for (; end < value.length; end++) {
    if (value[end] === "(") depth++;
    else if (value[end] === ")") { if (depth === 0) break; depth--; }
  }
  const [name, ...fallback] = args(value.slice(at + 4, end));
  const set = scope[name] !== undefined && scope[name] !== "initial";
  const resolved = set ? resolveVar(scope, name, seen) : fallback.length ? substitute(scope, fallback.join(", "), seen) : (() => { throw new Error(`${name} is not set`); })();
  return substitute(scope, value.slice(0, at) + resolved + value.slice(end + 1), seen);
}

/** A colour as CSS writes the ones in ui/styles/tokens.css: a hex, white/black/transparent, rgb(), and color-mix in srgb. */
function colour(text: string): Rgba {
  const value = text.trim();
  if (value === "white") return [255, 255, 255, 1];
  if (value === "black") return [0, 0, 0, 1];
  if (value === "transparent") return [0, 0, 0, 0];
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value);
  if (hex) {
    const digits = hex[1].length === 3 ? [...hex[1]].map((d) => d + d).join("") : hex[1];
    return [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16)).concat(1) as Rgba;
  }
  const rgb = /^rgb\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:\/\s*([\d.]+)%)?\s*\)$/.exec(value);
  if (rgb) return [+rgb[1], +rgb[2], +rgb[3], rgb[4] === undefined ? 1 : +rgb[4] / 100];
  const mixed = /^color-mix\(\s*in srgb\s*,([\s\S]*)\)$/.exec(value);
  if (mixed) {
    const [first, second] = args(mixed[1]).map((part) => {
      const share = /\s([\d.]+)%$/.exec(part);
      return { colour: colour(share ? part.slice(0, share.index) : part), share: share ? +share[1] / 100 : undefined };
    });
    const p = first.share ?? (second.share === undefined ? 0.5 : 1 - second.share);
    const q = second.share ?? 1 - p;
    // Premultiplied, as CSS mixes: transparent at 86% is the other colour at 14% alpha.
    const alpha = first.colour[3] * p + second.colour[3] * q;
    const channel = (i: number) => alpha === 0 ? 0 : (first.colour[i] * first.colour[3] * p + second.colour[i] * second.colour[3] * q) / alpha;
    return [channel(0), channel(1), channel(2), alpha];
  }
  throw new Error(`not a colour this test reads: ${value}`);
}

/** WCAG 2 contrast of two opaque colours. */
function contrast(a: Rgba, b: Rgba) {
  const luminance = ([r, g, b]: Rgba) => {
    const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** `top` laid over the opaque `under` (a translucent keycap on its tooltip). */
const over = (top: Rgba, under: Rgba): Rgba => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1) as Rgba;

const theme = rules(read("src/ui/styles/tokens.css"));
const rule = (match: (selector: string) => boolean, what: string) => {
  const found = theme.filter(({ selector }) => match(selector));
  if (found.length !== 1) throw new Error(`${what}: ${found.length} rules`);
  return found[0].declarations;
};
const LIGHT = rule((s) => s === ':root, [data-theme="light"]', "the light block");
/** The one rule of `selector` that sets `token` (a selector can head several rules: the theme's, the states', the bubble's). */
const setting = (selector: string, token: string, what: string) => {
  const found = theme.filter((entry) => entry.selector === selector && token in entry.declarations);
  if (found.length !== 1) throw new Error(`${what}: ${found.length} rules`);
  return found[0].declarations;
};
const DARK = setting('[data-theme="dark"]', "color-scheme", "the dark block");
const BUBBLES = setting(":root, [data-theme]", "--sv-person-bubble-bg", "the bubbles");

/* The raised roles' fills and texts as ui/styles/components.css writes them, at rest, hovered and pressed: read from its rules, so this
 * cannot drift from the buttons it stands for. A step that names no text of its own keeps the rest's. */
const ui = rules(read("src/ui/styles/components.css"));
const NOT = ':not(:disabled, [aria-disabled="true"])';
const declaredBy = (selector: string): Declarations => {
  const found = ui.filter((entry) => entry.selector === selector);
  if (found.length !== 1) throw new Error(`${selector}: ${found.length} rules`);
  return found[0].declarations;
};
interface Steps { rest: string; hover: string; pressed: string }
const ROLES: Record<string, Steps> = {
  primary: { rest: ".ui-button--primary", hover: `.ui-button--primary${NOT}:hover`, pressed: `.ui-button--primary${NOT}:active` },
  tonal: { rest: ".ui-button--tonal", hover: `.ui-button--tonal${NOT}:hover`, pressed: `.ui-button--tonal${NOT}:active` },
  secondary: { rest: ".ui-button--secondary", hover: `.ui-button--secondary${NOT}:hover`, pressed: `.ui-button--secondary${NOT}:active` },
  danger: { rest: ".ui-button--danger", hover: `.ui-button--danger${NOT}:hover`, pressed: `.ui-button--danger${NOT}:active` },
  // An icon button that is on (a call control, a toggle): the selected fill and the accent's ink, inside a violet ring.
  on: { rest: ".ui-button.ui-icon-button--on", hover: `.ui-button.ui-icon-button--on${NOT}:hover`, pressed: `.ui-button.ui-icon-button--on${NOT}:active` },
};
/** The secondary's and the ghost's danger words, on the secondary's fill, on the danger's soft one and pressed. */
const DANGER_WORDS = ".ui-button:is(.ui-button--ghost, .ui-button--secondary).ui-button--danger-text";
const DANGER_TEXT: Steps = { rest: DANGER_WORDS, hover: `${DANGER_WORDS}${NOT}:hover`, pressed: `${DANGER_WORDS}${NOT}:active` };

/** Each step's `[fill, text]` of a role, as the stylesheet declares them (var() and all). */
function look(steps: Steps, base?: Steps): Record<keyof Steps, [string, string]> {
  const rest = declaredBy(steps.rest);
  const bg = (step: keyof Steps) => (step === "rest" ? rest : declaredBy(steps[step]))["--b-bg"] ?? (base ? declaredBy(base[step])["--b-bg"] : undefined);
  const fg = (step: keyof Steps) => (step === "rest" ? rest : declaredBy(steps[step]))["--b-fg"] ?? rest["--b-fg"] ?? (base ? declaredBy(base.rest)["--b-fg"] : undefined);
  const pick = (step: keyof Steps): [string, string] => {
    const pair: [string | undefined, string | undefined] = [bg(step), fg(step)];
    if (!pair[0] || !pair[1]) throw new Error(`${steps[step]}: no fill or text declared`);
    return pair as [string, string];
  };
  return { rest: pick("rest"), hover: pick("hover"), pressed: pick("pressed") };
}

/** One element in each theme: the light block, then (dark) the dark block over it, each later one winning. */
const SCOPES: Record<"light" | "dark", Declarations> = {
  light: { ...LIGHT, ...BUBBLES },
  dark: { ...LIGHT, ...DARK, ...BUBBLES },
};
const at = (declared: Declarations, name: string) => colour(resolveVar(declared, name));
const WHITE: Rgba = [255, 255, 255, 1];

/** [what, foreground token or colour, background token or colour, the minimum]. */
type Pair = [string, string | Rgba, string | Rgba, number];
function check(declared: Declarations, pairs: Pair[]) {
  const pick = (side: string | Rgba) => typeof side === "string" ? at(declared, side) : side;
  const failures = pairs
    .map(([what, fg, bg, min]) => ({ what, ratio: Math.round(contrast(pick(fg), pick(bg)) * 100) / 100, min }))
    .filter(({ ratio, min }) => ratio < min);
  expect(failures).toEqual([]);
}

/** The lowest contrast of a fill's text over the grounds a button stands on (a translucent fill is laid over each first). */
function lowest(declared: Declarations, fill: string, text: string, grounds = ["--sv-bg", "--sv-surface"]) {
  const value = (css: string) => colour(substitute(declared, css, []));
  return Math.min(...grounds.map((name) => {
    const ground = at(declared, name);
    const under = over(value(fill), ground);
    return contrast(over(value(text), under), under);
  }));
}

const PERSON_PAIRS: Pair[] = [
  ["the person's words on their bubble", "--sv-person-bubble-fg", "--sv-person-bubble-bg", 4.5],
  ["their time on it", "--sv-person-bubble-subtle", "--sv-person-bubble-bg", 4.5],
  ["a failure on it", "--sv-person-bubble-danger", "--sv-person-bubble-bg", 4.5],
  ["a read mark on it", "--sv-person-bubble-mark", "--sv-person-bubble-bg", 3],
  ["an unconfirmed mark on it", "--sv-person-bubble-quiet", "--sv-person-bubble-bg", 3],
];

describe.each(["light", "dark"] as const)("%s", (mode) => {
  const scope = SCOPES[mode];

  test.each(Object.keys(ROLES))("the %s button's text holds 4.5:1 at rest, hovered and pressed", (name) => {
    const steps = look(ROLES[name]);
    const failures = (Object.keys(steps) as (keyof Steps)[])
      .map((step) => ({ step, ratio: Math.round(lowest(scope, steps[step][0], steps[step][1]) * 100) / 100 }))
      .filter(({ ratio }) => ratio < 4.5);
    expect(failures).toEqual([]);
  });

  test("the danger words of a secondary or ghost button hold 4.5:1 on their fills, at rest, hovered and pressed", () => {
    // Rest and pressed keep the secondary's fill (a ghost's is the page); only the hover and the press name a fill of their own.
    const words = look(DANGER_TEXT, ROLES.secondary);
    const failures = (Object.keys(words) as (keyof Steps)[])
      .map((step) => ({ step, ratio: Math.round(lowest(scope, words[step][0], words[step][1]) * 100) / 100 }))
      .filter(({ ratio }) => ratio < 4.5);
    expect(failures).toEqual([]);
  });

  test("the tonal's edge reads on the page at least as clearly as the secondary's, and firms when hovered", () => {
    const page = at(scope, "--sv-bg");
    const ring = (selector: string) => contrast(over(colour(substitute(scope, declaredBy(selector)["--b-ring"], [])), page), page);
    expect(ring(ROLES.tonal.rest)).toBeGreaterThanOrEqual(ring(ROLES.secondary.rest));
    expect(ring(ROLES.tonal.hover)).toBeGreaterThan(ring(ROLES.tonal.rest));
  });

  test("the tooltip's text and its keycaps hold AA on the raised bubble", () => {
    const bubble = at(scope, "--sv-tooltip-bg");
    const key = over(at(scope, "--sv-tooltip-key-bg"), bubble);
    check(scope, [
      ["the tooltip's text", "--sv-tooltip-text", "--sv-tooltip-bg", 4.5],
      ["its keycaps' text on the bubble", "--sv-tooltip-key-text", "--sv-tooltip-bg", 4.5],
      ["its keycaps' text on their cap", "--sv-tooltip-key-text", key, 4.5],
    ]);
  });

  test("the person's bubble (the accent's soft fill) holds AA for its words and its marks", () => {
    check(scope, PERSON_PAIRS);
  });

  test("the quiet inks hold 4.5:1 on every ground they stand on: the page, the planes, the soft fill and the selected row", () => {
    const grounds: [string, Rgba][] = [["page", at(scope, "--sv-bg")], ["plane", at(scope, "--sv-bg-sunken")], ["subtle", at(scope, "--sv-bg-subtle")],
      ["surface", at(scope, "--sv-surface")], ["soft", at(scope, "--sv-accent-soft")], ["selected, hovered", at(scope, "--sv-accent-soft-hover")]];
    const failures = ["--sv-text", "--sv-text-muted", "--sv-text-subtle", "--sv-accent-text"].flatMap((ink) => grounds
      .map(([ground, under]) => ({ ink, ground, ratio: Math.round(contrast(at(scope, ink), under) * 100) / 100 }))
      // A chosen row keeps its own inks (room.css), so the subtle one never stands on that step.
      .filter(({ ink, ground, ratio }) => ratio < 4.5 && !(ink === "--sv-text-subtle" && ground === "selected, hovered")));
    expect(failures).toEqual([]);
  });

  test("the focus ring and a control's boundary hold 3:1 on the page", () => {
    check(scope, [["the focus ring", "--sv-focus", "--sv-bg", 3], ["a control's boundary", "--sv-border-strong", "--sv-bg", 3], ["the accent as a mark", "--sv-accent", "--sv-bg", 3]]);
  });
});

test("light: the primary is the violet with white on it, hovered and pressed one step deeper, and no edge or shadow of its own", () => {
  const light = SCOPES.light;
  const primary = declaredBy(ROLES.primary.rest);
  expect(primary).toEqual({ "--b-bg": "var(--sv-accent)", "--b-fg": "var(--sv-on-accent)" });
  expect(light["--sv-accent"]).toBe("#6446be");
  expect(light["--sv-accent-hover"]).toBe("#583bb0");
  expect(light["--sv-accent-active"]).toBe("#4c319c");
  expect(at(light, "--sv-on-accent")).toEqual(WHITE);
  expect(declaredBy(ROLES.primary.hover)["--b-bg"]).toBe("var(--sv-accent-hover)");
  expect(declaredBy(ROLES.primary.pressed)["--b-bg"]).toBe("var(--sv-accent-active)");
});

test("the tonal is one definition in both themes: the accent's soft fill with the accent's text, never the primary's fill", () => {
  const tonal = declaredBy(ROLES.tonal.rest);
  expect(tonal["--b-bg"]).toBe("var(--sv-accent-soft)");
  expect(tonal["--b-fg"]).toBe("var(--sv-accent-text)");
  expect(declaredBy(ROLES.tonal.hover)["--b-bg"]).toBe("var(--sv-accent-soft-hover)");
  expect(declaredBy(ROLES.tonal.pressed)["--b-bg"]).toBe("var(--sv-accent-soft-active)");
  for (const mode of ["light", "dark"] as const) {
    const scope = SCOPES[mode];
    expect(at(scope, "--sv-accent-soft")).not.toEqual(at(scope, "--sv-accent"));
    // A fill as far from the primary's as the soft one is from the page: it is plainly not the primary.
    expect(contrast(at(scope, "--sv-accent"), at(scope, "--sv-accent-soft"))).toBeGreaterThanOrEqual(4.5);
  }
});

test("the raised roles are flat: no gradient, bevel, highlight or shade, and the primary and the danger carry no edge or shadow", () => {
  const tokens = read("src/ui/styles/tokens.css");
  const components = read("src/ui/styles/components.css").replace(/\/\*[\s\S]*?\*\//g, "");
  expect(tokens).not.toMatch(/--sv-button-(highlight|shade|[a-z]+-(gloss|depth|raise|edge))/);
  expect(components).not.toMatch(/--b-gloss|--sv-button-(highlight|shade|[a-z]+-(gloss|depth|raise|edge))/);
  for (const role of ["primary", "danger", "tonal"]) expect(declaredBy(ROLES[role].rest)["--b-shadow"], role).toBeUndefined();
  for (const role of ["primary", "danger"]) expect(declaredBy(ROLES[role].rest)["--b-ring"], role).toBeUndefined();
  // The secondary: white, a fine neutral edge (the field's 15%, 28% hovered) and the control shadow.
  expect(SCOPES.light["--sv-button-secondary-bg"]).toBe("#ffffff");
  expect(declaredBy(ROLES.secondary.rest)["--b-shadow"]).toBe("var(--sv-shadow-control)");
});

test.each(["light", "dark"] as const)("%s: controls side by side have one edge, and so has every surface: each token of a role reads the same base", (mode) => {
  const scope = SCOPES[mode];
  for (const edge of ["--sv-field-edge", "--sv-button-border"]) expect(scope[edge], edge).toBe("var(--sv-hairline-strong)");
  expect(scope["--sv-button-border-hover"]).toBe("var(--sv-field-edge-hover)");
  expect(scope["--sv-border"]).toBe("var(--sv-hairline)");
});

test("mustard is the brand's and the state's, never a button's", () => {
  const components = read("src/ui/styles/components.css");
  for (const role of Object.values(ROLES)) for (const step of Object.values(role)) {
    expect(JSON.stringify(declaredBy(step)), step).not.toMatch(/--sv-voice|--sv-state-attention|--sv-warning/);
  }
  // Its one use in the raised family: a badge's tone, a viewfinder's found state.
  expect(components).toContain('.ui-badge[data-tone="voice"]');
});

test("dark: the primary is the accent, moved to the light violet's hue and light enough to read on the greys", () => {
  const dark = SCOPES.dark, light = SCOPES.light;
  const hue = ([r, g, b]: Rgba) => {
    const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
    const d = max - min;
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  };
  for (const name of ["--sv-accent", "--sv-accent-hover", "--sv-accent-active", "--sv-accent-text", "--sv-focus", "--sv-accent-soft", "--sv-accent-soft-hover", "--sv-accent-soft-active"]) {
    expect(Math.abs(hue(at(dark, name)) - hue(at(light, "--sv-accent"))), name).toBeLessThanOrEqual(12);
  }
  // The steps climb: lighter on press and on hover, since the fill is light on a dark page.
  const lightness = (name: string) => contrast(at(dark, name), [0, 0, 0, 1]);
  expect(lightness("--sv-accent-hover")).toBeGreaterThan(lightness("--sv-accent"));
  expect(lightness("--sv-accent-active")).toBeGreaterThan(lightness("--sv-accent-hover"));
});

test("every token the light theme sets for a button or a tooltip is the dark theme's too, so none is carried into the dark", () => {
  const carried = Object.keys(LIGHT).filter((name) => /^--sv-(button|tooltip)-/.test(name) && !(name in DARK));
  expect(carried).toEqual([]);
});

test("no option scope is left: the decided looks are the tokens themselves", () => {
  const css = read("src/ui/styles/tokens.css") + read("src/ui/styles/components.css");
  expect(css).not.toMatch(/data-sv-(primary|palette|mustard-text|tooltip|popover|person-bubble)/);
});
