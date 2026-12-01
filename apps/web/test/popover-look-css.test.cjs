const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The popover's branding, decided (V5 C, 2026-12-01; ui/styles/components.css .ui-popover): every popover wears a wash of the
 * accent's soft partner at its top, fading out by its foot, over its raised surface; no scope picks among looks any more. The wash
 * is mixed from the theme's own soft partner, so it follows the theme the popover is drawn in, and it keeps every text on the
 * surface at AA where it is strongest, at the top. */
const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const rulesOf = (css) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }));
const ui = rulesOf(read("ui/styles/components.css"));
const tokens = rulesOf(read("ui/styles/tokens.css"));
const value = (body, name) => body.match(new RegExp(`${name}: ([^;]+);`))?.[1].trim();
const popover = () => ui.find((rule) => rule.selector === ".ui-popover").body;
const WASH = /background-image: linear-gradient\(color-mix\(in srgb, var\(--sv-accent-soft\) (\d+)%, transparent\), transparent\);/;

test("every popover wears the wash: drawn on .ui-popover itself, after its surface colour, with no scope or switch", () => {
  const body = popover();
  assert.match(body, /background: var\(--sv-surface-raised\); background-image:/, "the image comes after the surface colour, which the shorthand would reset");
  assert.match(body, WASH, "the wash of the soft partner of its own theme");
  assert.doesNotMatch(read("ui/styles/components.css") + read("ui/styles/tokens.css"), /data-sv-popover|--sv-popover-(edge|tint)/);
});

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const channel = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = (rgb) => 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const mix = (a, b, amount) => a.map((c, i) => c * amount + b[i] * (1 - amount));

test("the wash keeps the body, muted and subtle text at AA where it is strongest, in both themes", () => {
  const amount = Number(popover().match(WASH)[1]) / 100;
  const light = tokens.find((rule) => rule.selector === ':root, [data-theme="light"]').body;
  const dark = tokens.find((rule) => rule.selector === '[data-theme="dark"]' && /color-scheme: dark/.test(rule.body)).body;
  for (const [ground, body] of Object.entries({ light, dark })) {
    const top = mix(hex(value(body, "--sv-accent-soft")), hex(value(body, "--sv-surface-raised")), amount);
    for (const ink of ["--sv-text", "--sv-text-muted", "--sv-text-subtle"]) {
      const r = ratio(hex(value(body, ink)), top);
      assert.ok(r >= 4.5, `${ground} ${ink} ${r.toFixed(2)}:1 on the wash's top`);
    }
  }
});
