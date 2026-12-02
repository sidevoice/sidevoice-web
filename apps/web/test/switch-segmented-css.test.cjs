const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* What T8b changed in the Switch and the Segmented control, the parts no jsdom test can see: the switch's thumb resting a
 * little smaller off and growing on its spring (A), B's thumb starting bigger and its check optional, C gone, and the motion
 * held for reduced motion; the segmented indicator's edge of 3:1 against its well (measured from the tokens), its options
 * for the comparison, and its neutral hover. */

// A stylesheet, comments out and one space per run of whitespace.
const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const css = read("ui/styles/components.css");
const tokens = read("ui/styles/tokens.css");
/** The bodies of every rule whose whole selector is `selector`, inside `text`, as one. */
const rule = (text, selector) => {
  const found = [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, head]) => head.trim() === selector);
  assert.ok(found.length, selector);
  return found.map((match) => match[2]).join(" ");
};

/** The light theme's value of a colour token (a hex, or color-mix in srgb of two of them, or of one and black). */
const light = rule(tokens, ":root, [data-theme=\"light\"]");
const hex = (value) => { const h = value.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
function colour(value) {
  value = value.trim();
  if (value.startsWith("#")) return hex(value);
  if (value === "black") return [0, 0, 0];
  // A token (its fallback, if any, is another theme's: the light one always declares it).
  const token = /^var\((--[\w-]+)(?:, .+)?\)$/.exec(value);
  if (token) return colour(new RegExp(`${token[1]}: ([^;]+);`).exec(light)[1]);
  const mix = /^color-mix\(in srgb, (.+) (\d+)%, (.+)\)$/.exec(value);
  if (mix) { const [a, b, p] = [colour(mix[1]), colour(mix[3]), Number(mix[2]) / 100]; return a.map((v, i) => v * p + b[i] * (1 - p)); }
  throw new Error("not a colour: " + value);
}
const luminance = (rgb) => { const [r, g, b] = rgb.map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("Switch A: the thumb rests at .85 off and grows to 1 on, its size and its travel on its own spring; the squash is a transform over its size", () => {
  const thumb = rule(css, ".ui-switch-thumb");
  assert.match(thumb, /scale: \.85;/);
  assert.match(thumb, /translate var\(--sv-spring-snappy-dur\) var\(--sv-spring-snappy\), scale var\(--sv-spring-snappy-dur\) var\(--sv-spring-snappy\)/);
  assert.match(rule(css, '.ui-switch[aria-checked="true"] .ui-switch-thumb'), /translate: var\(--sw-travel\) 0; scale: 1;/);
  // The in-flight squash multiplies the size (transform), never sets `scale`, so it cannot snap the thumb back to full size.
  for (const name of ["ui-switch-squash-on", "ui-switch-squash-off"]) {
    const frames = new RegExp(`@keyframes ${name} \\{(.*?\\}) \\}`).exec(css)[1];
    assert.match(frames, /40% \{ transform: scale\(1\.18, \.92\); \}/, name);
    assert.doesNotMatch(frames, /(^|[\s{;])scale:/, name);
  }
});

test("Switch B: off at .8 (it was .7), on at 1; its check shown unless an ancestor turns it off; C is gone", () => {
  assert.match(rule(css, '[data-sv-switch="grow"] .ui-switch .ui-switch-thumb'), /scale: \.8;/);
  assert.match(rule(css, '[data-sv-switch="grow"] .ui-switch[aria-checked="true"] .ui-switch-thumb'), /scale: 1;/);
  assert.match(rule(css, '[data-sv-switch="grow"] .ui-switch-check'), /display: block;/);
  assert.match(rule(css, '[data-sv-switch-check="off"] .ui-switch-check'), /display: none;/);
  // A's squash never plays in B: B's "none" is as heavy as A's touched rules and comes after them.
  assert.match(rule(css, '[data-sv-switch="grow"] .ui-switch[data-touched] .ui-switch-thumb'), /animation: none;/);
  assert.ok(css.indexOf('[data-sv-switch="grow"] .ui-switch[data-touched] .ui-switch-thumb') > css.indexOf('.ui-switch[data-touched][aria-checked="false"] .ui-switch-thumb'));
  // B's size on its own curve, no overshoot (only A's grows on the spring).
  assert.match(rule(css, '[data-sv-switch="grow"] .ui-switch .ui-switch-thumb'), /scale var\(--sv-dur-swap\) var\(--sv-ease-out\)/);
  // After B's own rule, so it wins at the same weight.
  assert.ok(css.indexOf('[data-sv-switch-check="off"] .ui-switch-check') > css.indexOf('[data-sv-switch="grow"] .ui-switch-check'));
  assert.ok(!css.includes('data-sv-switch="classic"'), "C dropped (operator, 2026-12-01)");
});

test("Switch under reduced motion: no squash, and only the colour fades (the thumb's place and size jump)", () => {
  const reduced = /@media \(prefers-reduced-motion: reduce\) \{ \.ui-switch \.ui-switch-thumb, \[data-sv-switch\] \.ui-switch \.ui-switch-thumb \{ ([^}]*) \}/.exec(css);
  assert.ok(reduced);
  assert.match(reduced[1], /animation: none !important; transition: background-color var\(--sv-dur-fast\) linear !important;/);
});

test("Segmented: the indicator draws from the well's four properties, its edge an inset ring of 3:1 against the well", () => {
  const well = rule(css, ".ui-segmented");
  assert.match(well, /--seg-ind-bg: var\(--sv-surface\); --seg-ind-edge: var\(--sv-border-strong\); --seg-on-ink: var\(--sv-text\);/);
  assert.match(rule(css, ".ui-segmented-indicator"), /background: var\(--seg-ind-bg\); box-shadow: inset 0 0 0 1px var\(--seg-ind-edge\), var\(--seg-ind-depth\);/);
  assert.match(rule(css, '.ui-segment[aria-checked="true"]'), /color: var\(--seg-on-ink\);/);
  const ground = colour("var(--sv-bg-sunken)");
  assert.ok(contrast(colour("var(--sv-border-strong)"), ground) >= 3, "the default edge against the well");
  // The options' edges and words, measured the same way (today's white is the one that relies on its shadow).
  const option = (scope) => rule(css, `[data-sv-segmented="${scope}"] .ui-segmented`);
  assert.match(option("white"), /--seg-ind-edge: transparent;/);
  for (const scope of ["accent", "mustard"]) {
    const body = option(scope);
    const edge = /--seg-ind-edge: (color-mix\([^;]*\));/.exec(body)[1];
    assert.ok(contrast(colour(edge), ground) >= 3, `${scope}: its edge against the well`);
    const fill = colour(/--seg-ind-bg: ([^;]+);/.exec(body)[1]);
    // A theme with no tonal of its own (Grafito) falls back to the accent's soft pair, as Button does.
    if (scope === "mustard") assert.match(body, /--seg-ind-bg: var\(--sv-button-tonal-bg, var\(--sv-accent-soft\)\);.*--seg-on-ink: var\(--sv-button-tonal-fg, var\(--sv-accent-text\)\);/);
    assert.ok(contrast(colour(/--seg-on-ink: ([^;]+);/.exec(body)[1]), fill) >= 4.5, `${scope}: its words on its fill`);
  }
});

test("Segmented hover is neutral: a wash of the indicator's shape on an unchosen segment, firmer pressed; labels cut with an ellipsis", () => {
  assert.match(rule(css, ".ui-segment::after"), /inset: 0; z-index: -1; border-radius: inherit; background: transparent;/);
  const hover = /@media \(hover: hover\) \{ (\.ui-segment:not\(\[aria-checked="true"\]\):not\(:disabled\):hover \{ color.*?) \}\s*@media \(pointer: coarse\)/.exec(css);
  assert.ok(hover, "the hover block");
  assert.match(hover[1], /\.ui-segment:not\(\[aria-checked="true"\]\):not\(:disabled\):hover::after \{ background: var\(--sv-hover\); \}/);
  assert.match(hover[1], /:hover:active::after \{ background: var\(--sv-pressed\); \}/);
  assert.doesNotMatch(hover[1], /--sv-accent/);
  // Hover never touches the chosen segment's ink (an option's accent or ochre words stay theirs).
  assert.doesNotMatch(hover[1], /\.ui-segment:hover/);
  assert.match(rule(css, ".ui-segment-label"), /min-width: 0; overflow: hidden; text-overflow: ellipsis; line-height: 1\.5;/);
  assert.match(fs.readFileSync(__dirname + "/../src/ui/primitives/Segmented.tsx", "utf8"), /<span className="ui-segment-label">\{item\.label\}<\/span>/);
});
