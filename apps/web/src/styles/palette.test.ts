import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "vitest";

/* The open brand-palette decision (V4; ui/styles/tokens.css data-sv-palette): the full options are derived by one table of rules
 * from a few seeds per candidate, so nobody checks a ratio by hand. This reads ui/styles/tokens.css as written, resolves every
 * option's tokens the way the browser does on one element (the light block, then E's or F's primary, the text tone, the
 * seeds and the rules, each later one winning), evaluates the sRGB colour-mixes exactly, and holds each pair to WCAG 2
 * AA: text 4.5:1, marks, lines and boundaries 3:1. Dark is not under review: every option there is berenjena, which the
 * last tests hold. */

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

const theme = rules(read("src/ui/styles/tokens.css"));
const rule = (match: (selector: string) => boolean, what: string) => {
  const found = theme.filter(({ selector }) => match(selector));
  if (found.length !== 1) throw new Error(`${what}: ${found.length} rules`);
  return found[0].declarations;
};
const LIGHT = rule((s) => s.startsWith(':root, [data-theme="light"]'), "the light block");
const DARK = rule((s) => s.startsWith('[data-theme="dark"], [data-theme="dark"][data-sv-palette]'), "the dark block");
const PRIMARY = {
  mustard: rule((s) => s.startsWith('[data-sv-primary="mustard"],') && s.includes('[data-sv-palette^="mustard"]'), "E mustard"),
  petrol: rule((s) => s.startsWith('[data-sv-primary="petrol"],') && s.includes('[data-sv-palette^="petrol"]'), "F petrol"),
};
const SEEDS = {
  mustard: rule((s) => s.startsWith('[data-sv-palette="mustard-full"]'), "mustard's seeds"),
  petrol: rule((s) => s.startsWith('[data-sv-palette="petrol-full"]'), "petrol's seeds"),
};
const DERIVED = rule((s) => s.startsWith('[data-sv-palette$="-full"]'), "the table's rules");
const TONES = {
  noche: rule((s) => s.startsWith('[data-sv-mustard-text="noche"]'), "noche"),
  umber: rule((s) => s.startsWith('[data-sv-mustard-text="umber"]'), "umber"),
  ink: rule((s) => s.startsWith('[data-sv-mustard-text="ink"]'), "ink"),
};
/** C to F in dark (E's and F's tonal unset there), which also names the palette options. */
const DARK_PRIMARIES = rule((s) => s.startsWith('[data-theme="dark"]:is(') && s.includes("[data-sv-palette]"), "C to F in dark");
const TOOLTIP_D = rule((s) => s.startsWith('[data-sv-tooltip="brand"], '), "tooltip D");

/* The tonal button's fill and text as ui/styles/components.css writes them, at rest, hovered and pressed: the option's tonal tokens with the
 * accent's as the fallback. */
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
};

type Candidate = keyof typeof PRIMARY;
type Tone = keyof typeof TONES;
/** One element under an option: the light block, the primary, the tone, then (full) the seeds and the rules. */
const scope = (candidate: Candidate, full: boolean, tone: Tone = "noche"): Declarations =>
  ({ ...LIGHT, ...PRIMARY[candidate], ...TONES[tone], ...(full ? { ...SEEDS[candidate], ...DERIVED } : {}), ...TONAL });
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

const PRIMARY_PAIRS: Pair[] = [
  ["primary text on its fill", "--sv-button-primary-fg", "--sv-button-primary-bg", 4.5],
  ["primary text on its hover", "--sv-button-primary-fg", "--sv-button-primary-hover", 4.5],
  ["primary text pressed", "--sv-button-primary-fg", "--sv-button-primary-active", 4.5],
  ["the primary's edge on the page", "--sv-button-primary-edge", WHITE, 3],
  ["tonal text on its fill", "--test-tonal-fg", "--test-tonal-bg", 4.5],
  ["tonal text hovered", "--test-tonal-fg", "--test-tonal-hover", 4.5],
  ["tonal text pressed", "--test-tonal-fg", "--test-tonal-active", 4.5],
];

