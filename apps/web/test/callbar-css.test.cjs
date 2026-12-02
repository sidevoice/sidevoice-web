const fs = require("node:fs"), path = require("node:path"), test = require("node:test"), assert = require("node:assert/strict");

/* The call bar's options (V7, features/call/call-view.css "the call bar's options", lib/callbar.ts): looks a `data-sv-callbar`
 * scope on the page's root draws, the room's bar alone. Today's bar is the absence of the scope, so no rule outside an option
 * changes what it drew; every option rule names its scope and leaves the floating card's bar (.card-call-bar) to today's. */
const src = path.join(__dirname, "../src");
const read = (file) => fs.readFileSync(path.join(src, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const css = read("features/call/call-view.css");
const app = read("styles/app.css");
const lib = read("lib/callbar.ts");
const CALLBARS = JSON.parse(lib.match(/CALLBARS = (\[[^\]]+\]) as const/)[1]);
const OPTIONS = CALLBARS.slice(1);
/** The squarer ones (V7b): every button a rounded square, and the turn pill squared with them. */
const SQUARER = ["dock-square", "tiles", "segmented", "outline", "block"];
const scope = (values) => `:is(${values.map((value) => `[data-sv-callbar="${value}"]`).join(", ")})`;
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
      // The squarer bars' turn pill: the stage's own layer's (never the floating card's docked one) and the transcript's.
      const pill = /^\[data-sv-callbar="[^"]+"\] :is\(\.stage-voice > \.vcap\.card\.pill, \.chat-bubble\.turn-pill\):not\(\.picture-stage \*\)$/.test(part.trim());
      assert.ok(card || stage || pill, `the room's bar, the room's stage or the turn pill only: ${part.trim()}`);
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
  // The hold and the silent ring stay today's: an option names them only to give a tile's word the text's ink on their tint.
  assert.ok(!scoped.some((rule) => /\.holding|data-silent/.test(rule.selector) && !/\.call-label$/.test(rule.selector) && rule.body !== "color: var(--sv-text);"), "the hold and the silent ring stay today's");
  const flat = scoped.find((rule) => / #call-controls \.call-button$/.test(rule.selector));
  assert.equal(flat.body, "background: transparent;");
  // The call keeps its join green and leave red: only the outline paints it, as a soft tint of the same two (positive to join,
  // danger to leave), and its hover steps those tints; the block's ink bar gives it Grafito's green and danger fill by token.
  for (const rule of scoped.filter((rule) => /#connect/.test(rule.selector) && /(^|; )background/.test(rule.body))) {
    assert.match(rule.selector, /^\[data-sv-callbar="outline"\] /, rule.selector);
    assert.match(rule.body, /\.joined/.test(rule.selector) ? /var\(--sv-danger-soft\)/ : /var\(--sv-positive-soft\)/, rule.selector);
    if (!/:hover/.test(rule.selector)) assert.match(rule.body, /\.joined/.test(rule.selector) ? /color: var\(--sv-danger\);/ : /color: var\(--sv-positive\);/, rule.selector);
  }
  assert.match(css, /#mic-control\[data-muted="true"\] #mute \{ background: var\(--sv-danger-soft\); color: var\(--sv-state-muted\); \}/);
});

test("the options cross their icons, the call's turning; under reduced motion nothing turns (and the page makes it at once), held still neither", () => {
  const motion = scoped.find((rule) => /\.ui-swap-face$/.test(rule.selector) && /rotate 220ms/.test(rule.body));
  assert.ok(motion, "the crossfade and the turn");
  assert.match(css, /#connect \.ui-swap-face\[data-face="call"\]:not\(\[data-shown\]\) \{ rotate: 30deg; \}/);
  assert.match(css, /#connect \.ui-swap-face\[data-face="hangup"\]:not\(\[data-shown\]\) \{ rotate: -30deg; \}/);
  const reduced = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: reduce) { :is([data-sv-callbar"));
  assert.ok(reduced.startsWith(`@media (prefers-reduced-motion: reduce) { ${scope(OPTIONS)} .call-bar:not(.card-call-bar) #connect .ui-swap-face[data-face]:not([data-shown]) { rotate: none; } }`), "every option: no turn");
  // Every option crosses its icons (and its words, where it shows them) the same way: one list of every option.
  assert.ok(motion.selector.startsWith(scope(OPTIONS)), motion.selector);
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

/* ---------- the squarer bars (V7b) ---------- */
const rule = (selector) => rules.filter((r) => r.selector === selector);
const one = (selector) => { const found = rule(selector); assert.equal(found.length, 1, selector); return found[0]; };
/** The rules inside the @container blocks whose head is `head` (the bar's own room, not the window's). */
const roomy = (head) => css.split(head).slice(1).map((chunk) => chunk.slice(0, chunk.indexOf("} }") + 1)).join(" ");
const desktop = roomy("@container callbar (min-width: 580px) {") + " " + roomy("@container callbar (min-width: 520px) {");

test("the squarer bars are options after V7's, each drawn, every button a rounded square of the option's corner", () => {
  assert.deepEqual(CALLBARS, ["current", "dock", "pill", "stage", ...SQUARER]);
  for (const value of SQUARER) assert.ok(scoped.some((r) => r.selector.includes(`[data-sv-callbar="${value}"]`)), value);
  assert.equal(one(`${scope(SQUARER)} .call-bar:not(.card-call-bar)`).body, "--call-corner: var(--sv-radius-sm);");
  assert.ok(rule('[data-sv-callbar="tiles"] .call-bar:not(.card-call-bar)').some((r) => r.body === "--call-corner: var(--sv-radius-md);"));
  assert.equal(one('[data-sv-callbar="segmented"] .call-bar:not(.card-call-bar)').body, "--call-corner: 0px;");
  assert.match(one('[data-sv-callbar="block"] .call-bar:not(.card-call-bar)').body, /^--call-corner: var\(--sv-radius-xs\); --callbar-ink: var\(--sv-on-voice\);$/);
  // The corner reaches every button, the microphone's pair and its two buttons (the microphone's id outweighs today's pill), and
  // the transcript's button at the bar's end; the devices' button keeps it on its start side only.
  const corners = rules.find((r) => r.body === "border-radius: var(--call-corner);");
  for (const part of [`${scope(SQUARER)} .call-bar:not(.card-call-bar) #call-controls :is(.call-button, .mic-control)`, `${scope(SQUARER)} .call-bar:not(.card-call-bar) #call-controls #mute`,
    `${scope(SQUARER)} .call-bar:not(.card-call-bar) .call-bar-end .transcript-entry`]) assert.ok(corners.selector.includes(part), part);
  assert.match(one(`${scope(SQUARER)} .call-bar:not(.card-call-bar) .audio-devices-toggle`).body, /^border-radius: 0; border-start-start-radius: var\(--call-corner\); border-end-start-radius: var\(--call-corner\);$/);
  // The squarer ones share V7's flat buttons, hover, press and crossfade: the flat rule names every option.
  assert.ok(scoped.find((r) => / #call-controls \.call-button$/.test(r.selector) && r.body === "background: transparent;").selector.startsWith(scope(OPTIONS)));
});

test("a button's short word is hidden in every bar but the tiles and the block's call", () => {
  assert.equal(one("#call-controls .call-label").body, "display: none;");
  const shown = scoped.filter((r) => /\.call-label$/.test(r.selector) && /display:/.test(r.body));
  assert.deepEqual(shown.map((r) => r.selector).sort(), ['[data-sv-callbar="block"] .call-bar:not(.card-call-bar) #call-controls #connect .call-label', '[data-sv-callbar="tiles"] .call-bar:not(.card-call-bar) #call-controls .call-label']);
  for (const r of shown) {
    assert.match(r.body, /^display: inline-grid; font-size: var\(--sv-font-(xs|md)\);/, r.selector);
    assert.ok(desktop.includes(r.selector), `only where the bar has the room (its container's width, not the window's): ${r.selector}`);
  }
});

test("the words show by the bar's own room: the tiles' and the block's bars are containers, their words inside the queries", () => {
  assert.ok(css.includes(`${scope(["tiles", "block"])} .call-bar:not(.card-call-bar) { container: callbar / inline-size; }`));
  assert.ok(roomy("@container callbar (min-width: 580px) {").includes('[data-sv-callbar="tiles"] .call-bar:not(.card-call-bar) #call-controls .call-label {'));
  assert.ok(roomy("@container callbar (min-width: 520px) {").includes('[data-sv-callbar="block"] .call-bar:not(.card-call-bar) #call-controls #connect .call-label {'));
  // No window query decides them (a docked transcript or the rail narrows the bar at any window width).
  assert.doesNotMatch(css, /@media[^{]*\{[^@]*\[data-sv-callbar="(tiles|block)"\][^{]*\.call-label/);
  // A word kept but unsaid keeps its room; a word on a state's tint takes the text's ink.
  assert.equal(one("#call-controls .call-label.call-label-unsaid").body, "visibility: hidden;");
  assert.match(desktop, /#mic-control:is\(\[data-muted="true"\], \[data-silent\]\) #mute:not\(:disabled\) \.call-label, \[data-sv-callbar="tiles"\] \.call-bar:not\(\.card-call-bar\) #mic-control #mute\.holding \.call-label \{ color: var\(--sv-text\); \}/);
});

test("touch sizes: a tile is 64px wide at least and taller than the bar's 48px; the block's call widens, never narrows", () => {
  assert.ok(desktop.includes('[data-sv-callbar="tiles"] .call-bar:not(.card-call-bar) #call-controls .call-button { width: auto; min-width: 64px; height: var(--call-tile-h);'));
  assert.match(desktop, /--call-tile-h: calc\(2 \* var\(--sv-space-2\) \+ 22px \+ var\(--sv-space-1\) \+ var\(--call-label-lh\)\);/);
  // The devices' button keeps its 44px width (a coarse pointer's size), only as tall as the tiles.
  assert.match(desktop, /\[data-sv-callbar="tiles"\] \.call-bar:not\(\.card-call-bar\) \.audio-devices-toggle \{ height: var\(--call-tile-h\); \}/);
  assert.doesNotMatch(desktop, /audio-devices-toggle \{ width/);
  assert.match(desktop, /\[data-sv-callbar="block"\] \.call-bar:not\(\.card-call-bar\) #call-controls #connect \{ width: auto; min-width: 112px;/);
  assert.match(css, /\[data-sv-callbar="block"\] \.call-bar:not\(\.card-call-bar\) #call-controls #connect \{ width: calc\(var\(--sv-call-button\) \* 1\.5\); \}/);
});

test("the silent microphone's mark finds its place on every squarer bar: the dot on the corner's rim, the glyph at the tile's icon", () => {
  // Today's round button: the corner is half the button, so the dot sits where it did (0.2929 × 24 = 7px at 48px).
  assert.match(css, /\.mic-silent-mark \{ top: calc\(var\(--call-corner, calc\(var\(--sv-call-button\) \/ 2\)\) \* \.2929 - 5px\); inset-inline-end: calc\(var\(--call-corner, calc\(var\(--sv-call-button\) \/ 2\)\) \* \.2929 - 5px\);/);
  assert.match(css, /\.mic-silent-mark \{ bottom: var\(--mic-glyph-bottom, calc\(var\(--sv-call-button\) \/ 2 - 17px\)\); inset-inline-end: var\(--mic-glyph-end, calc\(var\(--sv-call-button\) \/ 2 - 17px\)\);/);
  // The tiles' microphone is 80px, its icon 22px in the middle: the glyph's end 80 / 2 - 17 = 23px in; its foot over the word.
  assert.match(desktop, /--mic-glyph-bottom: calc\(var\(--sv-space-1-5\) \+ var\(--call-label-lh\)\); --mic-glyph-end: 23px;/);
  assert.match(desktop, /#call-controls #mute \{ width: 80px; min-width: 0; \}/);
  // The dot's ring is the ground it sits on: the raised trays, the bar's own ground (outline), the ink (block).
  assert.ok(css.includes(`${scope(["dock", "pill", "dock-square", "tiles", "segmented"])} .call-bar:not(.card-call-bar) #mic-control { --mic-mark-ground: var(--sv-surface-raised); }`));
  // (The outline's bar is transparent on a composition's canvas: the ring the page's ground, never a transparent one.)
  assert.ok(css.includes('[data-sv-callbar="outline"] .call-bar:not(.card-call-bar) #mic-control { --mic-mark-ground: var(--sv-bg); }'));
  assert.ok(css.includes('[data-sv-callbar="block"] .call-bar:not(.card-call-bar) #mic-control { --mic-mark-ground: var(--callbar-ink); }'));
  // The outline rings every control but the microphone and the call (the pair carries one ring, on a layer over its buttons, so a
  // muted microphone's fill never covers it and its red wins by weight), so a silent ring or edge on the microphone is the mark's.
  assert.equal(one('[data-sv-callbar="outline"] .call-bar:not(.card-call-bar) #call-controls .call-button:not(#mute, #connect)').body, "box-shadow: inset 0 0 0 1px var(--sv-hairline-strong);");
  const ring = one('[data-sv-callbar="outline"] .call-bar:not(.card-call-bar) #call-controls .mic-control::after');
  assert.match(ring.body, /position: absolute; inset: 0; border-radius: inherit; pointer-events: none; box-shadow: inset 0 0 0 1px var\(--sv-hairline-strong\);/);
  const muted = one('[data-sv-callbar="outline"] .call-bar:not(.card-call-bar) #call-controls .mic-control[data-muted="true"]::after');
  assert.match(muted.body, /color-mix\(in srgb, var\(--sv-danger\) 40%, transparent\)/);
  assert.ok(rules.indexOf(muted) > rules.indexOf(ring), "later, and heavier by its attribute");
  assert.ok(!scoped.some((r) => /^\[data-sv-callbar="outline"\][^,]*\.mic-control$/.test(r.selector) && /box-shadow/.test(r.body)), "no ring under the buttons");
});

test("the block's ink bar: Grafito's inks on its controls alone, the states' own tokens never redefined, a muted pair today's", () => {
  const island = one('[data-sv-callbar="block"] .call-bar:not(.card-call-bar) #call-controls :is(.mic-control, .call-button)').body;
  assert.match(island, /--sv-text: #fff;/);
  assert.match(island, /--sv-focus: #c9b6ec;/);
  // The level's bars are drawn in the accent (.mic-wave): Grafito's lila on the ink, never the light theme's berenjena.
  assert.match(island, /--sv-accent: #c9b6ec;/);
  assert.match(css, /\.mic-wave \{ color: var\(--sv-accent\);/);
  assert.match(island, /--sv-warning: #f5a35c;/);
  assert.match(island, /--sv-positive: #74d3a6; --sv-positive-soft: #14271e; --sv-danger-fill: #d0382d;/);
  // The state colours are tokens.css's alone, and a muted pair, the hold and the reconnect keep the page's (today's pale red).
  assert.doesNotMatch(island, /--sv-state-|--sv-danger-soft|--sv-danger:|--sv-surface:/);
  // On the controls, never on the tray: ⋮'s menu opens inside the bar's markup and keeps the page's inks.
  assert.ok(!scoped.some((r) => /\.call-actions$/.test(r.selector) && /--sv-text:/.test(r.body)));
  assert.match(one('[data-sv-callbar="block"] .call-bar:not(.card-call-bar) .call-actions').body, /background: var\(--callbar-ink\); box-shadow: 0 0 0 1px var\(--sv-hairline\), var\(--sv-shadow-md\);/);
  // Contrast on the ink (#2a1a40, --sv-on-voice in both themes): the icons, the focus ring, the silent amber, the join's green.
  const tokens = fs.readFileSync(path.join(src, "ui/styles/tokens.css"), "utf8");
  const ink = tokens.match(/--sv-on-voice: (#[0-9a-f]{6});/g);
  assert.deepEqual(ink, ["--sv-on-voice: #2a1a40;", "--sv-on-voice: #2a1a40;"], "the same ink in both themes");
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  assert.ok(ratio("#ffffff", "#2a1a40") >= 4.5);
  for (const hex of ["#c9b6ec", "#f5a35c", "#74d3a6", "#d0382d"]) assert.ok(ratio(hex, "#2a1a40") >= 3, hex);
  assert.ok(ratio("#14271e", "#74d3a6") >= 4.5 && ratio("#ffffff", "#d0382d") >= 4.5, "the call's icon on its fill");
});

test("the turn pill takes a squarer corner with each squarer bar, in em of its own type; V7's four and today's keep it round", () => {
  // Never the floating card's pill: its picture-in-picture holds the room's stage tile (the catalogue's toolbar reaches it).
  const pills = scoped.filter((r) => /\.turn-pill\):not\(\.picture-stage \*\)$/.test(r.selector));
  assert.deepEqual(pills.map((r) => r.selector.match(/data-sv-callbar="([^"]+)"/)[1]), SQUARER);
  for (const r of pills) assert.match(r.body, /^border-radius: \.\d+em;$/, r.selector);
  assert.match(fs.readFileSync(path.join(src, "features/call/stage-voice.css"), "utf8"), /\.vcap\.card\.pill \{ padding: var\(--pill-pad\); border-radius: var\(--sv-radius-pill, 999px\);/);
  assert.match(fs.readFileSync(path.join(src, "features/conversation/transcript.css"), "utf8"), /\.chat-bubble\.turn-pill \{ display: inline-flex; padding: var\(--pill-pad\); border-radius: var\(--sv-radius-pill, 999px\);/);
});
