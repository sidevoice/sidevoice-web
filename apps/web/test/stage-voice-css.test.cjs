const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

// The stage's voice cards' stylesheet, comments out and one space per run of whitespace, as rules: selector and body.
const css = fs.readFileSync(__dirname + "/../src/features/call/stage-voice.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }));
const declared = (selector, property) => rules.find((rule) => rule.selector === selector)?.body.match(new RegExp(`(?:^|[\\s;])${property}: ([^;]+)`))?.[1].trim();

test("the reply card's three lines are centred: the strip the line before shows in is its bubble's top padding", () => {
  // The strip is the bubble's top padding: the window reaches the card's edge, and the lines under it start where the padding ends.
  const bubble = fs.readFileSync(__dirname + "/../src/features/conversation/bubble.css", "utf8").replace(/\s+/g, " ");
  const [, top] = bubble.match(/\.chat-bubble \{[^}]*padding: (\d+px) 14px 10px;/);
  assert.equal(declared(".vcap .paged-text", "--paged-peek"), top);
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
