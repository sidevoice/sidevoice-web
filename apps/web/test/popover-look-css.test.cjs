const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The popover and the tooltip are the plain raised surface (premium redesign, 2026-12-22; ui/styles/components.css .ui-popover and
 * .ui-tooltip): their own fill, a fine ring and the menu's shadow, and nothing laid over the fill. The brand's wash they wore
 * (V5 C, 2026-12-01; the tooltip's 2026-12-03) is gone with its token, so the tooltip's stem is the bubble's colour on every side,
 * and what draws a white bubble's edge on a near-white or soft violet ground is its ring and its shadow. */
const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const rulesOf = (css) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }));
const ui = rulesOf(read("ui/styles/components.css"));
const tokens = rulesOf(read("ui/styles/tokens.css"));
const value = (body, name) => body.match(new RegExp(`${name}: ([^;]+);`))?.[1].trim();
const rule = (selector) => ui.find((entry) => entry.selector === selector).body;
const light = () => tokens.find((entry) => entry.selector === ':root, [data-theme="light"]').body;
const dark = () => tokens.find((entry) => entry.selector === '[data-theme="dark"]' && /color-scheme: dark/.test(entry.body)).body;

/** The one surface of everything that opens: the popover, the menus and the select's list. */
const SURFACE = ".ui-popover, .ui-menu, .ui-select-content";

test("every popover, menu, list and tooltip is its plain fill: no image over it, no wash token, no scope or switch", () => {
  assert.match(rule(SURFACE), /border: 0; border-radius: var\(--sv-radius-lg\); background: var\(--sv-surface-raised\); color: var\(--sv-text\);/);
  assert.match(rule(SURFACE), /box-shadow: 0 0 0 1px var\(--sv-hairline\), var\(--sv-shadow-md\);/);
  assert.match(rule(".ui-tooltip"), /background: var\(--sv-tooltip-bg\); color: var\(--sv-tooltip-text\);/);
  for (const selector of [SURFACE, ".ui-popover", ".ui-menu", ".ui-select-content", ".ui-tooltip"]) assert.doesNotMatch(rule(selector), /background-image/, selector);
  // Each of them takes its fill and edge from the shared rule alone.
  for (const selector of [".ui-popover", ".ui-menu", ".ui-select-content"]) assert.doesNotMatch(rule(selector), /(^|;) ?(background|box-shadow|border-radius):/, selector);
  assert.doesNotMatch(read("ui/styles/components.css") + read("ui/styles/tokens.css"), /brand-wash|data-sv-popover|--sv-popover-(edge|tint)/);
});

test("the tooltip's stem is the bubble's colour on every side it opens on", () => {
  assert.match(rule(".ui-tooltip-arrow"), /fill: var\(--sv-tooltip-bg\);/);
  const overrides = ui.filter((entry) => /\.ui-tooltip.*\.ui-tooltip-arrow/.test(entry.selector) && /fill:/.test(entry.body));
  assert.deepEqual(overrides.map((entry) => entry.selector), [], "no side paints its stem another colour");
  // A ring, not a border, so the stem joins the bubble with no seam: its stroke is the bubble's ring colour.
  assert.match(rule(".ui-tooltip-arrow"), /stroke: var\(--sv-tooltip-border\);/);
  assert.match(rule(".ui-tooltip"), /box-shadow: 0 0 0 1px var\(--sv-tooltip-border\), var\(--sv-tooltip-shadow\);/);
});

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const channel = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = (rgb) => 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const mix = (a, b, amount) => a.map((c, i) => c * amount + b[i] * (1 - amount));
const rgba = (text) => { const m = text.match(/rgb\((\d+) (\d+) (\d+) \/ (\d+)%\)/); return [[+m[1], +m[2], +m[3]], +m[4] / 100]; };

test("the plain surfaces hold AA for the body, muted and subtle text, in both themes", () => {
  for (const [name, body] of Object.entries({ light: light(), dark: dark() })) {
    for (const ink of ["--sv-text", "--sv-text-muted", "--sv-text-subtle"]) {
      const r = ratio(hex(value(body, ink)), hex(value(body, "--sv-surface-raised")));
      assert.ok(r >= 4.5, `${name} ${ink} on the popover ${r.toFixed(2)}:1`);
    }
    const r = ratio(hex(value(body, "--sv-tooltip-text")), hex(value(body, "--sv-tooltip-bg")));
    assert.ok(r >= 4.5, `${name} the tooltip's text ${r.toFixed(2)}:1`);
  }
});

test("on every ground a tooltip opens on, its ring draws its edge: 1.25:1 and more (light), 1.9:1 (Grafito), never fainter than a popover's", () => {
  for (const [name, body, least] of [["light", light(), 1.25], ["dark", dark(), 1.9]]) {
    const [tipHue, tipAlpha] = rgba(value(body, "--sv-tooltip-border"));
    const soft = hex(value(body, "--sv-accent-soft"));
    // The page and the stage, a card, the conversations' column, Settings' nav, a selected row and an accent Alert.
    const grounds = { page: hex(value(body, "--sv-bg")), card: hex(value(body, "--sv-surface")), column: hex(value(body, "--sv-bg-sunken")),
      nav: hex(value(body, "--sv-bg-subtle")), selected: soft, alert: mix(soft, hex(value(body, "--sv-surface")), 0.88) };
    const hairline = value(body, "--sv-hairline");
    for (const [ground, under] of Object.entries(grounds)) {
      const tip = ratio(mix(tipHue, under, tipAlpha), under);
      assert.ok(tip >= least, `${name} ring on ${ground} ${tip.toFixed(2)}:1`);
      const [popHue, popAlpha] = rgba(hairline);
      assert.ok(tip >= ratio(mix(popHue, under, popAlpha), under), `${name} the tooltip's ring is not fainter than the popover's on ${ground}`);
    }
  }
});
