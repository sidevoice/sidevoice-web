const fs = require("node:fs"), path = require("node:path"), test = require("node:test"), assert = require("node:assert/strict");

/* The call bar is the dock (its look decided 2026-12-22) and a silent microphone's mark on it is a dot on the rim with the icon dimmed (decided,
 * operator 2026-12-02; features/call/call-view.css "the call bar is the dock" and "the silent microphone's mark"): no switch, no
 * scope. The desktop app's floating card draws the same one: call-card.css only places it and sizes its buttons. The turn pill is round again. */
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
const BAR = ".call-bar";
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

test("nothing in the call bar's sheet draws the turn pill (turn-pill-css.test.cjs)", () => {
  assert.ok(!rules.some((rule) => /turn-pill|\.vcap\.pill/.test(rule.selector)), "no pill rule in call-view.css");
});

test("the floating card's bar is the dock: its sheet places it and sizes its buttons, and paints nothing of it", () => {
  assert.doesNotMatch(css, /card-call-bar/);
  const card = [...read("call-controls/call-card.css").matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selector]) => /call-bar|#mic-control|#mute|audio-devices-toggle/.test(selector));
  assert.ok(card.length >= 5, "the card's rules for the bar");
  for (const [, selector, body] of card) assert.doesNotMatch(body, /background|color|border|shadow|opacity|font/, selector);
});

