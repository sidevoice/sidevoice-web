/* The buttons' finish (decided 2026-12-03, T8a's "top-lit gradient"; R1 §4.3): each raised role — primary, tonal, secondary,
 * danger — wears a gradient over its fill, at rest and hovered: white at the top, clear by 55%, then a shade of the role's hue
 * at the foot (4–12%: depth, not information). Pressed or unavailable, it goes (the button sinks; styles/components.css). The
 * gradients are tokens of each theme (ui/styles/tokens.css --sv-button-<role>-gloss), so Grafito has its own; this module reads
 * them back, with the roles' fills and inks, to hold the text at 4.5:1 against every stop of its gradient, at rest and hovered —
 * not only under the words (button-finish.test.ts; Primitives/Button › Finish prints the lowest). */

export type FinishRole = "primary" | "tonal" | "secondary" | "danger";
export type FinishTheme = "light" | "dark";
export const FINISH_ROLES: readonly FinishRole[] = ["primary", "tonal", "secondary", "danger"];
export const FINISH_THEMES: readonly FinishTheme[] = ["light", "dark"];

type Rgb = [number, number, number];
type Rgba = [number, number, number, number];

/** A top-lit gradient as the tokens write it: white at `light` alpha at the top, clear by 55%, then `shade` up to `dark`
 *  alpha at the foot. */
export interface Gradient { light: number; dark: number; shade: Rgb }

/* ----- The AA check, on the tokens as ui/styles/tokens.css writes them (its text, handed in: the story imports it raw, the
 * test reads the file): the light block, and the dark block over it. */

/** Each role's fill, hover and text, as styles/components.css names them (button-finish.test.ts holds the two together). */
export const ROLE_COLOURS: Record<FinishRole, { bg: string; hover: string; fg: string }> = {
  primary: { bg: "var(--sv-button-primary-bg)", hover: "var(--sv-button-primary-hover)", fg: "var(--sv-button-primary-fg)" },
  tonal: { bg: "var(--sv-button-tonal-bg, var(--sv-accent-soft))", hover: "var(--sv-button-tonal-hover, var(--sv-accent-soft-hover))", fg: "var(--sv-button-tonal-fg, var(--sv-accent-text))" },
  secondary: { bg: "var(--sv-button-secondary-bg)", hover: "var(--sv-button-secondary-hover)", fg: "var(--sv-text)" },
  danger: { bg: "var(--sv-danger-fill)", hover: "var(--sv-danger-fill-hover)", fg: "var(--sv-on-danger-fill)" },
};

function topLevel(css: string, selector: string) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const found: Record<string, string> = {};
  let depth = 0, start = 0, head = "";
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "{") { if (depth === 0) { head = text.slice(start, i).trim(); start = i + 1; } depth++; }
    else if (text[i] === "}" && --depth === 0) {
      if (head === selector) for (const part of text.slice(start, i).split(";")) {
        const colon = part.indexOf(":");
        if (colon > 0) found[part.slice(0, colon).trim()] = part.slice(colon + 1).trim();
      }
      start = i + 1;
    }
  }
  return found;
}
export type ThemeTokens = Record<FinishTheme, Record<string, string>>;
/** Each theme's tokens on one element: the light block, and for the dark the dark block over it (later wins). */
export function themeTokens(tokensCss: string): ThemeTokens {
  const light = topLevel(tokensCss, ':root, [data-theme="light"]');
  return { light, dark: { ...light, ...topLevel(tokensCss, '[data-theme="dark"]') } };
}

/** Splits at the commas outside parentheses. */
function args(text: string) {
  const parts: string[] = [];
  let depth = 0, from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth--;
    else if (text[i] === "," && depth === 0) { parts.push(text.slice(from, i).trim()); from = i + 1; }
  }
  return [...parts, text.slice(from).trim()];
}

/** `value` with every var() resolved in `scope` (its fallback where the token is unset or `initial`). */
export function resolve(scope: Record<string, string>, value: string, depth = 0): string {
  if (depth > 20) throw new Error(`too deep: ${value}`);
  const at = value.indexOf("var(");
  if (at < 0) return value;
  let level = 0, end = at + 4;
  for (; end < value.length; end++) {
    if (value[end] === "(") level++;
    else if (value[end] === ")") { if (level === 0) break; level--; }
  }
  const [name, ...fallback] = args(value.slice(at + 4, end));
  const set = scope[name] !== undefined && scope[name] !== "initial";
  if (!set && !fallback.length) throw new Error(`${name} is not set`);
  const inner = resolve(scope, set ? scope[name] : fallback.join(", "), depth + 1);
  return resolve(scope, value.slice(0, at) + inner + value.slice(end + 1), depth + 1);
}

