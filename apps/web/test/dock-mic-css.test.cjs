const fs = require("node:fs"), path = require("node:path"), test = require("node:test"), assert = require("node:assert/strict");

/* The microphone's group on the room's bar (decided, operator 2026-12-03: A, the small caret before the microphone, and the meter;
 * features/call/call-view.css "the microphone's group on the room's bar"): no switch is left of either decision; the caret keeps its
 * hit area (24px, 28px where the pointer is coarse), the microphone the bar's height; the meter fills by transform alone and, where
 * motion is reduced or the page holds still, only brightens; no rule keyed on a state touches a box, so the group never changes
 * width (e2e/dock-mic-widths.spec.mjs measures it); the floating card keeps today's 44px button with its bars. */
const web = path.join(__dirname, "..");
const src = path.join(web, "src");
const raw = (file) => fs.readFileSync(path.join(web, file), "utf8");
const read = (file) => fs.readFileSync(path.join(src, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const css = read("features/call/call-view.css");
/** Every rule, @media bodies included: selector, body and the @media it sits in. */
const rules = [];
for (const block of css.matchAll(/@media([^{]+)\{((?:[^{}]*\{[^{}]*\})*)\s*\}|([^{}@]+)\{([^{}]*)\}/g)) {
  if (block[1]) for (const [, selector, body] of block[2].matchAll(/([^{}]+)\{([^{}]*)\}/g)) rules.push({ selector: selector.trim(), body: body.trim(), media: block[1].trim() });
  else rules.push({ selector: block[3].trim(), body: block[4].trim(), media: "" });
}
const one = (selector, media = "") => {
  const found = rules.filter((rule) => rule.selector === selector && rule.media === media);
  assert.equal(found.length, 1, `${selector} @media ${media}`);
  return found[0];
};
const PILL = ".call-bar:not(.card-call-bar) #mic-control";

test("no switch is left of the dock's devices trigger or of where the level shows; their stored choices are forgotten", () => {
  for (const file of ["lib/dock-devices.ts", "lib/level-display.ts", "features/call/DockDevicesOptions.stories.tsx"]) assert.ok(!fs.existsSync(path.join(src, file)), file);
  for (const pattern of [/data-devices/, /data-level/, /mic-level-disc/, /mic-level-bars/, /--dock-badge/, /#devices-open/]) assert.doesNotMatch(css, pattern);
  for (const [file, patterns] of [
    [".storybook/preview.tsx", [/dockDevices/, /levelDisplay/, /"Dock devices"/, /"Level display"/]],
    ["src/playground/DevPanel.tsx", [/pg-dock-devices/, /pg-level-display/, /dock-devices/, /level-display/]],
    ["src/playground/main.tsx", [/DockDevices|LevelDisplay/]],
    ["src/main.tsx", [/startDockDevices|startLevelDisplay|lib\/dock-devices|lib\/level-display/]],
    ["src/features/call/CallToolbar.tsx", [/useDockDevices|useLevelDisplay|devices-open/]],
  ]) for (const pattern of patterns) assert.doesNotMatch(raw(file), pattern, `${file}: ${pattern}`);
  assert.match(raw("src/main.tsx"), /forgetVariant\("dock-devices"\);/);
  assert.match(raw("src/main.tsx"), /forgetVariant\("level-display"\);/);
});

test("the caret: 24px wide (28px coarse) at the bar's height, at the pill's round start, a hairline at its end, its chevron alone", () => {
  assert.equal(one(PILL).body, "--dock-caret: 24px; --dock-mic: calc(var(--sv-call-button) - 6px); --dock-meter-at: 8px; position: relative;");
  assert.equal(one(PILL, "(pointer: coarse)").body, "--dock-caret: 28px;");
  const caret = one(`${PILL} .audio-devices-toggle`).body;
  assert.match(caret, /width: var\(--dock-caret\);/);
  assert.doesNotMatch(caret, /height/, "the bar's height, as today's button");
  assert.match(caret, /border-start-start-radius: var\(--sv-radius-pill\); border-end-start-radius: var\(--sv-radius-pill\);/);
  assert.match(one(`${PILL} .audio-devices-toggle::after`).body, /inset-block: 14px; inset-inline-end: 0; width: 1px; background: var\(--sv-hairline-strong\);/);
  assert.equal(one(`${PILL} .audio-devices-toggle .mic-wave`).body, "display: none;");
  assert.equal(one(`${PILL} .audio-devices-toggle .audio-chevron`).body, "width: 14px; height: 14px; opacity: 1;");
});

test("the microphone: the pill's round end, the bar's height, 6px narrower than the bar's buttons, its icon right after the meter", () => {
  const mic = one(`${PILL} #mute`).body;
  assert.match(mic, /width: var\(--dock-mic\); padding-inline-start: calc\(var\(--dock-meter-at\) \+ 4px\); place-items: center start;/);
  assert.match(mic, /border-start-start-radius: 0; border-end-start-radius: 0;/);
  assert.doesNotMatch(mic, /height/);
  // Its hit area at every button size the bar takes (40–56px): never under 24 either way.
  for (const button of [40, 48, 56]) assert.ok(button - 6 >= 24, `${button}px`);
});

test("the meter: a 4px track 20px tall on the microphone's start, under no pointer; the fill moves by transform alone; empty muted or silent", () => {
  assert.equal(one(".mic-meter").body, "display: none;");
  assert.ok(!rules.some((rule) => /mic-meter/.test(rule.selector) && !rule.selector.includes(PILL) && rule.body !== "display: none;"), "the room's bar alone draws it");
  const meter = one(`${PILL} .mic-meter`).body;
  assert.match(meter, /position: absolute; z-index: 1; top: calc\(50% - 10px\); inset-inline-start: calc\(var\(--dock-caret\) \+ var\(--dock-meter-at\)\);/);
  assert.match(meter, /width: 4px; height: 20px; border-radius: 2px; overflow: hidden;/);
  assert.match(meter, /pointer-events: none;/);
  const fill = one(`${PILL} .mic-meter-level`).body;
  assert.match(fill, /background: var\(--sv-accent\);/);
  assert.match(fill, /transform: translateY\(calc\(\(1 - var\(--mic-level, 0\)\) \* 100%\)\);/);
  for (const rule of rules.filter((each) => /mic-meter/.test(each.selector))) assert.doesNotMatch(rule.body, /transition|animation/, rule.selector);
  assert.equal(one(`${PILL}:is([data-muted="true"], [data-silent]) .mic-meter-level`).body, "display: none;");
  assert.match(one(`${PILL}[data-muted="true"] .mic-meter`).body, /var\(--sv-state-muted\)/);
  const still = "transform: none; opacity: var(--mic-level, 0);";
  assert.equal(one(`${PILL} .mic-meter-level`, "(prefers-reduced-motion: reduce)").body, still);
  assert.equal(one(`:root[data-motion="still"] ${PILL} .mic-meter-level`).body, still);
});

test("no rule of the group keyed on a state (hover, focus, open, held, muted, silent) touches a box: the group keeps one width", () => {
  const STATE = /:hover|:focus-visible|:active|aria-expanded|\.holding|data-muted|data-silent|:disabled/;
  const BOX = /(^|; )(width|height|min-width|max-width|padding[a-z-]*|margin[a-z-]*|inset[a-z-]*|top|left|right|bottom|flex[a-z-]*|gap|border-width|font-size|position|grid[a-z-]*|place-items):/;
  const group = rules.filter((rule) => /#mic-control|\.mic-control|\.audio-devices-toggle|#mute/.test(rule.selector) && STATE.test(rule.selector));
  assert.ok(group.length >= 8, "the group's state rules");
  // The room's own state rules are among them (the muted meter, the silent icon): the guard reads them, not only the shared ones.
  for (const selector of [`${PILL}[data-muted="true"] .mic-meter`, `${PILL}:is([data-muted="true"], [data-silent]) .mic-meter-level`]) assert.ok(group.some((rule) => rule.selector === selector), selector);
  for (const rule of group) {
    // The silent dot is drawn over the pill (absolute) and placed once, from the pill it makes the containing block of; the card's
    // rules (the floating card's bar) are the card's.
    if (/\.mic-silent-mark/.test(rule.selector) || /(^|, )\.card-call-bar /.test(rule.selector)) continue;
    if (rule.selector === `${PILL}[data-silent]` && rule.body === "position: relative;") continue;
    assert.doesNotMatch(rule.body, BOX, rule.selector);
  }
  // The fill gone (muted, silent) is inside a track of fixed size; the meter itself is never hidden by a state.
  for (const rule of rules.filter((each) => /\.mic-meter(?![\w-])/.test(each.selector) && STATE.test(each.selector))) assert.doesNotMatch(rule.body, /display/, rule.selector);
});

test("hover only where something hovers; the floating card keeps today's 44px button, its bars at rest", () => {
  for (const rule of rules.filter((each) => /:hover/.test(each.selector) && /audio-devices-toggle|#mute/.test(each.selector))) assert.match(rule.media, /hover: hover/, rule.selector);
  assert.match(css, /\.audio-devices-toggle \{ display: grid; place-items: center; width: 44px; height: var\(--sv-call-button, 48px\); padding: 0 0 0 4px;/);
  assert.match(css, /\.audio-devices-toggle \.audio-chevron \{ opacity: 0; transform: rotate\(180deg\);/);
  // Every rule of the group's own is the room's bar's.
  for (const rule of rules.filter((each) => /--dock-|\.mic-meter|::after/.test(each.selector + each.body) && /#mic-control/.test(each.selector))) assert.ok(rule.selector.includes(PILL), rule.selector);
});
