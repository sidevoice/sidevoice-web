const fs = require("node:fs"), path = require("node:path"), test = require("node:test"), assert = require("node:assert/strict");

/* The call bar's options (V7, features/call/call-view.css "the call bar's options", lib/callbar.ts): looks a `data-sv-callbar`
 * scope on the page's root draws, the room's bar alone. Today's bar is the absence of the scope, so no rule outside an option
 * changes what it drew; every option rule names its scope and leaves the floating card's bar (.card-call-bar) to today's. */
const src = path.join(__dirname, "../src");
const read = (file) => fs.readFileSync(path.join(src, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const css = read("features/call/call-view.css");
const app = read("styles/app.css");
const OPTIONS = ["dock", "pill", "stage"];
/** Every rule, @media bodies included: selector and body. */
const rules = [...css.replace(/@media[^{]+\{/g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body: body.trim() }));
const scoped = rules.filter((rule) => rule.selector.includes("data-sv-callbar"));

test("today's bar draws what it drew: the tray, the round buttons, the microphone's pair and the call, unscoped and unchanged", () => {
  assert.match(css, /\.call-bar \.call-actions \{ grid-row: 2; display: flex; align-items: center; gap: var\(--sv-space-3\); padding: var\(--sv-space-2\); border: 1px solid var\(--sv-border\); border-radius: var\(--sv-radius-pill\); background: var\(--sv-surface\); box-shadow: var\(--sv-shadow-md\); \}/);
  assert.match(css, /border: 0; border-radius: var\(--sv-radius-pill\); background: var\(--sv-bg-sunken\); color: var\(--sv-text\);/, "the round buttons' sunken disc");
  assert.match(css, /#call-controls \.mic-control \{ display: flex; align-items: center; gap: 0; border-radius: var\(--sv-radius-pill\); background: var\(--sv-bg-sunken\); isolation: isolate; \}/);
  assert.match(css, /#call-controls #connect \{ width: 64px; background: var\(--sv-positive\); color: var\(--sv-positive-soft\); \}/);
  assert.match(css, /\.call-bar-end \{ grid-column: 3; grid-row: 1; justify-self: end; display: flex; align-items: center; gap: var\(--sv-space-2\); padding-bottom: calc\(var\(--sv-space-2\) \+ 1px\); \}/);
  // The handset is drawn turned to call on its own face (both faces are in the page now), never by the button's state.
  assert.match(css, /#call-controls #connect \[data-face="call"\] svg \{ transform: rotate\(-135deg\); \}/);
  assert.doesNotMatch(css, /#connect:not\(\.joined\) svg/);
  // Its icons trade places at once, as they always did; the tray's hairlines take no room.
  assert.match(css, /\.call-bar \.ui-swap-face \{ transition: none; \}/);
  assert.match(css, /\.call-bar \.call-divider \{ display: none; \}/);
});

test("every option rule names its scope and leaves the floating card's bar alone; only known options", () => {
  assert.ok(scoped.length > 20, "the options' rules");
  for (const rule of scoped) {
    for (const value of rule.selector.matchAll(/data-sv-callbar="([^"]+)"/g)) assert.ok(OPTIONS.includes(value[1]), `${value[1]}: ${rule.selector}`);
    assert.doesNotMatch(rule.selector, /data-sv-callbar="current"/, "today's is no scope");
    for (const part of rule.selector.split(/,(?![^(]*\))/)) {
      const card = /\.call-bar:not\(\.card-call-bar\)/.test(part), stage = /\.call-column > \.call-stage/.test(part);
      assert.ok(card || stage, `the room's bar or the room's stage only: ${part.trim()}`);
    }
  }
  // Nothing outside an option scope reaches into the options' looks (the still rule only takes a turn away).
  const loose = rules.filter((rule) => !rule.selector.includes("data-sv-callbar") && /\.call-divider|rotate:/.test(rule.selector + rule.body));
  for (const rule of loose) assert.match(rule.body, /^(display: none|rotate: none);$/, rule.selector);
});

test("the options keep every state's own colours: muted, held, silent, the call's fill", () => {
  // The wells and the flat buttons never cover a muted pair, a held or disabled microphone, or the call's fill (ids win there).
  for (const rule of scoped.filter((rule) => /\.mic-control/.test(rule.selector) && /background:/.test(rule.body) && !/transition/.test(rule.body))) {
    assert.match(rule.selector, /:not\(\[data-muted="true"\]\)/, rule.selector);
  }
  assert.ok(!scoped.some((rule) => /\.holding|data-silent/.test(rule.selector)), "the hold and the silent ring stay today's");
  const flat = scoped.find((rule) => / #call-controls \.call-button$/.test(rule.selector));
  assert.equal(flat.body, "background: transparent;");
  assert.ok(!scoped.some((rule) => /#connect/.test(rule.selector) && /background/.test(rule.body)), "the call keeps its join green and leave red");
  assert.match(css, /#mic-control\[data-muted="true"\] #mute \{ background: var\(--sv-danger-soft\); color: var\(--sv-state-muted\); \}/);
});

test("the options cross their icons, the call's turning; under reduced motion nothing turns (and the page makes it at once), held still neither", () => {
  const motion = scoped.find((rule) => /\.ui-swap-face$/.test(rule.selector) && /rotate 220ms/.test(rule.body));
  assert.ok(motion, "the crossfade and the turn");
  assert.match(css, /#connect \.ui-swap-face\[data-face="call"\]:not\(\[data-shown\]\) \{ rotate: 30deg; \}/);
  assert.match(css, /#connect \.ui-swap-face\[data-face="hangup"\]:not\(\[data-shown\]\) \{ rotate: -30deg; \}/);
  const reduced = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: reduce) { :is([data-sv-callbar"));
  assert.match(reduced, /^@media \(prefers-reduced-motion: reduce\) \{ :is\(\[data-sv-callbar="dock"\], \[data-sv-callbar="pill"\], \[data-sv-callbar="stage"\]\) \.call-bar:not\(\.card-call-bar\) #connect \.ui-swap-face\[data-face\]:not\(\[data-shown\]\) \{ rotate: none; \} \}/);
  // The page's own reduced-motion rule makes every transition at once (styles/app.css): no option says otherwise.
  assert.match(app, /@media \(prefers-reduced-motion: reduce\) \{ \*, \*::before, \*::after \{ scroll-behavior: auto !important; transition-duration: \.01ms !important;/);
  assert.match(css, /:root\[data-motion="still"\] \.call-bar:not\(\.card-call-bar\) #connect \.ui-swap-face\[data-face\]:not\(\[data-shown\]\) \{ rotate: none; \}/);
});

test("the stage's foot is inset as the tile is, from the room's composition, whatever it is", () => {
  const foot = scoped.find((rule) => /::before$/.test(rule.selector) && /inset: 0 /.test(rule.body));
  assert.ok(foot, "the foot");
  // As far off the room's foot as off its sides: none edge to edge (panes), the canvas's gutter, today's 16px (12 on a phone).
  assert.match(foot.body, /inset: 0 var\(--shell-stage-inline, var\(--sv-space-4\)\) calc\(var\(--shell-stage-inline, var\(--sv-space-4\)\) \+ var\(--sv-inset-bottom\)\);/);
  assert.match(css, /::before \{ inset-inline: var\(--shell-stage-inline, var\(--sv-space-3\)\); bottom: calc\(var\(--shell-stage-inline, var\(--sv-space-3\)\) \+ var\(--sv-inset-bottom\)\); \}/);
  assert.match(foot.body, /border: 1px solid var\(--shell-tile-edge, var\(--sv-border\)\); border-width: var\(--shell-tile-edge-w, 1px\); border-top-width: 0;/);
  assert.match(foot.body, /border-radius: 0 0 var\(--shell-tile-radius, var\(--sv-radius-2xl\)\) var\(--shell-tile-radius, var\(--sv-radius-2xl\)\);/);
  // Its lift the tile's, and the tile's halo after it (Float's glowing refinement; unset, a shadow of nothing), fading as the tile's.
  assert.match(foot.body, /box-shadow: var\(--shell-tile-shadow, var\(--sv-shadow-sm\)\), var\(--stage-halo-shadow\);/);
  // The foot changes at once as it always did, unless the composition fades it with the tile (the same token; the tile's today's fade).
  assert.match(foot.body, /transition: border-color var\(--shell-tile-fade, 0s\) var\(--sv-ease\), box-shadow var\(--shell-tile-fade, 0s\) var\(--sv-ease\);/);
  assert.match(css, /\.stage-tile \{[^}]*transition: border-color var\(--shell-tile-fade, var\(--sv-dur-base\)\) var\(--sv-ease\), box-shadow var\(--shell-tile-fade, var\(--sv-dur-base\)\) var\(--sv-ease\); \}/, "the tile's own");
  // Today's stage: 16px a side, 12 on a phone; each composition says its inset once and makes its padding of it.
  assert.match(css, /\.call-stage \{[^}]*padding: var\(--shell-stage-pad, var\(--sv-space-4\) var\(--sv-space-4\) var\(--sv-space-1\)\); \}/);
  // (Float's block is every Float's, its refinements' too: the prefix.)
  for (const shell of ["canvas", "panes", "^float", "^float-depth"]) {
    const name = shell.replace("^", "");
    const head = `[data-sv-shell${shell.startsWith("^") ? "^" : ""}="${name}"], [data-sv-shell${shell.startsWith("^") ? "^" : ""}="${name}"] [data-theme] {`;
    assert.ok(app.includes(head), head);
    const block = app.slice(app.indexOf(head), app.indexOf("}", app.indexOf(head)));
    assert.match(block, /--shell-stage-inline: [^;]+; --shell-stage-pad: [^;]*var\(--shell-stage-inline\)/, `${shell}: the padding is made of the inset`);
  }
  // Where a composition hands a phone's stage back to today's, its inset goes back too.
  assert.equal((app.match(/--shell-stage-pad: initial;/g) || []).length, (app.match(/--shell-stage-inline: initial;/g) || []).length);
});
