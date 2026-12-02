const fs = require("node:fs"), path = require("node:path"), test = require("node:test"), assert = require("node:assert/strict");

/* The dock's devices trigger (an open decision: lib/dock-devices.ts, features/call/call-view.css "the dock's devices trigger"):
 * options the microphone's pill draws from its own `data-devices`, which the room's bar puts there in the dock alone. Today's is
 * the absence of it, so no rule outside an option changes what the 44px button drew; every option rule is the room's bar's; the
 * hit areas stay at 24px and more (28px where the pointer is coarse); the level's disc moves by transform and opacity alone. */
const src = path.join(__dirname, "../src");
const read = (file) => fs.readFileSync(path.join(src, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const css = read("features/call/call-view.css");
const lib = read("lib/dock-devices.ts");
const OPTIONS = JSON.parse(lib.match(/DOCK_DEVICES = (\[[^\]]+\]) as const/)[1]);
/** Every rule, @media bodies included: selector, body and the @media it sits in. */
const rules = [];
for (const block of css.matchAll(/@media([^{]+)\{((?:[^{}]*\{[^{}]*\})*)\s*\}|([^{}@]+)\{([^{}]*)\}/g)) {
  if (block[1]) for (const [, selector, body] of block[2].matchAll(/([^{}]+)\{([^{}]*)\}/g)) rules.push({ selector: selector.trim(), body: body.trim(), media: block[1].trim() });
  else rules.push({ selector: block[3].trim(), body: block[4].trim(), media: "" });
}
const scoped = rules.filter((rule) => rule.selector.includes("data-devices"));
const one = (selector, media = "") => {
  const found = rules.filter((rule) => rule.selector === selector && rule.media === media);
  assert.equal(found.length, 1, `${selector} @media ${media}`);
  return found[0];
};
const BAR = ".call-bar:not(.card-call-bar) #mic-control";

test("today's button is drawn as it was: unscoped, 44px, the bars at rest and the chevron on hover, focus, open or muted", () => {
  assert.equal(OPTIONS[0], "current");
  assert.match(css, /\.audio-devices-toggle \{ display: grid; place-items: center; width: 44px; height: var\(--sv-call-button, 48px\); padding: 0 0 0 4px; border: 0; border-radius: var\(--sv-radius-pill\) 0 0 var\(--sv-radius-pill\);/);
  assert.match(css, /\.audio-devices-toggle \.audio-chevron \{ opacity: 0; transform: rotate\(180deg\);/);
  // The disc is in no pill but an option's, and drawn by none but them.
  assert.equal(one(".mic-level-disc").body, "display: none;");
  assert.ok(!rules.some((rule) => !rule.selector.includes("data-devices") && /mic-level-disc/.test(rule.selector) && rule.body !== "display: none;"));
});

test("every option rule is the room's bar's, names a known option and never today's", () => {
  assert.ok(scoped.length >= 15, "the options' rules");
  for (const rule of scoped) {
    for (const value of rule.selector.matchAll(/data-devices="([^"]+)"/g)) assert.ok(OPTIONS.slice(1).includes(value[1]), `${value[1]}: ${rule.selector}`);
    for (const part of rule.selector.split(/,(?![^(]*\))/)) assert.ok(part.includes(BAR), `the room's bar only: ${part.trim()}`);
  }
  // Every option that draws a button by the microphone has rules of its own (in ⋮, there is none to draw).
  for (const option of OPTIONS.filter((value) => value !== "current" && value !== "menu")) assert.ok(scoped.some((rule) => rule.selector.includes(`data-devices="${option}"`)), option);
});

test("hit areas: the caret 24px wide (28px coarse) at the bar's height, the badge's round area 24px (28px) round its 16px disc, never under 24", () => {
  assert.match(one(`${BAR}[data-devices]`).body, /--dock-caret: 24px; --dock-badge: 24px; --dock-badge-disc: 16px;/);
  assert.match(one(`${BAR}[data-devices]`, "(pointer: coarse)").body, /^--dock-caret: 28px; --dock-badge: 28px;$/);
  const caret = one(`${BAR}:is([data-devices="caret"], [data-devices="caret-end"]) .audio-devices-toggle`);
  assert.match(caret.body, /width: var\(--dock-caret\);/);
  assert.doesNotMatch(caret.body, /height/, "the bar's height, as today's button");
  const badge = one(`${BAR}[data-devices="badge"] .audio-devices-toggle`);
  assert.match(badge.body, /width: var\(--dock-badge\); height: var\(--dock-badge\);/);
  assert.match(badge.body, /border-radius: 50%;/);
  // Logical sides throughout, so a right-to-left page mirrors them.
  for (const rule of scoped) assert.doesNotMatch(rule.body, /(^|; )(left|right|padding-left|padding-right|margin-left|margin-right):/, rule.selector);
});

test("the badge's geometry at every button size: its disc inside the dock's padding and inside its own hit area, clear of the silent marks", () => {
  // The rules the arithmetic below follows.
  const badge = one(`${BAR}[data-devices="badge"] .audio-devices-toggle`).body;
  assert.match(badge, /--badge-at: calc\(var\(--sv-call-button\) \* \.1464 \+ 1\.5px\);/);
  const edge = "calc(var(--badge-at) + var(--dock-badge-disc) / 2 + 2px - var(--dock-badge))";
  assert.ok(badge.includes(`bottom: ${edge}; inset-inline-start: ${edge};`), "the hit area's outer sides");
  assert.match(one(`${BAR}[data-devices="badge"] .audio-devices-toggle::before`).body, /top: 2px; inset-inline-end: 2px; width: var\(--dock-badge-disc\); height: var\(--dock-badge-disc\);/);
  assert.match(css, /\.call-bar \.call-actions \{ grid-row: 2; display: flex; align-items: center; gap: var\(--sv-space-3\); padding: var\(--sv-space-2\);/, "the dock's 8px padding");
  assert.match(css, /\.mic-silent-mark \{ top: calc\(var\(--call-corner, calc\(var\(--sv-call-button\) \/ 2\)\) \* \.2929 - 5px\);/, "the dot at the top end");
  assert.match(css, /\.mic-silent-mark \{ bottom: var\(--mic-glyph-bottom, calc\(var\(--sv-call-button\) \/ 2 - 17px\)\); inset-inline-end: var\(--mic-glyph-end, calc\(var\(--sv-call-button\) \/ 2 - 17px\)\);/, "the glyph at the foot's end");
  const disc = 16, padding = 8;
  for (const button of [40, 48, 56]) for (const hit of [24, 28]) {
    const r = button / 2, at = button * 0.1464 + 1.5;
    // The disc and its 1px edge, from the microphone's centre along the diagonal, stay inside the dock's padding (the tray's
    // round end is concentric with the microphone there).
    assert.ok((r - at) * Math.SQRT2 + disc / 2 + 1 <= r + padding - 0.5, `disc inside the dock at ${button}px`);
    // The disc is inside its hit circle, which reaches out from it.
    const off = hit / 2 - disc / 2 - 2;
    assert.ok(off >= 0 && off * Math.SQRT2 + disc / 2 <= hit / 2, `disc inside its ${hit}px hit circle`);
    // Clear of the glyph (its start edge, from the pill's start, at r + 3) and of the dot (its foot at r × 0.2929 + 5 from the top).
    assert.ok(r + 3 - (at + disc / 2) >= 3, `clear of the glyph at ${button}px`);
    assert.ok(button - at - disc / 2 - (r * 0.2929 + 5) >= 3, `clear of the dot at ${button}px`);
  }
});

test("hover only where something hovers; the badge's wash on its disc", () => {
  for (const rule of scoped.filter((rule) => /:hover/.test(rule.selector))) assert.match(rule.media, /hover: hover/, rule.selector);
  assert.equal(one(`${BAR}[data-devices="badge"] .audio-devices-toggle:hover::before`, "(hover: hover)").body, "background-image: linear-gradient(var(--sv-hover), var(--sv-hover));");
});

test("the level's disc: the button's size behind its icon, transform and opacity from --mic-level, no transition; none muted or silent; still where motion is reduced", () => {
  const disc = one(`${BAR}[data-devices] .mic-level-disc`);
  assert.match(disc.body, /z-index: -1;/);
  assert.match(disc.body, /width: var\(--sv-call-button\); height: var\(--sv-call-button\);/);
  assert.match(disc.body, /opacity: calc\(var\(--mic-level, 0\) \* \.35\); transform: scale\(calc\(\.55 \+ var\(--mic-level, 0\) \* \.45\)\);/);
  assert.match(disc.body, /pointer-events: none;/);
  assert.doesNotMatch(disc.body, /transition|animation/);
  assert.equal(one(`${BAR}[data-devices]:is([data-muted="true"], [data-silent]) .mic-level-disc`).body, "display: none;");
  assert.equal(one(`${BAR}[data-devices] .mic-level-disc`, "(prefers-reduced-motion: reduce)").body, "transform: none;");
  assert.equal(one(`:root[data-motion="still"] ${BAR}[data-devices] .mic-level-disc`).body, "transform: none;");
});

test("the silent microphone's dot and glyph keep to the microphone when the caret is after it (moved in by the caret's width)", () => {
  const shift = one(`:is([data-sv-mic-mark="dot"], [data-sv-mic-mark="dim"]) ${BAR}[data-devices="caret-end"] .mic-silent-mark`);
  assert.equal(shift.body, "margin-inline-end: var(--dock-caret);");
});
