const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

// The stage's voice cards' stylesheet, comments out and one space per run of whitespace, as rules: selector and body.
const css = fs.readFileSync(__dirname + "/../src/features/call/stage-voice.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }));
const declared = (selector, property) => rules.find((rule) => rule.selector === selector)?.body.match(new RegExp(`(?:^|[\\s;])${property}: ([^;]+)`))?.[1].trim();

test("the reply card's three lines are centred: one length is its top and bottom padding and the strip the line before shows in", () => {
  const pad = declared(".vcap.card.agent", "--vcap-pad-y");
  assert.ok(pad, "the card names its vertical padding once");
  assert.equal(declared(".vcap.card.agent", "padding-block"), "var(--vcap-pad-y)");
  // The strip is that padding: the window reaches the card's edge, and the lines under it start where the padding ends.
  assert.equal(declared(".vcap .paged-text", "--paged-peek"), "var(--vcap-pad-y)");
});

test("the reply card's tail (T40) stands on the card's edge, under its words, inside the gap the framing keeps over the card", () => {
  const tail = '.vcap .balloon-tail[data-tail="card"]';
  assert.equal(declared(tail, "z-index"), "-1");
  assert.equal(declared(tail, "top"), "calc(-.5px - var(--vtail-h))");
  // At most 34px wide and 12/28 of that tall (14.6px), reached only on a tile at least 729px tall, whose gap (3.5% of it) is 25px
  // and more; on the smallest tiles (the 14px gap floor) the tail is 22px wide, 9.4px tall.
  assert.equal(declared(".vcap.card.agent", "--vtail-w"), "clamp(22px, calc(28 * var(--vu, 1px)), 34px)");
  assert.equal(declared(".vcap.card.agent", "--vtail-h"), "calc(var(--vtail-w) * 12 / 28)");
  // The reply pops out of the tail's tip (docked on the desktop card, where no creature is over it, it has none: DockedVoice).
  assert.equal(declared(".vcap.card.agent", "transform-origin"), "50% calc(-1 * var(--vtail-h))");
});

test("cards come in short and leave shorter, inside the time their callers keep them (SENT_LEAVING_MS 500)", () => {
  assert.match(declared(".vcap", "animation"), /^vcap-show 160ms .*, vcap-rise 300ms /);
  const leave = declared(".vcap[data-leaving]", "animation");
  assert.match(leave, /^vcap-out (\d+)ms /);
  assert.ok(Number(leave.match(/(\d+)ms/)[1]) < 500);
});

test("captions crossing: the words leaving are gone at once as the other speaker's come in, and leave as before when nothing does", () => {
  const rule = rules.find((r) => r.selector === ".stage-captions:has(> .vcap:not([data-leaving])) > .vcap[data-leaving]");
  assert.match(rule.body, /^ ?visibility: hidden; ?$/);
});
