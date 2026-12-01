/* Primitives/Button › Finish options (T8a; R1 §4.3–4.4): three finishes for the raised roles, side by side, in the catalogue
 * only. The product's stylesheet keeps today's look; nothing here reaches it. Each finish is a few of the button's own --b-*
 * values laid over the role's real fill (its tokens, in either theme), at rest and hovered; pressed, every finish presses as
 * today does (the gloss goes, an inner shade comes, what is raised sinks). The rings stay the roles' own.
 *   flat      today: the light primary flat with a 1px highlight and shade, Grafito's lila with its 22% gloss, danger's 10%;
 *   gradient  a subtle top-lit gradient: white at the top, clear by 55%, a shade of the role's hue at the foot (4–8% of
 *             lightness, R1 §4.3);
 *   layered   no gradient: an inner highlight and bottom shade, and a two-layer shadow (contact + ambient) in the role's hue.
 * The AA check lays each gradient over the fill, at rest and hovered, and holds the text to 4.5:1 against every stop, not
 * only the middle (button-finish.test.ts; the story prints the lowest). */

export type FinishRole = "primary" | "tonal" | "secondary" | "danger";
export type FinishTheme = "light" | "dark";
export type Finish = "flat" | "gradient" | "layered";
export const FINISH_ROLES: readonly FinishRole[] = ["primary", "tonal", "secondary", "danger"];
export const FINISH_THEMES: readonly FinishTheme[] = ["light", "dark"];
export const FINISHES: readonly { id: Finish; name: string; note: string }[] = [
  { id: "flat", name: "Flat (today)", note: "What ships: flat fills, a 1px inner highlight and shade, one tight shadow (Grafito's primary keeps a 22% gloss, danger a 10% one)." },
  { id: "gradient", name: "Top-lit gradient", note: "White at the top fading out by the middle, a shade of the role's hue at the foot: 4–8% of lightness, depth not information." },
  { id: "layered", name: "Inner highlight + layered shadow", note: "No gradient: a 1px highlight on top, a 1px shade at the foot, and a contact shadow under an ambient one, in the role's hue." },
];

type Rgb = [number, number, number];
type Rgba = [number, number, number, number];

/** A top-lit gradient: white at `light` alpha at the top, clear by 55%, then `shade` up to `dark` alpha at the foot. */
export interface Gradient { light: number; dark: number; shade: Rgb }
const OCHRE: Rgb = [110, 70, 0], INK_OCHRE: Rgb = [107, 70, 0], BERENJENA: Rgb = [74, 47, 107], BLACK: Rgb = [0, 0, 0];
export const GRADIENT: Record<FinishTheme, Record<FinishRole, Gradient>> = {
  light: {
    primary: { light: 0.18, dark: 0.06, shade: OCHRE },
    tonal: { light: 0.6, dark: 0.05, shade: INK_OCHRE },
    secondary: { light: 0, dark: 0.04, shade: BERENJENA },
    danger: { light: 0.1, dark: 0.12, shade: BLACK },
  },
  dark: {
    primary: { light: 0.22, dark: 0.08, shade: BLACK },
    tonal: { light: 0.06, dark: 0.1, shade: BLACK },
    secondary: { light: 0.06, dark: 0.12, shade: BLACK },
    // White text on Grafito's red is 4.9:1 flat: the top may lighten it only 5% (4.6:1); the foot does the work.
    danger: { light: 0.05, dark: 0.12, shade: BLACK },
  },
};

/** Inner highlight + layered shadow: a 1px white highlight at `highlight` alpha, a 1px `shade` at the foot, a contact shadow and
 *  an ambient one. The fill stays flat, so the text's contrast is the fill's. */
export interface Layered { highlight: number; shade: string; contact: string; ambient: string }
export const LAYERED: Record<FinishTheme, Record<FinishRole, Layered>> = {
  light: {
    primary: { highlight: 0.35, shade: "rgb(110 70 0 / 18%)", contact: "0 1px 1px rgb(120 80 0 / 18%)", ambient: "0 2px 6px -1px rgb(120 80 0 / 24%)" },
    tonal: { highlight: 0.6, shade: "rgb(107 70 0 / 8%)", contact: "0 1px 1px rgb(42 26 64 / 6%)", ambient: "0 2px 6px -1px rgb(42 26 64 / 12%)" },
    secondary: { highlight: 0, shade: "rgb(42 26 64 / 7%)", contact: "0 1px 1px rgb(42 26 64 / 7%)", ambient: "0 2px 6px -1px rgb(42 26 64 / 14%)" },
    danger: { highlight: 0.2, shade: "rgb(0 0 0 / 16%)", contact: "0 1px 1px rgb(100 20 15 / 22%)", ambient: "0 2px 6px -1px rgb(100 20 15 / 28%)" },
  },
  dark: {
    primary: { highlight: 0.45, shade: "rgb(42 26 64 / 22%)", contact: "0 1px 1px rgb(0 0 0 / 50%)", ambient: "0 2px 6px -1px rgb(0 0 0 / 45%)" },
    tonal: { highlight: 0.08, shade: "rgb(0 0 0 / 25%)", contact: "0 1px 1px rgb(0 0 0 / 50%)", ambient: "0 2px 6px -1px rgb(0 0 0 / 45%)" },
    secondary: { highlight: 0.08, shade: "rgb(0 0 0 / 30%)", contact: "0 1px 1px rgb(0 0 0 / 50%)", ambient: "0 2px 6px -1px rgb(0 0 0 / 45%)" },
    danger: { highlight: 0.18, shade: "rgb(0 0 0 / 22%)", contact: "0 1px 1px rgb(0 0 0 / 50%)", ambient: "0 2px 6px -1px rgb(0 0 0 / 45%)" },
  },
};

