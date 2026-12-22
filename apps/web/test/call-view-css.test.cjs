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

test("a short, wide window (a phone on its side) stands the band and the captions beside the creature, never over it", () => {
  const side = css.slice(css.indexOf("@media (max-height: 500px) and (min-aspect-ratio: 1 / 1) {"));
  assert.match(side, /> \.stage-band \{ grid-area: 1 \/ 2; \}/);
  assert.match(side, /> \.stage-slot \{ grid-area: 1 \/ 1 \/ 3 \/ 2; margin-bottom: 0; \}/);
  assert.match(side, /> \.stage-captions \{ grid-area: 2 \/ 2;/);
});