test("the dock: one raised tray, its buttons with no box of their own, hairlines round the call; captions on in soft violet, hanging up its own red", () => {
  assert.match(one(BAR).body, /^--dock-corner: var\(--sv-radius-lg\);/);
  assert.equal(one(`${BAR} .call-actions`).body, "grid-row: 2; display: flex; align-items: center; gap: var(--sv-space-1); padding: var(--sv-space-2); border: 1px solid var(--sv-hairline); border-radius: calc(var(--dock-corner) + var(--sv-space-2)); background: var(--sv-surface-raised); box-shadow: var(--sv-shadow-md);");
  // No box at rest, the microphone's group included; the call is the one filled control, and muted keeps its red pair.
  assert.match(one("#call-controls .call-button").body, /border: 0; border-radius: var\(--dock-corner\); background: transparent; color: var\(--sv-text\); box-shadow: none;/);
  assert.match(one("#call-controls .mic-control").body, /border-radius: var\(--dock-corner\);/);
  assert.doesNotMatch(one("#call-controls .mic-control").body, /(^|; )background:/);
  assert.equal(one("#call-controls .call-button:not(:disabled):hover", "(hover: hover)").body, "background: var(--sv-hover);");
  assert.equal(one("#call-controls .call-button:not(:disabled):active").body, "background: var(--sv-pressed);");
  assert.match(one("#call-controls .call-button:disabled").body, /^background: transparent;/);
  assert.equal(one("#call-controls #connect").body, "width: 64px; background: var(--sv-positive); color: var(--sv-positive-soft);");
  assert.equal(one(`${BAR} #call-menu[open] > summary.call-button`).body, "background: var(--sv-hover);");
  assert.match(css, /#mic-control\[data-muted="true"\] #mute \{ background: var\(--sv-danger-soft\); color: var\(--sv-danger\); \}/);
  assert.equal(one(`${BAR} #call-controls #captions-toggle[aria-pressed="true"]`).body, "background-color: var(--sv-accent-soft); color: var(--sv-accent-text);");
  assert.equal(one("#call-controls #connect.joined").body, "background: var(--sv-hang-up); color: var(--sv-on-hang-up);");
  assert.match(one(`${BAR} .call-divider`).body, /^display: block; flex: none; width: 1px; height: 28px; margin-inline: var\(--sv-space-1\);/);
  assert.equal(one(`${BAR} .call-divider`, "(max-width: 559px), (max-width: 899px) and (pointer: coarse)").body, "margin-inline: 0;");
});

test("what the call bar's guards held before the options went: the handset's face", () => {
  // The handset is drawn turned to call on its own face (both faces are in the page), never by the button's state.
  assert.equal(one('#call-controls #connect [data-face="call"] svg').body, "transform: rotate(-135deg);");
  assert.doesNotMatch(css, /#connect:not\(\.joined\) svg/);
});

test("the dock crosses its icons, the call's turning; under reduced motion nothing turns (and the page makes it at once), held still neither", () => {
  assert.match(one(`${BAR} .ui-swap-face`).body, /^transition: opacity 160ms var\(--sv-ease-out\), filter 160ms var\(--sv-ease-out\), transform [^,]+, rotate 220ms var\(--sv-ease-out\);$/);
  assert.equal(one(`${BAR} #connect .ui-swap-face[data-face="call"]:not([data-shown])`).body, "rotate: 30deg;");
  assert.equal(one(`${BAR} #connect .ui-swap-face[data-face="hangup"]:not([data-shown])`).body, "rotate: -30deg;");
  assert.equal(one(`${BAR} #connect .ui-swap-face[data-face]:not([data-shown])`, "(prefers-reduced-motion: reduce)").body, "rotate: none;");
  assert.equal(one(`:root[data-motion="still"] ${BAR} #connect .ui-swap-face[data-face]:not([data-shown])`).body, "rotate: none;");
  assert.match(app, /@media \(prefers-reduced-motion: reduce\) \{ \*, \*::before, \*::after \{ scroll-behavior: auto !important; transition-duration: \.01ms !important;/);
});

test("the silent microphone: no ring, the dot on the rim, the icon dimmed (never over the hold or a disabled ink); no glyph", () => {
  // Held to talk opens the microphone, so it can be silent and held at once: the hold's green ring is then the button's. Nothing
  // silent touches a held button's ring or ink.
  assert.match(one("#mic-control #mute.holding").body, /box-shadow: 0 0 0 3px color-mix\(in srgb, var\(--sv-state-listening\) 25%, transparent\);/);
  for (const rule of rules.filter((r) => /\[data-silent\]/.test(r.selector) && /#mute/.test(r.selector))) {
    for (const part of parts(rule.selector).filter((p) => /#mute/.test(p))) {
      assert.ok(/#mute:not\(\.holding/.test(part), `a silent rule over the hold: ${part}`);
    }
  }
  assert.ok(!rules.some((r) => /\[data-silent\]/.test(r.selector) && /box-shadow/.test(r.body) && /#mute/.test(r.selector)), "no ring or edge on the microphone");
  assert.equal(one(`${BAR} #mic-control[data-silent] #mute:not(.holding, :disabled)`).body, "color: var(--sv-disabled-text);");
  const dot = one(".mic-silent-mark").body;
  // Its centre on the button's rim at the 45° point (r × 0.2929 in from the corner, r the button's corner), 10px.
  assert.match(dot, /^position: absolute; z-index: 1; pointer-events: none; top: calc\(var\(--dock-corner\) \* \.2929 - 5px\); inset-inline-end: calc\(var\(--dock-corner\) \* \.2929 - 5px\); width: 10px; height: 10px; border-radius: 50%;/);
  // The status colours' amber, its edge the warning's ink (a StatusDot's "attention"), a ring of the dock's raised surface.
  assert.match(dot, /background: var\(--sv-status-attention\); box-shadow: inset 0 0 0 1px var\(--sv-status-attention-edge\), 0 0 0 2px var\(--sv-surface-raised\); animation: mic-silent-mark-in var\(--sv-dur-enter\) var\(--sv-ease-out\);$/);
  assert.ok(!rules.some((rule) => /\.mic-silent-mark (svg|>)/.test(rule.selector)), "no glyph");
  assert.ok(!rules.some((rule) => /#mute|#mic-control/.test(rule.selector) && /mask/.test(rule.body)), "no icon cut away under a glyph");
});

test("the dot's pop: opacity and scale only, at once under reduced motion and on a page that holds still", () => {
  assert.match(css, /@keyframes mic-silent-mark-in \{ from \{ opacity: 0; transform: scale\(\.4\); \} \}/);
  // Declared at the bare class's weight, so the guards (as light, later) win.
  assert.deepEqual(rules.filter((rule) => /animation: mic-silent-mark-in/.test(rule.body)).map((rule) => rule.selector), [".mic-silent-mark"]);
  assert.equal(one(".mic-silent-mark", "(prefers-reduced-motion: reduce)").body, "animation: none;");
  assert.equal(one(':root[data-motion="still"] .mic-silent-mark').body, "animation: none;");
});

test("only the captions wear the soft violet when on (decided 2026-12-22): what else is open, pressed or held keeps the dock's own colours", () => {
  // Muted the danger's soft pair, ⋮ open the neutral wash, held to talk listening's green. None wears the primary's ink nor the
  // voice's mustard (the silent microphone's dot is a mark on the rim, not a state of the button).
  const ROLE = /--sv-accent-soft|--sv-on-accent|--sv-voice|ui-button--(tonal|primary)/;
  const toggled = rules.filter((rule) => /aria-pressed|aria-expanded|\[open\]|\.holding|data-muted/.test(rule.selector) && !/#captions-toggle|\.transcript-entry/.test(rule.selector));
  assert.ok(toggled.length >= 5, "the dock's toggled states are found");
  for (const rule of toggled) assert.doesNotMatch(rule.body, ROLE, rule.selector);
  // And IconButton's own "on" (the floating card's controls, a panel's toggle) is no tonal button: the selected fill in a violet ring.
  const ui = read("ui/styles/components.css");
  assert.match(ui, /\.ui-button\.ui-icon-button--on \{ --b-bg: var\(--sv-selected\); --b-fg: var\(--sv-accent-text\); --b-ring: var\(--sv-accent\);/);
  // The floating card's controls near the creature say "on" with that look (muted's in the danger's colours), never the tonal
  // (call-controls/AvatarControls.tsx).
  assert.doesNotMatch(raw("src/call-controls/AvatarControls.tsx"), /["'`]tonal["'`]/);
});