/** A colour as the tokens write them: a hex, rgb() with an optional alpha, white, transparent. */
export function colour(text: string): Rgba {
  const value = text.trim();
  if (value === "white") return [255, 255, 255, 1];
  if (value === "transparent") return [0, 0, 0, 0];
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(1) as Rgba;
  const found = /^rgb\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:\/\s*([\d.]+)%)?\s*\)$/.exec(value);
  if (found) return [+found[1], +found[2], +found[3], found[4] === undefined ? 1 : +found[4] / 100];
  throw new Error(`not a colour read here: ${value}`);
}

/** `top` laid over the opaque `under`. */
export const over = (top: Rgba, under: Rgba): Rgba => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1) as Rgba;

/** WCAG 2 contrast of two opaque colours. */
export function contrast(a: Rgba, b: Rgba) {
  const channel = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  const luminance = ([r, g, b]: Rgba) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** A role's gradient in a theme, read from its token (`--sv-button-<role>-gloss`): `linear-gradient(180deg, rgb(255 255 255 /
 *  L%) 0%, rgb(255 255 255 / 0%) 55%, rgb(S / 0%) 55%, rgb(S / D%) 100%)`. Anything else is not a finish this check reads. */
export function gradientOf(tokens: ThemeTokens, theme: FinishTheme, role: FinishRole): Gradient {
  const text = resolve(tokens[theme], `var(--sv-button-${role}-gloss)`);
  const stop = String.raw`rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)%\)`;
  const found = new RegExp(String.raw`^linear-gradient\(180deg, rgb\(255 255 255 \/ ([\d.]+)%\) 0%, rgb\(255 255 255 \/ 0%\) 55%, ${stop} 55%, ${stop} 100%\)$`).exec(text);
  if (!found) throw new Error(`not a top-lit gradient: ${role} (${theme}): ${text}`);
  const [, light, r0, g0, b0, clear, r1, g1, b1, dark] = found;
  if (+clear !== 0 || r0 !== r1 || g0 !== g1 || b0 !== b1) throw new Error(`the foot's shade starts clear, in one hue: ${role} (${theme})`);
  return { light: +light / 100, dark: +dark / 100, shade: [+r1, +g1, +b1] };
}

/** Where the words sit in a 40px button (15px of text, centred): 31% to 69% of its height. */
const WORDS = { top: 0.31, bottom: 0.69 };

/** The lowest contrast of a role's text, at rest and hovered, against every stop of what lies under it (`edges`: the very top
 *  and foot of the gradient, R1 §4.3's rule) or against what lies under the words alone (`words`: WCAG's own measure, the
 *  gradient at the words' top and foot). A translucent fill (Grafito's secondary) is laid over the surface first. */
export function lowestContrast(tokens: ThemeTokens, theme: FinishTheme, role: FinishRole, where: "edges" | "words" = "edges") {
  const scope = tokens[theme];
  const read = (value: string) => colour(resolve(scope, value));
  const surface = read("var(--sv-surface)");
  const text = over(read(ROLE_COLOURS[role].fg), surface);
  const gloss = gradientOf(tokens, theme, role);
  // The gradient's white clears by 55% and its shade starts there: at the words' top and foot, what is left of each.
  const light = where === "words" ? gloss.light * Math.max(0, 1 - WORDS.top / 0.55) : gloss.light;
  const dark = where === "words" ? gloss.dark * Math.max(0, (WORDS.bottom - 0.55) / 0.45) : gloss.dark;
  return Math.min(...[ROLE_COLOURS[role].bg, ROLE_COLOURS[role].hover].flatMap((fill) => {
    const under = over(read(fill), surface);
    const stops = [under, over([255, 255, 255, light], under), over([...gloss.shade, dark], under)];
    return stops.map((stop) => contrast(text, stop));
  }));
}

/** The tonal edge's strength as shipped (%): the light theme's token's alpha, Grafito's fallback in styles/components.css
 *  (button-finish.test.ts holds both to these). */
export const SHIPPED_TONAL_EDGE: Record<FinishTheme, number> = { light: 28, dark: 24 };

/** The visibility of a tonal edge on the page: its contrast laid over the page's ground (--sv-bg). */
export function edgeOnPage(tokens: ThemeTokens, theme: FinishTheme, edge: Rgba) {
  const page = colour(resolve(tokens[theme], "var(--sv-bg)"));
  return contrast(over(edge, page), page);
}