describe.each(["mustard", "petrol"] as const)("%s", (candidate) => {
  const tones: Tone[] = candidate === "mustard" ? ["noche", "umber", "ink"] : ["noche"];

  test.each(tones)("primary only: its primary's text and edge hold (text %s)", (tone) => {
    check(scope(candidate, false, tone), PRIMARY_PAIRS);
  });

  test.each(tones)("full palette: every derived pair holds AA (text %s)", (tone) => {
    const full = scope(candidate, true, tone);
    const tooltipD = { ...full, ...TOOLTIP_D };
    check(full, [
      ...PRIMARY_PAIRS,
      ["text on the accent", "--sv-on-accent", "--sv-accent", 4.5],
      ["text on the accent's hover", "--sv-on-accent", "--sv-accent-hover", 4.5],
      ["text on the accent pressed", "--sv-on-accent", "--sv-accent-active", 4.5],
      ...(["--sv-bg", "--sv-bg-subtle", "--sv-bg-sunken", "--sv-accent-soft", "--sv-accent-soft-hover"] as const).flatMap((ground): Pair[] => [
        [`accent text on ${ground}`, "--sv-accent-text", ground, 4.5],
        [`an accent mark or line on ${ground}`, "--sv-accent", ground, 3],
        [`the focus ring on ${ground}`, "--sv-focus", ground, 3],
        [`body text on ${ground}`, "--sv-text", ground, 4.5],
        [`muted text on ${ground}`, "--sv-text-muted", ground, 4.5],
      ]),
      ["a control's boundary on the page", "--sv-border-strong", "--sv-bg", 3],
      ["a control's boundary on a subtle ground", "--sv-border-strong", "--sv-bg-subtle", 3],
      ["the switch on: its edge on the page", "--sv-switch-track-on-edge", "--sv-bg", 3],
      ["what a disabled control draws", "--sv-disabled-text", "--sv-disabled-bg", 3],
      ["text on the soft tooltip", "--sv-tooltip-text", "--sv-tooltip-bg", 4.5],
      ["the person's words on their bubble", "--sv-chat-person-fg", "--sv-chat-person-bg", 4.5],
      ["the person's quieter words", "--sv-chat-person-subtle", "--sv-chat-person-bg", 4.5],
      ["a failure on the person's bubble", "--sv-chat-person-danger", "--sv-chat-person-bg", 4.5],
      ["a mark on the person's bubble", "--sv-chat-person-mark", "--sv-chat-person-bg", 3],
      ["an unconfirmed mark on the person's bubble", "--sv-chat-person-quiet", "--sv-chat-person-bg", 3],
    ]);
    check(tooltipD, [
      ["tooltip D: its text", "--sv-tooltip-text", "--sv-tooltip-bg", 4.5],
      ["tooltip D: its keycaps' text", "--sv-tooltip-key-text", "--sv-tooltip-bg", 4.5],
      ["tooltip D: its edge on the page", "--sv-tooltip-border", WHITE, 3],
    ]);
  });

  test("the full palette's tonal is the accent's own, not the primary option's", () => {
    const full = scope(candidate, true);
    for (const name of ["--sv-button-tonal-bg", "--sv-button-tonal-fg", "--sv-button-tonal-hover"]) expect(full[name]).toBe("initial");
    expect(full["--sv-button-tonal-active"]).toContain("var(--sv-accent");
  });
});

test("the table's rules, given berenjena's own seeds, give back today's light palette (each channel within 24 of 255)", () => {
  const berenjena = { ...LIGHT, "--sv-pal-accent": "#4a2f6b", "--sv-pal-light": "#c9b6ec", "--sv-pal-fill": "#4a2f6b", "--sv-pal-on-fill": "#ffffff" };
  const derived = { ...berenjena, ...DERIVED };
  const tokens = ["--sv-accent", "--sv-accent-hover", "--sv-accent-active", "--sv-accent-soft", "--sv-accent-soft-hover", "--sv-accent-text", "--sv-focus",
    "--sv-bg-subtle", "--sv-bg-sunken", "--sv-border", "--sv-border-strong", "--sv-disabled-bg", "--sv-bubble-edge", "--sv-quote-edge", "--sv-quote-ring",
    "--sv-chat-person-bg", "--sv-chat-person-subtle", "--sv-chat-person-quiet", "--sv-hover", "--sv-pressed", "--sv-hairline", "--sv-hairline-strong"];
  const far = tokens.flatMap((name) => {
    const [today, rule] = [at(LIGHT, name), at(derived, name)];
    const off = Math.max(...today.map((v, i) => Math.abs(v - rule[i]) * (i === 3 ? 255 : 1)));
    return off > 24 ? [`${name}: ${off.toFixed(0)}`] : [];
  });
  expect(far).toEqual([]);
});

test("every token an option sets is the dark theme's too, so none is carried into the dark", () => {
  // Declared by the dark block, or unset by C to F in dark (which names the palette options too).
  const reset = { ...DARK, ...DARK_PRIMARIES };
  const carried = [DERIVED, PRIMARY.mustard, PRIMARY.petrol].flatMap((set) => Object.entries(set))
    .filter(([name, value]) => name.startsWith("--sv-") && !name.startsWith("--sv-pal-") && value !== "initial" && !(name in reset))
    .map(([name]) => name);
  expect(carried).toEqual([]);
  // What only a light option sets, unset or set again in the dark: the tonal, and tooltip D's edge (its dark rule's own).
  for (const name of ["--sv-button-tonal-bg", "--sv-button-tonal-fg", "--sv-button-tonal-hover", "--sv-button-tonal-active"]) expect(DARK_PRIMARIES[name]).toBe("initial");
  // What a light option keeps of the brand is unset in the dark.
  expect(DARK["--sv-logo"]).toBe("initial");
  expect(DARK["--sv-logo-face"]).toBe("initial");
  // The seeds and the text tone set only their own names.
  for (const set of [SEEDS.mustard, SEEDS.petrol, TONES.noche, TONES.umber, TONES.ink]) {
    expect(Object.keys(set).filter((name) => !/^--sv-(pal-|mustard-ink$)/.test(name))).toEqual([]);
  }
});

test("the transcript's own inks under a full option are each declared again by its dark rule", () => {
  const transcript = rules(read("src/features/conversation/transcript.css"));
  const palette = transcript.find(({ selector }) => selector === '[data-sv-palette$="-full"] .transcript');
  const dark = transcript.find(({ selector }) => selector.startsWith('[data-theme="dark"] .transcript'));
  expect(palette && dark).toBeTruthy();
  expect(Object.keys(palette!.declarations).filter((name) => !(name in dark!.declarations))).toEqual([]);
});
