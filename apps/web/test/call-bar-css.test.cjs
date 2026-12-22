const fs = require("node:fs"), path = require("node:path"), test = require("node:test"), assert = require("node:assert/strict");

/* The room's call bar is the dock and a silent microphone's mark on it is a dot on the rim with the icon dimmed (decided, operator
 * 2026-12-02; features/call/call-view.css "the room's call bar: the dock" and "the silent microphone's mark on the room's bar"):
 * no switch, no scope, every rule of theirs the room's bar's alone (`.call-bar:not(.card-call-bar)`), so the desktop app's
 * floating card keeps its own bar (the tray of sunken round buttons) and its warning ring. The turn pill is round again. */
const web = path.join(__dirname, "..");
const src = path.join(web, "src");
const raw = (file) => fs.readFileSync(path.join(web, file), "utf8");
const read = (file) => fs.readFileSync(path.join(src, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const css = read("features/call/call-view.css");
const app = read("styles/app.css");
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
const ROOM = ".call-bar:not(.card-call-bar)";
const parts = (selector) => selector.split(/,(?![^(]*\))/).map((part) => part.trim());

test("no switch is left: the call bar's options, the mark's options, their scopes, flags, toolbar, rows and words", () => {
  for (const pattern of [/data-sv-callbar/, /data-sv-mic-mark/, /--call-corner/, /--callbar-ink/, /--mic-mark-ground/, /--mic-glyph/, /\.call-label/, /@container callbar/]) {
    assert.doesNotMatch(css, pattern, `call-view.css: ${pattern}`);
  }
  for (const file of ["lib/callbar.ts", "lib/mic-silent-mark.ts"]) assert.ok(!fs.existsSync(path.join(src, file)), file);
  for (const [file, patterns] of [
    [".storybook/preview.tsx", [/callbar/i, /micMark/, /"Call bar"/, /"Mic silent mark"/]],
    ["src/playground/DevPanel.tsx", [/callbar/i, /pg-mic-mark/, /mic-silent-mark/, /"Call bar"/]],
    ["src/playground/main.tsx", [/callbar/i, /MicSilentMark/]],
    ["src/main.tsx", [/startCallbar|startMicSilentMark|lib\/callbar|lib\/mic-silent-mark/]],
    ["src/features/call/CallIndicators.tsx", [/CallLabel|toolbar\.label|WarningIcon/]],
    ["src/features/call/CallToolbar.tsx", [/CallLabel|toolbar\.label|callbar|useCallbarLook/]],
  ]) for (const pattern of patterns) assert.doesNotMatch(raw(file), pattern, `${file}: ${pattern}`);
  // A choice stored while they were open is forgotten at start, as every decided variant's is.
  assert.match(raw("src/main.tsx"), /forgetVariant\("callbar"\);/);
  assert.match(raw("src/main.tsx"), /forgetVariant\("mic-silent-mark"\);/);
  // The squarer tiles' words went with them, in every language.
  for (const file of fs.readdirSync(path.join(src, "i18n/locales"))) assert.doesNotMatch(raw(`src/i18n/locales/${file}`), /toolbar\.label\./, file);
});

test("the turn pill has its one round shape, on the stage and in the transcript; nothing in the call bar's sheet squares it", () => {
  assert.match(read("features/call/stage-voice.css"), /\.vcap\.card\.pill \{ padding: var\(--pill-pad\); border-radius: var\(--sv-radius-pill, 999px\);/);
  assert.match(read("features/conversation/transcript.css"), /\.chat-bubble\.turn-pill \{ display: inline-flex; padding: var\(--pill-pad\); border-radius: var\(--sv-radius-pill, 999px\);/);
  assert.ok(!rules.some((rule) => /turn-pill|\.vcap\.card\.pill/.test(rule.selector)), "no pill rule in call-view.css");
});

test("the floating card keeps its own bar: the tray of sunken round buttons, its call's fill, its icons at once and its warning ring", () => {
  assert.equal(one(".call-bar .call-actions").body, "grid-row: 2; display: flex; align-items: center; gap: var(--sv-space-3); padding: var(--sv-space-2); border: 1px solid var(--sv-border); border-radius: var(--sv-radius-pill); background: var(--sv-surface); box-shadow: var(--sv-shadow-md);");
  assert.match(css, /border: 0; border-radius: var\(--sv-radius-pill\); background: var\(--sv-bg-sunken\); color: var\(--sv-text\);/, "the round buttons' sunken disc");
  assert.match(one("#call-controls .mic-control").body, /border-radius: var\(--sv-radius-pill\); background: var\(--sv-bg-sunken\);/);
  assert.equal(one("#call-controls #connect").body, "width: 64px; background: var(--sv-positive); color: var(--sv-positive-soft);");
  assert.equal(one(".card-call-bar .ui-swap-face").body, "transition: none;");
  // The silent ring is the card's alone, over its hold's ring as it always was (heavier than #mic-control #mute.holding).
  assert.equal(one(".card-call-bar #mic-control[data-silent] #mute").body, "box-shadow: 0 0 0 2px var(--sv-warning);");
  // Every rule that draws the dock or the room's mark names the room's bar, never the card's (call-card.css has none of them).
  const room = rules.filter((rule) => rule.selector.includes(ROOM));
  assert.ok(room.length > 25, "the room's bar's rules");
  for (const rule of room) for (const part of parts(rule.selector)) assert.ok(part.includes(ROOM), `the room's bar only: ${part}`);
  assert.doesNotMatch(read("call-controls/call-card.css"), /call-divider|mic-silent-mark/);
});

test("the dock: one raised tray, flat buttons on it, the microphone's pair in a well, hairlines round the call, the transcript's button raised", () => {
  assert.equal(one(`${ROOM} .call-actions`).body, "gap: var(--sv-space-1); border-color: var(--sv-hairline); background: var(--sv-surface-raised);");
  assert.equal(one(`${ROOM} #call-controls .call-button`).body, "background: transparent;");
  assert.equal(one(`${ROOM} #call-controls .call-button:not(:disabled):hover`, "(hover: hover)").body, "background: var(--sv-hover);");
  assert.equal(one(`${ROOM} #call-controls .call-button:not(:disabled):active`).body, "background: var(--sv-pressed);");
  assert.equal(one(`${ROOM} #call-controls .call-button:disabled, ${ROOM} #mic-control #mute:disabled`).body, "background: transparent;");
  assert.equal(one(`${ROOM} #call-menu[open] > summary.call-button`).body, "background: var(--sv-selected); color: var(--sv-accent-text);");
  // The well never covers a muted pair (today's red, by the attribute's own rule).
  assert.equal(one(`${ROOM} #call-controls .mic-control:not([data-muted="true"])`).body, "background: var(--sv-bg-subtle); box-shadow: inset 0 0 0 1px var(--sv-hairline);");
  assert.match(css, /#mic-control\[data-muted="true"\] #mute \{ background: var\(--sv-danger-soft\); color: var\(--sv-danger\); \}/);
  assert.match(one(`${ROOM} .call-divider`).body, /^display: block; flex: none; width: 1px; height: 28px; margin-inline: var\(--sv-space-1\);/);
  assert.equal(one(`${ROOM} .call-divider`, "(max-width: 559px), (max-width: 899px) and (pointer: coarse)").body, "margin-inline: 0;");
  assert.equal(one(`${ROOM} .call-bar-end .transcript-entry`).body, "box-shadow: 0 0 0 1px var(--sv-hairline), var(--sv-shadow-md);");
  // The call keeps its join green and leave red (the dock paints no call), the hold its green ring (the dock names no hold).
  assert.ok(!rules.some((rule) => rule.selector.includes(ROOM) && /#connect/.test(rule.selector) && /background|color:/.test(rule.body)), "the call's fill is the bar's own");
  assert.ok(!rules.some((rule) => rule.selector.includes(ROOM) && /\.holding(?!, :disabled)/.test(rule.selector)), "the hold's look is the bar's own");
});

test("what the call bar's guards held before the options went: the handset's face, the stage tile's fade, a phone's stage padding", () => {
  // The handset is drawn turned to call on its own face (both faces are in the page), never by the button's state.
  assert.equal(one('#call-controls #connect [data-face="call"] svg').body, "transform: rotate(-135deg);");
  assert.doesNotMatch(css, /#connect:not\(\.joined\) svg/);
  // The tile fades its edge and lift (its speaking ring) rather than snapping.
  assert.match(css, /\.stage-tile \{[^}]*transition: border-color var\(--sv-dur-base\) var\(--sv-ease\), box-shadow var\(--sv-dur-base\) var\(--sv-ease\); \}/);
  // A phone's stage: the room's gutter at its sides, 4px over the bar.
  assert.equal(one(".call-stage", "(max-width: 559px), (max-width: 899px) and (pointer: coarse)").body, "padding: var(--sv-space-3) var(--room-gutter) var(--sv-space-1);");
});

test("the dock crosses its icons, the call's turning; under reduced motion nothing turns (and the page makes it at once), held still neither", () => {
  assert.match(one(`${ROOM} .ui-swap-face`).body, /^transition: opacity 160ms var\(--sv-ease-out\), filter 160ms var\(--sv-ease-out\), transform [^,]+, rotate 220ms var\(--sv-ease-out\);$/);
  assert.equal(one(`${ROOM} #connect .ui-swap-face[data-face="call"]:not([data-shown])`).body, "rotate: 30deg;");
  assert.equal(one(`${ROOM} #connect .ui-swap-face[data-face="hangup"]:not([data-shown])`).body, "rotate: -30deg;");
  assert.equal(one(`${ROOM} #connect .ui-swap-face[data-face]:not([data-shown])`, "(prefers-reduced-motion: reduce)").body, "rotate: none;");
  assert.equal(one(`:root[data-motion="still"] ${ROOM} #connect .ui-swap-face[data-face]:not([data-shown])`).body, "rotate: none;");
  assert.match(app, /@media \(prefers-reduced-motion: reduce\) \{ \*, \*::before, \*::after \{ scroll-behavior: auto !important; transition-duration: \.01ms !important;/);
});

test("the silent microphone on the room's bar: no ring, the dot on the rim, the icon dimmed (never over the hold or a disabled ink); no glyph", () => {
  // Held to talk opens the microphone, so it can be silent and held at once: the hold's green ring is then the button's. No ring
  // reaches the room's bar (the card's is scoped to it), and nothing silent there touches a held button's ring or ink.
  assert.match(one("#mic-control #mute.holding").body, /box-shadow: 0 0 0 3px color-mix\(in srgb, var\(--sv-state-listening\) 25%, transparent\);/);
  for (const rule of rules.filter((r) => /\[data-silent\]/.test(r.selector) && /#mute/.test(r.selector))) {
    for (const part of parts(rule.selector).filter((p) => /#mute/.test(p))) {
      assert.ok(part.startsWith(".card-call-bar ") || /#mute:not\(\.holding/.test(part), `a silent rule over the hold: ${part}`);
    }
  }
  assert.ok(!rules.some((r) => r.selector.includes(ROOM) && /\[data-silent\]/.test(r.selector) && /box-shadow/.test(r.body) && /#mute/.test(r.selector)), "no ring or edge on the room's microphone");
  assert.equal(one(`${ROOM} #mic-control[data-silent] #mute:not(.holding, :disabled)`).body, "color: var(--sv-disabled-text);");
  const dot = one(`${ROOM} #mic-control[data-silent] .mic-silent-mark`).body;
  // Its centre on the round button's rim at the 45° point (r × 0.2929 in from the corner, r half the button), 10px.
  assert.match(dot, /display: block; position: absolute; z-index: 1; pointer-events: none; top: calc\(var\(--sv-call-button\) \/ 2 \* \.2929 - 5px\); inset-inline-end: calc\(var\(--sv-call-button\) \/ 2 \* \.2929 - 5px\); width: 10px; height: 10px; border-radius: 50%;/);
  // The status colours' amber, its edge the warning's ink (a StatusDot's "attention"), a ring of the dock's raised surface.
  assert.match(dot, /background: var\(--sv-status-attention\); box-shadow: inset 0 0 0 1px var\(--sv-status-attention-edge\), 0 0 0 2px var\(--sv-surface-raised\);$/);
  assert.equal(one(`${ROOM} #mic-control[data-silent]`).body, "position: relative;");
  // Shown by the room's bar alone; the bare class hides it (the card) and pops it.
  const shown = rules.filter((rule) => /\.mic-silent-mark$/.test(rule.selector) && /display: block/.test(rule.body));
  assert.deepEqual(shown.map((rule) => rule.selector), [`${ROOM} #mic-control[data-silent] .mic-silent-mark`]);
  assert.ok(!rules.some((rule) => /\.mic-silent-mark (svg|>)/.test(rule.selector)), "no glyph");
  assert.ok(!rules.some((rule) => /#mute|#mic-control/.test(rule.selector) && /mask/.test(rule.body)), "no icon cut away under a glyph");
});

test("the dot's pop: opacity and scale only, at once under reduced motion and on a page that holds still", () => {
  assert.equal(one(".mic-silent-mark").body, "display: none; animation: mic-silent-mark-in var(--sv-dur-enter) var(--sv-ease-out);");
  assert.match(css, /@keyframes mic-silent-mark-in \{ from \{ opacity: 0; transform: scale\(\.4\); \} \}/);
  // Declared at the bare class's weight, so the guards (as light, later) win; the room's rule only shows it.
  assert.deepEqual(rules.filter((rule) => /animation: mic-silent-mark-in/.test(rule.body)).map((rule) => rule.selector), [".mic-silent-mark"]);
  assert.equal(one(".mic-silent-mark", "(prefers-reduced-motion: reduce)").body, "animation: none;");
  assert.equal(one(':root[data-motion="still"] .mic-silent-mark').body, "animation: none;");
});

test("a call control that is on never takes a button's role (decided, operator 2026-12-04): pressed, open or held, the dock's colours", () => {
  // The dock's states: captions on keeps the bar's colours (its icon says it), muted the danger's soft pair, ⋮ and the transcript open
  // the selected fill, held to talk listening's green. None wears the tonal's soft fill or the primary's ink, nor the voice's mustard
  // (the silent microphone's dot is a mark on the rim, not a state of the button).
  const ROLE = /--sv-accent-soft|--sv-on-accent|--sv-voice|ui-button--(tonal|primary)/;
  const toggled = rules.filter((rule) => /aria-pressed|aria-expanded|\[open\]|\.holding|data-muted/.test(rule.selector));
  assert.ok(toggled.length >= 5, "the dock's toggled states are found");
  for (const rule of toggled) assert.doesNotMatch(rule.body, ROLE, rule.selector);
  // And IconButton's own "on" (the floating card's controls, a panel's toggle) is no tonal button: the selected fill in a violet ring.
  const ui = read("ui/styles/components.css");
  assert.match(ui, /\.ui-button\.ui-icon-button--on \{ --b-bg: var\(--sv-selected\); --b-fg: var\(--sv-accent-text\); --b-ring: var\(--sv-accent\);/);
  // Captions on has no colour of its own on the dock.
  assert.equal(rules.filter((rule) => /#captions-toggle\[aria-pressed/.test(rule.selector)).length, 0);
  // The floating card's controls near the creature say "on" with that look (muted's in the danger's colours), never the tonal
  // (call-controls/AvatarControls.tsx).
  assert.doesNotMatch(raw("src/call-controls/AvatarControls.tsx"), /["'`]tonal["'`]/);
});
