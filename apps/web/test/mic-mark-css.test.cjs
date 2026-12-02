const fs = require("node:fs"), path = require("node:path"), test = require("node:test"), assert = require("node:assert/strict");

/* The silent microphone's mark on its button (an open decision: lib/mic-silent-mark.ts, features/call/call-view.css "the silent
 * microphone's mark"): options a `data-sv-mic-mark` scope on the page's root draws, on the room's bar alone. Today's ring is the
 * absence of the scope, so it is drawn as it was; every option rule names its scope and leaves the floating card's bar
 * (.card-call-bar) its ring. */
const src = path.join(__dirname, "../src");
const read = (file) => fs.readFileSync(path.join(src, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const css = read("features/call/call-view.css");
const lib = read("lib/mic-silent-mark.ts");
/** Every rule, @media bodies included: selector and body. */
const rules = [...css.replace(/@media[^{]+\{/g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body: body.trim() }));
const scoped = rules.filter((rule) => rule.selector.includes("data-sv-mic-mark"));
const MARKS = JSON.parse(lib.match(/MIC_SILENT_MARKS = (\[[^\]]+\]) as const/)[1]);
const OPTIONS = MARKS.slice(1);

test("today's ring is drawn as it was, unscoped; the pill's own mark draws nothing outside an option", () => {
  assert.equal(MARKS[0], "ring");
  assert.match(css, /#mic-control\[data-silent\] #mute \{ box-shadow: 0 0 0 2px var\(--sv-warning\); \}/);
  assert.match(css, /\.mic-silent-mark \{ display: none; animation: mic-silent-mark-in var\(--sv-dur-enter\) var\(--sv-ease-out\); \}/);
  const loose = rules.filter((rule) => !rule.selector.includes("data-sv-mic-mark") && /mic-silent-mark/.test(rule.selector));
  for (const rule of loose) assert.match(rule.body, /^(display: none; animation: mic-silent-mark-in [^;]+|animation: none);$/, rule.selector);
});

test("every option rule names a known option, never today's, and only the room's bar", () => {
  assert.ok(scoped.length >= 10, "the options' rules");
  const named = new Set();
  for (const rule of scoped) {
    for (const value of rule.selector.matchAll(/data-sv-mic-mark="([^"]+)"/g)) {
      assert.ok(OPTIONS.includes(value[1]), `${value[1]}: ${rule.selector}`);
      named.add(value[1]);
    }
    for (const part of rule.selector.split(/,(?![^(]*\))/)) assert.match(part, /\.call-bar:not\(\.card-call-bar\)/, `the room's bar only: ${part.trim()}`);
  }
  assert.deepEqual([...named].sort(), [...OPTIONS].sort(), "every option is drawn");
});

test("every option takes today's ring away; the edge puts its thin one inside the rim", () => {
  const away = scoped.find((rule) => rule.body === "box-shadow: none;" && / #mic-control\[data-silent\] #mute$/.test(rule.selector));
  assert.ok(away, "the ring taken away");
  for (const option of OPTIONS) assert.ok(away.selector.includes(`[data-sv-mic-mark="${option}"]`), option);
  const edge = scoped.find((rule) => rule.selector.startsWith('[data-sv-mic-mark="edge"]') && /box-shadow/.test(rule.body));
  assert.equal(edge.body, "box-shadow: inset 0 0 0 1.5px var(--sv-warning);");
  // Later than the rule that takes the ring away, at the same weight: the edge wins.
  assert.ok(rules.indexOf(edge) > rules.indexOf(away));
});

test("an option's ink never covers the hold's look or a disabled button's; only the dot and the glyph draw the pill's mark", () => {
  for (const rule of scoped.filter((rule) => /(^|; )color:/.test(rule.body) && / #mute/.test(rule.selector))) {
    assert.match(rule.selector, /#mute:not\(\.holding, :disabled\)$/, rule.selector);
  }
  const shown = scoped.filter((rule) => /display: block/.test(rule.body) && /\.mic-silent-mark$/.test(rule.selector));
  assert.equal(shown.length, 1);
  assert.match(shown[0].selector, /^:is\(\[data-sv-mic-mark="dot"\], \[data-sv-mic-mark="dim"\]\) /);
  // The dot in the status colours' amber, its edge the warning's ink (a StatusDot's "attention").
  const dot = scoped.find((rule) => rule.selector.startsWith('[data-sv-mic-mark="dot"]') && /background/.test(rule.body));
  assert.match(dot.body, /background: var\(--sv-status-attention\); box-shadow: inset 0 0 0 1px var\(--sv-status-attention-edge\),/);
});

test("the mark's pop: opacity and scale only, at once under reduced motion and on a page that holds still", () => {
  assert.match(css, /@keyframes mic-silent-mark-in \{ from \{ opacity: 0; transform: scale\(\.4\); \} \}/);
  // The pop is declared at the bare class's weight, so the guards (as light, later) win over it; an option only shows the mark.
  const pops = rules.filter((rule) => /animation: mic-silent-mark-in/.test(rule.body));
  assert.deepEqual(pops.map((rule) => rule.selector), [".mic-silent-mark"]);
  assert.ok(!scoped.some((rule) => /animation/.test(rule.body)), "no option names an animation");
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.mic-silent-mark \{ animation: none; \} \}/);
  assert.match(css, /:root\[data-motion="still"\] \.mic-silent-mark \{ animation: none; \}/);
});
