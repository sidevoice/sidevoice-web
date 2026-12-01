const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The popover's branding, an open A/B (V5; ui/styles/tokens.css data-sv-popover, ui/styles/components.css .ui-popover): with no
 * scope a popover is drawn as it was (A), each scope sets amounts rather than colours (so the edge and the wash take the
 * popover's own theme and palette), and C's wash keeps every text on the surface at AA where it is strongest, at the top. */
const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const rulesOf = (css) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }));
const ui = rulesOf(read("ui/styles/components.css"));
const tokens = rulesOf(read("ui/styles/tokens.css"));
const scope = (look) => tokens.find((rule) => rule.selector === `[data-sv-popover="${look}"]`)?.body ?? "";
const value = (body, name) => body.match(new RegExp(`${name}: ([^;]+);`))?.[1].trim();

test("with no scope a popover is today's: the edge and the wash are drawn only under data-sv-popover", () => {
  const drawing = ui.filter((rule) => /--sv-popover-(edge|tint)/.test(rule.body));
  assert.ok(drawing.length > 0, "components.css draws the looks");
  for (const rule of drawing) assert.match(rule.selector, /^\[data-sv-popover\] \.ui-popover$/, rule.selector);
  for (const rule of ui.filter((entry) => /(^|,\s*|\s)\.ui-popover(\[[^\]]+\])?$/.test(entry.selector) && !entry.selector.startsWith("[data-sv-popover]"))) {
    assert.doesNotMatch(rule.body, /border-top|background-image/, `${rule.selector} leaves the top and the image to the looks`);
  }
});

test("each look sets amounts, not colours, and names the others' back to none", () => {
  assert.equal(value(scope("plain"), "--sv-popover-edge"), "initial");
  assert.equal(value(scope("plain"), "--sv-popover-tint"), "initial");
  assert.equal(value(scope("edge"), "--sv-popover-edge"), "2px");
  assert.equal(value(scope("edge"), "--sv-popover-tint"), "initial");
  assert.equal(value(scope("tint"), "--sv-popover-edge"), "initial");
  assert.match(value(scope("tint"), "--sv-popover-tint") ?? "", /^\d+%$/);
  const draw = ui.find((rule) => rule.selector === "[data-sv-popover] .ui-popover").body;
  assert.match(draw, /border-top: var\(--sv-popover-edge, 0px\) solid var\(--sv-accent\);/, "the edge in the accent of the popover's own theme");
  assert.match(draw, /color-mix\(in srgb, var\(--sv-accent-soft\) var\(--sv-popover-tint, 0%\), transparent\)/, "the wash of the soft partner of its own theme");
});

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const channel = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = (rgb) => 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("C keeps the body, muted and subtle text at AA where its wash is strongest, in both themes", () => {
  const amount = parseFloat(value(scope("tint"), "--sv-popover-tint")) / 100;
  const themes = {
    light: tokens.find((rule) => rule.selector === ':root, [data-theme="light"]').body,
    dark: tokens.find((rule) => rule.selector.startsWith('[data-theme="dark"], [data-theme="dark"][data-sv-palette]')).body,
  };
  for (const [theme, body] of Object.entries(themes)) {
    const surface = hex(value(body, "--sv-surface-raised")), soft = hex(value(body, "--sv-accent-soft"));
    const top = soft.map((c, i) => c * amount + surface[i] * (1 - amount));
    for (const ink of ["--sv-text", "--sv-text-muted", "--sv-text-subtle"]) {
      const r = ratio(hex(value(body, ink)), top);
      assert.ok(r >= 4.5, `${theme} ${ink} ${r.toFixed(2)}:1 on the wash's top`);
    }
  }
});
