const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

// The call view's stylesheet, comments out and one space per run of whitespace, as rules: selector and body.
const css = fs.readFileSync(__dirname + "/../src/features/call/call-view.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }));

test("the transcript's button stands in the stage's band, placed by nothing else, without an unread mark", () => {
  assert.equal(rules.find((rule) => rule.selector === ".transcript-entry-dot"), undefined);
  const button = rules.filter((rule) => /\.transcript-entry(?![-\w])/.test(rule.selector));
  assert.ok(button.some((rule) => rule.selector === ".stage-band > .transcript-entry"));
  for (const rule of button) assert.doesNotMatch(rule.body, /(^|[\s;])position:/, rule.selector);
});

test("the creature stands on the plain page: the room's tile has no ground, edge, corner or shadow, and nothing is drawn over it", () => {
  const tile = rules.filter((rule) => /\.stage-(tile|canvas)/.test(rule.selector) && !/\[data-card\]/.test(rule.selector));
  assert.ok(tile.length > 3);
  for (const rule of tile) assert.doesNotMatch(rule.body, /(^|[\s;])(background|border|border-radius|box-shadow|outline|content)\s*:/, rule.selector);
});

test("a short, wide window (a phone on its side) stands the notices, the band and the captions beside the creature, over the bar", () => {
  const side = css.slice(css.indexOf("@media (max-height: 500px) and (min-aspect-ratio: 1 / 1) {"));
  // The notices alone give their height up, and scroll: the band and the captions keep what they hold.
  assert.match(side, /grid-template-rows: minmax\(0, auto\) min-content minmax\(min-content, 1fr\) auto;/);
  assert.match(side, /> \.room-notices \{ grid-area: 1 \/ 2; min-height: 0; overflow-y: auto;/);
  assert.match(side, /> \.stage-band \{ grid-area: 2 \/ 2;/);
  assert.match(side, /> \.stage-slot \{ grid-area: 1 \/ 1 \/ 4 \/ 2; margin-bottom: 0; \}/);
  assert.match(side, /> \.stage-captions \{ grid-area: 3 \/ 2;/);
  assert.match(side, /\.call-bar \{ grid-area: 4 \/ 1 \/ auto \/ -1;/);
  // Can't receive is in the column's flow, so it never reaches the bar; a failed join is off the creature's column.
  assert.match(side, /\.stage-holding \{ position: static;/);
  assert.match(side, /\.join-status\[data-state="failed"\]:not\(\[data-help\]\) \{ inset-inline: calc\(\(100% - var\(--sv-space-3\)\) \* \.4 \+ var\(--sv-space-3\)\) 0;/);
});

test("a large text setting: the title, its machine and Can't receive grow as the stage's text does, and the band with them", () => {
  const body = (selector) => rules.find((rule) => rule.selector === selector).body;
  for (const [selector, size] of [[".stage-title", "lg"], [".stage-title .stage-machine", "sm"], [".stage-holding", "sm"]])
    assert.ok(body(selector).includes(`font-size: calc(var(--sv-font-${size}-base) * var(--sv-stage-text-scale, 1));`), selector);
  assert.match(body(".stage-band"), /(^|[\s;])min-height: var\(--sv-header-height\);/);
  assert.doesNotMatch(body(".stage-band"), /(^|[\s;])height:/);
});

test("the room's error hangs under the band, so the title and the transcript's button stay in reach", () => {
  assert.match(rules.find((rule) => rule.selector === "#error.stage-error").body, /position: absolute; z-index: 30; top: 100%;/);
});

test("a failed join over the captions' row takes the badge away while it shows", () => {
  const rule = rules.find((r) => /^\.call-column:has\(\.join-status\[data-state="failed"\]:not\(\[data-help\]\)\) .*\.stage-tags$/.test(r.selector));
  assert.match(rule.body, /visibility: hidden/);
});
