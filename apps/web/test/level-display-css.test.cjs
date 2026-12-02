const fs = require("node:fs"), path = require("node:path"), test = require("node:test"), assert = require("node:assert/strict");

/* Where the microphone's level shows (an open decision: lib/level-display.ts, features/call/call-view.css "where the level shows"):
 * options the microphone's pill draws from its own `data-level`, which the room's bar (the dock) puts there. Today's is the absence
 * of it, so no rule outside an option changes what was drawn; every option rule is the room's bar's; the bars of "bars" are never a
 * stop; the level grows by transform alone and, where motion is reduced, only brightens (opacity). The turn bubble's bars, where
 * they are the one place it shows, brighten by opacity alone too (voice-bars.css). */
const src = path.join(__dirname, "../src");
const read = (file) => fs.readFileSync(path.join(src, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const css = read("features/call/call-view.css");
const bars = read("features/conversation/voice-bars.css");
const lib = read("lib/level-display.ts");
const OPTIONS = JSON.parse(lib.match(/LEVEL_DISPLAYS = (\[[^\]]+\]) as const/)[1]);
/** Every rule, @media bodies included: selector, body and the @media it sits in. */
function rulesOf(sheet) {
  const found = [];
  for (const block of sheet.matchAll(/@media([^{]+)\{((?:[^{}]*\{[^{}]*\})*)\s*\}|([^{}@]+)\{([^{}]*)\}/g)) {
    if (block[1]) for (const [, selector, body] of block[2].matchAll(/([^{}]+)\{([^{}]*)\}/g)) found.push({ selector: selector.trim(), body: body.trim(), media: block[1].trim() });
    else found.push({ selector: block[3].trim(), body: block[4].trim(), media: "" });
  }
  return found;
}
const rules = rulesOf(css);
const scoped = rules.filter((rule) => rule.selector.includes("data-level"));
const one = (selector, media = "", from = rules) => {
  const found = from.filter((rule) => rule.selector === selector && rule.media === media);
  assert.equal(found.length, 1, `${selector} @media ${media}`);
  return found[0];
};
const BAR = ".call-bar:not(.card-call-bar) #mic-control";

test("today's is the default and no attribute: the options are the disc, the bars and the turn bubble", () => {
  assert.deepEqual(OPTIONS, ["current", "disc", "bars", "turn"]);
  assert.equal(one(".mic-level-bars").body, "display: none;");
  // The bars of "bars" are drawn by no rule but that option's.
  assert.ok(!rules.some((rule) => /mic-level-bars/.test(rule.selector) && !rule.selector.includes("data-level") && rule.body !== "display: none;"));
});

test("every option rule is the room's bar's and names a known option, never today's", () => {
  assert.ok(scoped.length >= 12, "the options' rules");
  for (const rule of scoped) {
    for (const value of rule.selector.matchAll(/data-level="([^"]+)"/g)) assert.ok(OPTIONS.slice(1).includes(value[1]), `${value[1]}: ${rule.selector}`);
    for (const part of rule.selector.split(/,(?![^(]*\))/)) assert.ok(part.includes(BAR), `the room's bar only: ${part.trim()}`);
    // Logical sides throughout, so a right-to-left page mirrors them.
    assert.doesNotMatch(rule.body, /(^|; )(left|right|padding-left|padding-right|margin-left|margin-right):/, rule.selector);
  }
  // Nothing moves on the way: the level follows its readings.
  for (const rule of scoped) assert.doesNotMatch(rule.body, /transition|animation/, rule.selector);
});

test("disc and turn: today's button shows its chevron alone (its bars gone), only where it is today's button", () => {
  const which = `${BAR}:not([data-devices]):is([data-level="disc"], [data-level="turn"]) .audio-devices-toggle`;
  assert.equal(one(`${which} .mic-wave`).body, "display: none;");
  assert.equal(one(`${which} .audio-chevron`).body, "opacity: 1;");
  // The disc's own rules are the trigger options' and the disc display's (dock-devices-css.test.cjs holds their look).
  assert.ok(rules.some((rule) => rule.selector === `${BAR}:is([data-devices], [data-level="disc"]) .mic-level-disc` && /display: block;/.test(rule.body)));
});

test("bars: a meter before the microphone, as wide as today's button, never a stop; dots at rest muted or silent; a badge moves along by them", () => {
  assert.equal(one(`${BAR}[data-devices][data-level="bars"]`).body, "--dock-bars: 36px;");
  const meter = one(`${BAR}[data-level="bars"] .mic-level-bars`).body;
  assert.match(meter, /display: grid;/);
  assert.match(meter, /width: var\(--dock-bars\); height: var\(--sv-call-button\);/);
  assert.match(meter, /pointer-events: none;/);
  assert.equal(one(`${BAR}[data-level="bars"]:not([data-devices="caret"]) .mic-level-bars`).body, "padding-inline-start: 4px;");
  assert.equal(one(`${BAR}[data-level="bars"]:is([data-muted="true"], [data-silent]) .mic-level-bars .voice-meter i`).body, "--h: 3;");
  assert.equal(one(`${BAR}[data-devices="badge"][data-level="bars"] .audio-devices-toggle`).body, "margin-inline-start: var(--dock-bars);");
  // Muted, the dots in the muted ink: on the meter itself, whose own rule (.mic-wave) gives it the accent.
  assert.equal(one(`${BAR}[data-level="bars"][data-muted="true"] .mic-level-bars .mic-wave`).body, "color: var(--sv-state-muted);");
  assert.match(css, /\.mic-wave \{ color: var\(--sv-accent\);/);
});

test("reduced motion and a page held still: the bars keep one shape and only brighten with the voice, never under the bubble's 3:1; muted or silent, still their dots", () => {
  const still = "--h: calc(3 + .5 * var(--bar, 1) * (var(--vm-max) - 3.08)); opacity: calc(.55 + var(--mic-level, 0) * .45);";
  // Muted and silent are left out of these rules, so their dots (--h: 3) win whatever the order or the weight of the selectors.
  const which = `${BAR}[data-level="bars"]:not([data-muted="true"], [data-silent]) .mic-wave i`;
  assert.equal(one(which, "(prefers-reduced-motion: reduce)").body, still);
  assert.equal(one(`:root[data-motion="still"] ${which}`).body, still);
  // A fixed height: nothing of it reads the level.
  assert.doesNotMatch(still.split(";")[0], /mic-level/);
  // Every rule that holds the bars to one shape leaves muted and silent out.
  for (const rule of rules.filter((each) => each.selector.includes('[data-level="bars"]') && /--h: calc/.test(each.body))) assert.ok(rule.selector.includes(':not([data-muted="true"], [data-silent])'), rule.selector);
});

test("the turn bubble's bars, where they alone show the level and motion is reduced: still at the shape, brightening by opacity alone", () => {
  const turn = rulesOf(bars);
  const lit = one(`.turn-bars[data-still][data-brighten][data-phase="listening"] i`, "", turn);
  assert.equal(lit.body, "opacity: calc(.55 + var(--turn-level, 0) * .45);");
  // Still otherwise, at the mark's shape, dimmer, as it was.
  assert.equal(one(".turn-bars[data-still] i", "", turn).body, "animation: none; transform: scaleY(var(--s)); opacity: .55;");
});