const percent = (alpha: number) => `${Math.round(alpha * 1000) / 10}%`;
const rgb = ([r, g, b]: Rgb, alpha: number) => `rgb(${r} ${g} ${b} / ${percent(alpha)})`;
export const gradientImage = ({ light, dark, shade }: Gradient) =>
  `linear-gradient(180deg, ${rgb([255, 255, 255], light)} 0%, ${rgb([255, 255, 255], 0)} 55%, ${rgb(shade, 0)} 55%, ${rgb(shade, dark)} 100%)`;
export const layeredShadow = ({ highlight, shade, contact, ambient }: Layered) =>
  `inset 0 1px 0 ${rgb([255, 255, 255], highlight)}, inset 0 -1px 0 ${shade}, ${contact}, ${ambient}`;

/** The story's stylesheet: each finish scoped to a panel (`data-finish-theme`) and a row (`data-finish`), at rest and hovered —
 *  never pressed or unavailable, which keep today's rules. */
export function finishCss() {
  const rules: string[] = [];
  for (const theme of FINISH_THEMES) for (const role of FINISH_ROLES) {
    const at = (finish: Finish) => `[data-finish-theme="${theme}"] [data-finish="${finish}"] .ui-button--${role}:not(:active, :disabled, [aria-disabled="true"])`;
    rules.push(`${at("gradient")} { --b-gloss: ${gradientImage(GRADIENT[theme][role])}; }`);
    rules.push(`${at("layered")} { --b-gloss: linear-gradient(transparent, transparent); --b-shadow: ${layeredShadow(LAYERED[theme][role])}; }`);
  }
  return rules.join("\n");
}

/* ----- The AA check, on the tokens as ui/styles/tokens.css writes them (its text, handed in: the story imports it raw, the
 * test reads the file): the light block, and the dark block over it. */

/** Each role's fill, hover and text, as styles/components.css names them (button-finish.test.ts holds the two together). */
export const ROLE_COLOURS: Record<FinishRole, { bg: string; hover: string; fg: string }> = {
  primary: { bg: "var(--sv-button-primary-bg)", hover: "var(--sv-button-primary-hover)", fg: "var(--sv-button-primary-fg)" },
  tonal: { bg: "var(--sv-button-tonal-bg, var(--sv-accent-soft))", hover: "var(--sv-button-tonal-hover, var(--sv-accent-soft-hover))", fg: "var(--sv-button-tonal-fg, var(--sv-accent-text))" },
  secondary: { bg: "var(--sv-button-secondary-bg)", hover: "var(--sv-button-secondary-hover)", fg: "var(--sv-text)" },
  danger: { bg: "var(--sv-danger-fill)", hover: "var(--sv-danger-fill-hover)", fg: "var(--sv-on-danger-fill)" },
};
/** Today's gloss, white at the top clear by 55%: the theme's --sv-button-gloss on the primary, 10% on danger (styles/components.css). */
const TODAY_GLOSS: Partial<Record<FinishRole, string | number>> = { primary: "var(--sv-button-gloss)", danger: 0.1 };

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

/** Where the words sit in a 40px button (15px of text, centred): 31% to 69% of its height. */
const WORDS = { top: 0.31, bottom: 0.69 };

/** The lowest contrast of a role's text in a finish, at rest and hovered, against every stop of what lies under it (`edges`:
 *  the very top and foot of the gradient, R1 §4.3's rule) or against what lies under the words alone (`words`: WCAG's own
 *  measure, the gradient at the words' top and foot). A translucent fill (Grafito's secondary) is laid over the surface first. */
export function lowestContrast(tokens: ThemeTokens, theme: FinishTheme, role: FinishRole, finish: Finish, where: "edges" | "words" = "edges") {
  const scope = tokens[theme];
  const read = (value: string) => colour(resolve(scope, value));
  const surface = read("var(--sv-surface)");
  const text = over(read(ROLE_COLOURS[role].fg), surface);
  const today = TODAY_GLOSS[role];
  const gloss = finish === "gradient" ? GRADIENT[theme][role]
    : finish === "flat" && today !== undefined ? { light: typeof today === "number" ? today : read(today)[3], dark: 0, shade: BLACK }
    : { light: 0, dark: 0, shade: BLACK };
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
