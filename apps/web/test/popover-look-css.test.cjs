const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The popover's branding, decided (V5 C, 2026-12-01; ui/styles/components.css .ui-popover): every popover wears a wash of the
 * accent's soft partner at its top, fading out by its foot, over its raised surface; no scope picks among looks any more. The
 * tooltip wears the same wash (decided 2026-12-03): one token, --sv-brand-wash (ui/styles/tokens.css), declared in each theme so
 * it is mixed from the soft partner of the theme it is drawn in, and it keeps every text on either surface at AA where it is
 * strongest, at the top. */
const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const rulesOf = (css) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }));
const ui = rulesOf(read("ui/styles/components.css"));
const tokens = rulesOf(read("ui/styles/tokens.css"));
const value = (body, name) => body.match(new RegExp(`${name}: ([^;]+);`))?.[1].trim();
const popover = () => ui.find((rule) => rule.selector === ".ui-popover").body;
const tooltip = () => ui.find((rule) => rule.selector === ".ui-tooltip").body;
const WASH = /--sv-brand-wash: linear-gradient\(color-mix\(in srgb, var\(--sv-accent-soft\) (\d+)%, transparent\), transparent\);/;
const light = () => tokens.find((rule) => rule.selector === ':root, [data-theme="light"]').body;
const dark = () => tokens.find((rule) => rule.selector === '[data-theme="dark"]' && /color-scheme: dark/.test(rule.body)).body;

test("every popover and every tooltip wears the wash: drawn on each itself, after its surface colour, with no scope or switch", () => {
  assert.match(popover(), /background: var\(--sv-surface-raised\); background-image: var\(--sv-brand-wash\);/, "the image comes after the surface colour, which the shorthand would reset");
  assert.match(tooltip(), /background: var\(--sv-tooltip-bg\); background-image: var\(--sv-brand-wash\);/);
  for (const body of [light(), dark()]) assert.match(body, WASH, "declared in each theme: the wash of the soft partner of its own theme");
  assert.equal(light().match(WASH)[1], dark().match(WASH)[1], "the same strength in both");
  assert.doesNotMatch(read("ui/styles/components.css") + read("ui/styles/tokens.css"), /data-sv-popover|--sv-popover-(edge|tint)/);
});

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const channel = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = (rgb) => 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const mix = (a, b, amount) => a.map((c, i) => c * amount + b[i] * (1 - amount));

test("the wash keeps the body, muted and subtle text at AA where it is strongest, in both themes", () => {
  const amount = Number(light().match(WASH)[1]) / 100;
  for (const [ground, body] of Object.entries({ light: light(), dark: dark() })) {
    const top = mix(hex(value(body, "--sv-accent-soft")), hex(value(body, "--sv-surface-raised")), amount);
    for (const ink of ["--sv-text", "--sv-text-muted", "--sv-text-subtle"]) {
      const r = ratio(hex(value(body, ink)), top);
      assert.ok(r >= 4.5, `${ground} ${ink} ${r.toFixed(2)}:1 on the wash's top`);
    }
  }
});

const rgba = (text) => { const m = text.match(/rgb\((\d+) (\d+) (\d+) \/ (\d+)%\)/); return [[+m[1], +m[2], +m[3]], +m[4] / 100]; };

test("the tooltip under the wash: its text at AA where the wash is strongest, its stem the wash's colour where it meets the bubble", () => {
  const amount = Number(light().match(WASH)[1]) / 100;
  for (const [ground, body] of Object.entries({ light: light(), dark: dark() })) {
    const top = mix(hex(value(body, "--sv-accent-soft")), hex(value(body, "--sv-tooltip-bg")), amount);
    const r = ratio(hex(value(body, "--sv-tooltip-text")), top);
    assert.ok(r >= 4.5, `${ground} tooltip text ${r.toFixed(2)}:1 on the wash's top`);
  }
  const css = read("ui/styles/components.css");
  assert.match(css, new RegExp(`\\.ui-tooltip\\[data-side="bottom"\\] \\.ui-tooltip-arrow \\{ fill: color-mix\\(in srgb, var\\(--sv-accent-soft\\) ${amount * 100}%, var\\(--sv-tooltip-bg\\)\\); \\}`), "opening below: the wash's top");
  assert.match(css, new RegExp(`\\.ui-tooltip:is\\(\\[data-side="left"\\], \\[data-side="right"\\]\\) \\.ui-tooltip-arrow \\{ fill: color-mix\\(in srgb, var\\(--sv-accent-soft\\) ${amount * 50}%, var\\(--sv-tooltip-bg\\)\\); \\}`), "beside: half of it");
});

test("over the lila grounds, where the wash's top melts in, the tooltip's ring still draws its edge: 1.75:1 and more (light), 1.9:1 (Grafito)", () => {
  for (const [ground, body, least] of [["light", light(), 1.75], ["dark", dark(), 1.9]]) {
    const [hue, alpha] = rgba(value(body, "--sv-tooltip-border"));
    const soft = hex(value(body, "--sv-accent-soft"));
    const grounds = { page: hex(value(body, "--sv-bg")), column: hex(value(body, "--sv-bg-sunken")), nav: hex(value(body, "--sv-bg-subtle")),
      selected: soft, alert: mix(soft, hex(value(body, "--sv-surface")), 0.88) };
    for (const [name, under] of Object.entries(grounds)) {
      const r = ratio(mix(hue, under, alpha), under);
      assert.ok(r >= least, `${ground} ring on ${name} ${r.toFixed(2)}:1`);
    }
  }
});
