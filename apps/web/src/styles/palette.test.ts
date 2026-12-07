import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "vitest";

/* The decided look's colours (2026-12-01; ui/styles/tokens.css): the primary the brand's mustard with the body's ink in light
 * (the palette's "primary only": every other brand token stays berenjena) and the lila accent in Grafito, each with its tonal; the
 * tooltip the raised white (V6 C); the person's bubble the accent's soft fill (T40 B). This reads ui/styles/tokens.css as written,
 * resolves each theme's tokens the way the browser does on one element (the light block, then the dark block over it, each later
 * one winning), evaluates the sRGB colour-mixes exactly, and holds each pair to WCAG 2 AA: text 4.5:1, marks and boundaries 3:1. */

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
const PERSON = setting(":root, [data-theme]", "--sv-person-bubble-bg", "the person's bubble");
const PERSON_DARK = setting('[data-theme="dark"]', "--sv-person-bubble-inner", "the person's bubble in dark");

/* The tonal button's fill, text and edge as ui/styles/components.css writes them, at rest, hovered and pressed: the theme's tonal
 * tokens with the accent's as the fallback. */
const ui = rules(read("src/ui/styles/components.css"));
const tonal = (match: (selector: string) => boolean, what: string) => {
  const found = ui.filter(({ selector }) => match(selector));
  if (found.length !== 1) throw new Error(`the tonal ${what}: ${found.length} rules`);
  return found[0].declarations;
};
const TONAL = {
  "--test-tonal-bg": tonal((s) => s === ".ui-button--tonal", "at rest")["--b-bg"],
  "--test-tonal-fg": tonal((s) => s === ".ui-button--tonal", "at rest")["--b-fg"],
  "--test-tonal-hover": tonal((s) => s.startsWith(".ui-button--tonal:") && s.endsWith(":hover"), "hovered")["--b-bg"],
  "--test-tonal-active": tonal((s) => s.startsWith(".ui-button--tonal:") && s.endsWith(":active"), "pressed")["--b-bg"],
  "--test-tonal-edge": tonal((s) => s === ".ui-button--tonal", "at rest")["--b-ring"],
  "--test-tonal-edge-hover": tonal((s) => s.startsWith(".ui-button--tonal:") && s.endsWith(":hover"), "hovered")["--b-ring"],
};

/** One element in each theme: the light block, then (dark) the dark block over it, each later one winning. */
const SCOPES: Record<"light" | "dark", Declarations> = {
  light: { ...LIGHT, ...PERSON, ...TONAL },
  dark: { ...LIGHT, ...DARK, ...PERSON, ...PERSON_DARK, ...TONAL },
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

const BUTTON_PAIRS: Pair[] = [
  ["primary text on its fill", "--sv-button-primary-fg", "--sv-button-primary-bg", 4.5],
  ["primary text on its hover", "--sv-button-primary-fg", "--sv-button-primary-hover", 4.5],
  ["primary text pressed", "--sv-button-primary-fg", "--sv-button-primary-active", 4.5],
  ["tonal text on its fill", "--test-tonal-fg", "--test-tonal-bg", 4.5],
  ["tonal text hovered", "--test-tonal-fg", "--test-tonal-hover", 4.5],
  ["tonal text pressed", "--test-tonal-fg", "--test-tonal-active", 4.5],
];

const PERSON_PAIRS: Pair[] = [
  ["the person's words on their bubble", "--sv-person-bubble-fg", "--sv-person-bubble-bg", 4.5],
  ["their time on it", "--sv-person-bubble-subtle", "--sv-person-bubble-bg", 4.5],
  ["a failure on it", "--sv-person-bubble-danger", "--sv-person-bubble-bg", 4.5],
  ["a read mark on it", "--sv-person-bubble-mark", "--sv-person-bubble-bg", 3],
  ["an unconfirmed mark on it", "--sv-person-bubble-quiet", "--sv-person-bubble-bg", 3],
];

describe.each(["light", "dark"] as const)("%s", (mode) => {
  const scope = SCOPES[mode];

  test("the primary and the tonal hold AA, at rest, hovered and pressed", () => {
    check(scope, BUTTON_PAIRS);
  });

  test("the tonal's edge reads on the page at least as clearly as the secondary's ring, and firms when hovered", () => {
    const page = at(scope, "--sv-bg");
    const onPage = (token: string) => contrast(over(at(scope, token), page), page);
    expect(onPage("--test-tonal-edge")).toBeGreaterThanOrEqual(onPage("--sv-button-border"));
    expect(onPage("--test-tonal-edge-hover")).toBeGreaterThan(onPage("--test-tonal-edge"));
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
});

test("light: the primary is the brand's mustard with the body's ink on it, its edge 3:1 on the page", () => {
  const light = SCOPES.light;
  expect(at(light, "--sv-button-primary-bg")).toEqual(at(light, "--sv-voice"));
  expect(at(light, "--sv-button-primary-fg")).toEqual(at(light, "--sv-text"));
  // Its finish, the top-lit gradient, is held to AA by ui/primitives/button-finish.test.ts.
  expect(light["--sv-button-primary-gloss"]).toMatch(/^linear-gradient\(180deg, /);
  check(light, [["the primary's edge on the page", "--sv-button-primary-edge", WHITE, 3]]);
  // Primary only: the accent, its soft fill and its text stay berenjena's.
  expect(light["--sv-accent"]).toBe("#4a2f6b");
  expect(light["--sv-accent-soft"]).toBe("#ece4f7");
});

test("dark: the primary is the lila accent and the tonal the accent's own (the light theme's mustard ones unset)", () => {
  const dark = SCOPES.dark;
  expect(at(dark, "--sv-button-primary-bg")).toEqual(at(dark, "--sv-accent"));
  for (const name of ["--sv-button-tonal-bg", "--sv-button-tonal-fg", "--sv-button-tonal-hover", "--sv-button-tonal-active"]) expect(DARK[name]).toBe("initial");
  expect(at(dark, "--test-tonal-bg")).toEqual(at(dark, "--sv-accent-soft"));
});

test("every token the light theme sets for a button or a tooltip is the dark theme's too, so none is carried into the dark", () => {
  const carried = Object.keys(LIGHT).filter((name) => /^--sv-(button|tooltip)-/.test(name) && !(name in DARK));
  expect(carried).toEqual([]);
});

test("no option scope is left: the decided looks are the tokens themselves", () => {
  const css = read("src/ui/styles/tokens.css") + read("src/ui/styles/components.css");
  expect(css).not.toMatch(/data-sv-(primary|palette|mustard-text|tooltip|popover|person-bubble)/);
});
