const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* What T8b changed in the Switch and the Segmented control, the parts no jsdom test can see: the switch's thumb resting a
 * little smaller off and growing on its spring (A), B's thumb starting bigger and its check optional, C gone, and the motion
 * held for reduced motion; the segmented indicator (decided: the raised white, no edge of its own) and its neutral hover. */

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

test("Segmented: the indicator draws from the well's four properties — a flat track, the raised white with no edge of its own, lifted by its shadow", () => {
  const well = rule(css, ".ui-segmented");
  assert.match(well, /--seg-ind-bg: var\(--sv-surface\); --seg-ind-edge: transparent; --seg-on-ink: var\(--sv-text\);/);
  assert.match(well, /--seg-ind-depth: 0 0 0 \.5px rgb\(32 16 54 \/ 9%\), 0 1px 2px rgb\(32 16 54 \/ 9%\);/);
  // A flat track (premium redesign, 2026-12-22): no ring round it, no shade inside, no hairline between its segments.
  assert.match(well, /border-radius: var\(--sv-radius-md\); background: var\(--sv-bg-sunken\);/);
  assert.doesNotMatch(well, /box-shadow/);
  assert.doesNotMatch(css, /\.ui-segment[^{]*::before/);
  assert.match(rule(css, ".ui-segmented-indicator"), /background: var\(--seg-ind-bg\); box-shadow: inset 0 0 0 1px var\(--seg-ind-edge\), var\(--seg-ind-depth\);/);
  assert.match(rule(css, '.ui-segment[aria-checked="true"]'), /color: var\(--seg-on-ink\);/);
  // The chosen words in the full ink, the others muted: what marks the choice besides the shadow.
  assert.ok(contrast(colour("var(--sv-text)"), colour("var(--sv-surface)")) >= 7);
  assert.doesNotMatch(css, /data-sv-segmented/, "the comparison's scopes are gone");
});

test("Segmented hover is neutral: a wash of the indicator's shape on an unchosen segment, firmer pressed; labels cut with an ellipsis", () => {
  assert.match(rule(css, ".ui-segment::after"), /inset: 0; z-index: -1; border-radius: inherit; background: transparent;/);
  const hover = /@media \(hover: hover\) \{ (\.ui-segment:not\(\[aria-checked="true"\]\):not\(:disabled\):hover \{ color.*?) \}\s*@media \(pointer: coarse\)/.exec(css);
  assert.ok(hover, "the hover block");
  assert.match(hover[1], /\.ui-segment:not\(\[aria-checked="true"\]\):not\(:disabled\):hover::after \{ background: var\(--sv-hover\); \}/);
  assert.match(hover[1], /:hover:active::after \{ background: var\(--sv-pressed\); \}/);
  assert.doesNotMatch(hover[1], /--sv-accent/);
  // Hover never touches the chosen segment's ink (an option's accent words stay theirs).
  assert.doesNotMatch(hover[1], /\.ui-segment:hover/);
  assert.match(rule(css, ".ui-segment-label"), /min-width: 0; overflow: hidden; text-overflow: ellipsis; line-height: 1\.5;/);
  assert.match(fs.readFileSync(__dirname + "/../src/ui/primitives/Segmented.tsx", "utf8"), /<span className="ui-segment-label">\{item\.label\}<\/span>/);
});

test("drag (operator, 2026-12-03): a horizontal move on Segmented or a Switch is the control's, a vertical one scrolls; no drag selects their words", () => {
  for (const selector of [".ui-segmented", ".ui-switch"]) {
    const body = rule(css, selector);
    assert.match(body, /touch-action: pan-y pinch-zoom;/, selector);
    assert.match(body, /user-select: none;/, selector);
  }
  // Pressed, the indicator gives a little; its scale rides the indicator's own transition, which reduced motion and still drop.
  assert.match(rule(css, ".ui-segmented[data-grabbed] > .ui-segmented-indicator"), /scale: \.96;/);
  assert.match(rule(css, ".ui-segmented[data-indicator-ready] > .ui-segmented-indicator"), /transition-property: translate, width, scale;/);
  // Where the engine animates the edges (indicator.ts), the edges rule shared with Tabs weighs as much: Segmented's own comes
  // after it, with the scale, so the press's give and the snap from where it was let go both run there too.
  const edges = ".ui-segmented[data-indicator-ready][data-indicator-edges] > .ui-segmented-indicator";
  assert.match(rule(css, edges), /transition-property: --ind-l, --ind-r, scale;/);
  assert.ok(css.indexOf(edges + " {") > css.indexOf(":is(.ui-tabs, .ui-segmented)[data-indicator-ready][data-indicator-edges] > :is(.ui-tabs-indicator, .ui-segmented-indicator) {"));
  // Dragged: the segment under it wears the chosen ink, the chosen one the others' while it is away.
  assert.match(rule(css, '.ui-segmented[data-dragging] .ui-segment[data-under]'), /color: var\(--seg-on-ink\);/);
  assert.match(rule(css, '.ui-segmented[data-dragging] .ui-segment[aria-checked="true"]:not([data-under])'), /color: var\(--sv-text-muted\);/);
  // The switch's track and thumb say the side it would land on, over the hover's colours (later and heavier) and in B's look.
  assert.match(rule(css, '.ui-switch[data-drag-side="on"]:not(:disabled)'), /background: var\(--sv-accent\);/);
  assert.match(rule(css, '.ui-switch[data-drag-side="off"]:not(:disabled)'), /background: var\(--sv-switch-track-off\);/);
  // The hover stands aside while it is dragged or held on a side, so a hovered track never says the other side.
  assert.match(css, /\.ui-switch\[aria-checked="true"\]:not\(:disabled, \[data-drag-side\]\):hover \{ background: var\(--sv-accent-hover\);/);
  assert.match(css, /\.ui-switch:not\(:disabled, \[data-drag-side\]\):hover \{ background: var\(--sv-text-subtle\);/);
  assert.ok(css.indexOf('[data-sv-switch="grow"] .ui-switch[data-drag-side="off"] .ui-switch-thumb') > css.indexOf('[data-sv-switch="grow"] .ui-switch[aria-checked="true"] .ui-switch-thumb'), "after B's own");
});
