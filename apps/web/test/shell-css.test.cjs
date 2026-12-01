const fs = require("node:fs"), path = require("node:path"), test = require("node:test"), assert = require("node:assert/strict");

/* The room's composition options (V3, styles/app.css "The room's composition", lib/shell.ts): tokens a `data-sv-shell` scope
 * sets and the room's stylesheets read, each with today's value as its fallback. Today's room is the absence of all of them,
 * so every token an option sets is one every scope takes back first, and every fallback is what the room drew before. */
const src = path.join(__dirname, "../src");
const read = (file) => fs.readFileSync(path.join(src, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const SHEETS = ["styles/app.css", "features/room/room.css", "features/call/call-view.css", "features/conversation/transcript.css"];
const app = read("styles/app.css");
const reset = app.slice(app.indexOf("[data-sv-shell] {"), app.indexOf("}", app.indexOf("[data-sv-shell] {")));

test("every token an option sets or a rule reads is taken back by every scope, and every one read is set by some option", () => {
  assert.notEqual(reset, "", "the scopes' reset");
  const resetTokens = new Set([...reset.matchAll(/(--shell-[\w-]+): initial;/g)].map((m) => m[1]));
  const set = new Set([...app.matchAll(/(--shell-[\w-]+):(?! initial)/g)].map((m) => m[1]));
  const readTokens = new Set(SHEETS.flatMap((file) => [...read(file).matchAll(/var\((--shell-[\w-]+)/g)].map((m) => m[1])));
  for (const token of set) assert.ok(resetTokens.has(token), `${token} is set by an option but not taken back`);
  for (const token of readTokens) assert.ok(resetTokens.has(token), `${token} is read but not taken back`);
  for (const token of readTokens) assert.ok(set.has(token), `${token} is read but no option sets it`);
  for (const token of set) assert.ok(readTokens.has(token), `${token} is set but nothing reads it`);
});

test("with no scope the room draws what it drew: every fallback is today's value", () => {
  const room = read("features/room/room.css"), stage = read("features/call/call-view.css"), transcript = read("features/conversation/transcript.css");
  // The page: no outer gutter, the notices 16px a side (12 on a phone), the room on the page's own ground.
  assert.match(app, /main\.call-layout \{ position: relative; flex-direction: row; padding: var\(--shell-pad, 0px\); \}/);
  assert.match(app, /\.room-notices \{ flex: none; display: flow-root; padding-inline: var\(--shell-notices-inline, var\(--sv-space-4\)\); \}/);
  assert.match(app, /\.room-notices \{ padding-inline: var\(--shell-notices-inline, var\(--sv-space-3\)\); \}/);
  assert.match(room, /\.room-shell \{ background: var\(--shell-canvas, transparent\); \}/);
  // The conversations: lilac, a 1px end edge (its padding 12px), flat, no gutter; the header white over its hairline.
  assert.match(room, /--side-bg: var\(--shell-side-bg, var\(--sv-bg-subtle\)\); --side-edge: var\(--shell-side-edge, var\(--sv-border\)\); --side-edge-w: var\(--shell-side-edge-w, 1px\);/);
  assert.match(room, /--side-radius: var\(--shell-side-radius, 0px\); --side-shadow: var\(--shell-side-shadow, none\); --side-gap: var\(--shell-side-gap, 0px\);/);
  assert.match(room, /padding-inline-end: calc\(var\(--sidebar-pad\) \+ 1px - var\(--side-edge-w\)\);/);
  assert.match(room, /--side-shadow: var\(--shell-side-overlay-shadow, var\(--sv-shadow-lg\)\);/);
  assert.match(room, /border-bottom: 1px solid var\(--shell-header-edge, var\(--sv-border\)\); background: var\(--shell-header-bg, var\(--sv-bg\)\);/);
  // The stage: 16px a side and 4 under (12 on a phone), the title 8px in, the tile's 24px corner and 1px border, its lift
  // (T40's small shadow; the contact one in dark), the speaking ring outside and no ring inside; the call bar white, 12 / 16 / 16.
  assert.match(stage, /\.call-stage \{[^}]*padding: var\(--shell-stage-pad, var\(--sv-space-4\) var\(--sv-space-4\) var\(--sv-space-1\)\); \}/);
  assert.match(stage, /\.call-stage \{ padding: var\(--shell-stage-pad, var\(--sv-space-3\) var\(--sv-space-3\) var\(--sv-space-1\)\); \}/);
  assert.match(stage, /padding: 0 var\(--shell-title-inline, var\(--sv-space-2\)\);/);
  assert.match(stage, /border: 1px solid var\(--shell-tile-edge, var\(--sv-border\)\); border-width: var\(--shell-tile-edge-w, 1px\); border-radius: var\(--shell-tile-radius, var\(--sv-radius-2xl\)\);/);
  assert.match(stage, /\.stage-tile \{ --stage-ring: 0 0 0 0 transparent; --stage-lift: var\(--shell-tile-shadow, var\(--sv-shadow-sm\)\); box-shadow: var\(--stage-ring\), var\(--stage-lift\), var\(--stage-halo-shadow\); \}/);
  // ...and after them no halo: unset, a shadow of nothing (0 0 0, a colour mixed to 0%).
  assert.match(stage, /--stage-halo-shadow: var\(--shell-halo, 0 0 0\) color-mix\(in srgb, var\(--stage-halo\) var\(--shell-halo-mix, 0%\), transparent\);/);
  // The rim T40 drew: a top-lit inner edge, fainter in Grafito.
  assert.match(stage, /\.stage-tile\[data-mood\]::after \{[^}]*box-shadow: var\(--shell-tile-rim, inset 0 1px 0 rgb\(255 255 255 \/ 55%\), inset 0 0 0 1px rgb\(255 255 255 \/ 14%\)\); \}/);
  assert.match(stage, /\[data-theme="dark"\] \.stage-tile\[data-mood\]::after \{ box-shadow: var\(--shell-tile-rim, inset 0 1px 0 rgb\(255 255 255 \/ 7%\)\); \}/);
  assert.match(stage, /\[data-theme="dark"\] \.stage-tile \{ --stage-lift: var\(--shell-tile-shadow, var\(--sv-shadow-xs\)\); \}/);
  assert.match(stage, /--stage-ring: var\(--shell-speaking-ring, 0 0 0 3px color-mix\(in srgb, var\(--sv-state-speaking\) 20%, transparent\)\); \}/);
  assert.match(stage, /\.stage-tile\[data-mood="speaking"\]::after \{ outline: var\(--shell-speaking-inner\); outline-offset: var\(--shell-speaking-inset\); \}/, "unset, no outline (both declarations drop to their initial values)");
  assert.match(stage, /padding: var\(--sv-space-3\) var\(--shell-bar-inline, var\(--sv-space-4\)\) calc\(var\(--shell-bar-bottom, var\(--sv-space-4\)\) \+ var\(--sv-inset-bottom\)\); background: var\(--shell-bar-bg, var\(--sv-bg\)\);/);
  // The transcript, closed on a desktop: its right margin gone, faded and 24px aside, in .28s; its words never fade alone.
  assert.match(transcript, /--tr-move: var\(--shell-move, \.28s\);/);
  assert.match(transcript, /margin: var\(--shell-tr-margin-closed, 12px 0 12px 0\); border-width: 0; opacity: var\(--shell-tr-closed-opacity, 0\); transform: var\(--shell-tr-closed-shift, translateX\(24px\)\);/);
  assert.match(transcript, /> \* \{ opacity: var\(--shell-tr-content-closed, 1\); transition: opacity var\(--shell-fade, 0s\)/);
  assert.match(transcript, /background: var\(--shell-tr-wash, none\), var\(--shell-tr-bg, var\(--tr-panel\)\); color: var\(--tr-ink\); box-shadow: var\(--shell-tr-shadow, var\(--tr-panel-shadow\)\);/);
  assert.match(transcript, /\.ui-jump-latest \{ --dot-ring: var\(--shell-tr-ring, var\(--shell-tr-bg, var\(--tr-panel\)\)\); \}/);
  assert.match(room, /background: var\(--shell-side-wash, none\), var\(--side-bg\); box-shadow: var\(--side-shadow\);/);
  assert.match(transcript, /padding: var\(--shell-tr-head-pad, 10px 10px 9px 16px\);/);
  assert.match(transcript, /transition: transform var\(--shell-move, \.25s\) var\(--shell-ease, ease\), visibility 0s linear var\(--shell-move, \.25s\);/);
});

test("held still, an option's panels jump; the options' overlays stay raised and opaque", () => {
  assert.match(app, /:root\[data-motion="still"\]:is\(\[data-sv-shell="canvas"\], \[data-sv-shell="panes"\], \[data-sv-shell\^="float"\]\), :root\[data-motion="still"\] :is\(\[data-sv-shell="canvas"\], \[data-sv-shell="panes"\], \[data-sv-shell\^="float"\]\) \{ --shell-move: 0s; --shell-fade: 0s; \}/);
  const compact = app.slice(app.indexOf("@media (min-width: 560px) and (max-width: 899px) and (pointer: fine) { [data-sv-shell"));
  const block = compact.slice(0, compact.indexOf("@media", 1));
  for (const head of ['[data-sv-shell="canvas"],', '[data-sv-shell="panes"],', '[data-sv-shell^="float"],']) {
    const shell = head;
    assert.notEqual(block.indexOf(head), -1, head);
    const rule = block.slice(block.indexOf(head), block.indexOf("}", block.indexOf(head)));
    assert.match(rule, /--shell-tr-shadow: var\(--sv-shadow-lg\);/, `${shell}: the compact window's transcript is raised`);
    assert.match(rule, /--shell-tr-head-pad: initial;/, `${shell}: the overlay's head is its own`);
  }
  // Float's docked transcript stands on its canvas; over the compact window's scrim it is a card of the surface.
  assert.match(block, /\[data-sv-shell\^="float"\][^}]*--shell-tr-bg: var\(--sv-surface\);/);
});

/* Float's refinements (V3b): each a Float first (its block is every [data-sv-shell^="float"]'s) and one idea more. */
const block = (head, from = app) => { const at = from.indexOf(head); return at < 0 ? "" : from.slice(at, from.indexOf("}", at)); };
const media = (query) => { const at = app.indexOf(query); return app.slice(at, app.indexOf("@media", at + 1)); };
const COMPACT = media("@media (min-width: 560px) and (max-width: 899px) and (pointer: fine) { [data-sv-shell");
const PHONE = media("@media (max-width: 559px), (max-width: 899px) and (pointer: coarse) { [data-sv-shell");
const scope = (shell) => `[data-sv-shell="${shell}"], [data-sv-shell="${shell}"] [data-theme] {`;

test("Float's refinements: switch values named float-*, each a Float first, each with its own tokens over Float's", () => {
  const shells = fs.readFileSync(path.join(src, "lib/shell.ts"), "utf8").match(/export const SHELLS = \[([^\]]*)\]/)[1].match(/"[^"]+"/g).map((value) => value.slice(1, -1));
  const refinements = shells.filter((shell) => shell.startsWith("float-"));
  assert.deepEqual(refinements, ["float-tinted", "float-glow", "float-depth"]);
  const floatAt = app.indexOf('[data-sv-shell^="float"], [data-sv-shell^="float"] [data-theme] {');
  assert.ok(floatAt > 0, "Float's block is every Float's");
  for (const shell of refinements) {
    assert.ok(app.indexOf(scope(shell)) > floatAt, `${shell}: its tokens after Float's, so they win`);
    // In the toolbar and the playground's labels as well.
    assert.match(fs.readFileSync(path.join(src, "../.storybook/preview.tsx"), "utf8"), new RegExp(`value: "${shell}"`));
    assert.match(fs.readFileSync(path.join(src, "playground/DevPanel.tsx"), "utf8"), new RegExp(`"${shell}": "Float \\+`));
  }
  // The motion and the held-still rule cover them through the prefix.
  assert.match(app, /\[data-sv-shell="canvas"\], \[data-sv-shell="panes"\], \[data-sv-shell\^="float"\] \{ --shell-move: var\(--sv-dur-slow\);/);
});

test("float-tinted: one vertical wash on the canvas, the side columns and the docked transcript; the quietest text holds AA on it", () => {
  const tinted = block(scope("float-tinted"));
  assert.match(tinted, /--float-wash: linear-gradient\(180deg, color-mix\(in srgb, var\(--sv-accent\) (\d+)%, transparent\) calc\(var\(--sv-header-height\) \+ var\(--sv-inset-top\)\), transparent 45%, transparent 55%, color-mix\(in srgb, var\(--sv-voice\) (\d+)%, transparent\)\);/);
  assert.match(tinted, /--shell-canvas: var\(--float-wash\), var\(--sv-bg-subtle\); --shell-side-wash: var\(--float-wash\); --shell-tr-wash: var\(--float-wash\);/);
  // The compact window's transcript and the phone's sheets are cards of the surface: no wash; the phone's header the wash's top, solid.
  // The transcript's new-lines dot sits near its foot: ringed in the wash's foot there; in the overlay and the sheet, its own ground.
  assert.match(tinted, /--shell-tr-ring: color-mix\(in srgb, var\(--sv-voice\) \d+%, var\(--sv-bg-subtle\)\);/);
  assert.match(block(scope("float-tinted"), COMPACT), /--shell-tr-wash: initial; --shell-tr-ring: initial;/);
  const phone = block(scope("float-tinted"), PHONE);
  assert.match(phone, /--shell-side-wash: initial; --shell-tr-wash: initial; --shell-tr-ring: initial;/);
  const [, top, foot] = tinted.match(/var\(--sv-accent\) (\d+)%[\s\S]*var\(--sv-voice\) (\d+)%/);
  assert.match(phone, new RegExp(`--shell-header-bg: color-mix\\(in srgb, var\\(--sv-accent\\) ${top}%, var\\(--sv-bg-subtle\\)\\);`), "the header is the wash's flat top");
  // AA: the columns' subtle text (the count, the quiet labels) on the wash's darkest stop, both themes, from the tokens as written.
  const tokens = fs.readFileSync(path.join(src, "ui/styles/tokens.css"), "utf8");
  const light = tokens.slice(tokens.indexOf(':root, [data-theme="light"] {'), tokens.indexOf('[data-theme="dark"] {'));
  const dark = tokens.slice(tokens.indexOf('[data-theme="dark"] {'));
  const hex = (text, name) => text.match(new RegExp(`${name}: (#[0-9a-f]{6})`))[1].match(/[0-9a-f]{2}/g).map((v) => parseInt(v, 16));
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const over = (ground, ink, share) => ground.map((v, i) => v * (1 - share) + ink[i] * share);
  for (const [theme, text] of [["light", light], ["dark", dark]]) {
    const ground = hex(text, "--sv-bg-subtle");
    for (const [stop, share] of [[hex(text, "--sv-accent"), top / 100], [hex(text, "--sv-voice"), foot / 100]]) {
      for (const ink of ["--sv-text-subtle", "--sv-text-muted"]) {
        const r = ratio(hex(text, ink), over(ground, stop, share));
        assert.ok(r >= 4.5, `${theme}: ${ink} on the wash ${r.toFixed(2)}:1`);
      }
    }
  }
});

test("float-glow: a deeper lift and rim (the theme's own), a halo in the state's colour that the stage call bar's foot carries too", () => {
  const glow = block(scope("float-glow"));
  assert.match(glow, /--shell-tile-shadow: [^;]+, [^;]+, [^;]+, [^;]+;/, "a layered lift: four shadows");
  assert.match(glow, /--shell-tile-rim: inset 0 1px 0 rgb\(255 255 255 \/ \d+%\), [^;]+;/);
  assert.match(glow, /--shell-halo: 0 0 \d+px; --shell-halo-mix: \d+%;/);
  // See-through over the canvas (the halo runs on under it), its new-lines dot ringed in the canvas it shows.
  assert.match(glow, /--shell-tr-bg: transparent; --shell-tr-ring: var\(--sv-bg-subtle\);/);
  const darkHead = '[data-sv-shell="float-glow"][data-theme="dark"], [data-theme="dark"] [data-sv-shell="float-glow"], [data-sv-shell="float-glow"] [data-theme="dark"] {';
  const dark = block(darkHead);
  // After the light block: at equal specificity its third selector (a dark column in the scope) wins only by coming later.
  assert.ok(app.indexOf(darkHead) > app.indexOf(scope("float-glow")), "Grafito's block after the light one");
  assert.match(dark, /--shell-tile-shadow: [^;]*rgb\(0 0 0/, "Grafito's lift is black");
  assert.match(dark, /--shell-tile-rim: inset 0 1px 0 rgb\(255 255 255 \/ \d+%\)/);
  // Overlaid or a sheet, the transcript is opaque again and its dot ringed in its own ground; a phone's halo tight.
  assert.match(block(scope("float-glow"), COMPACT), /--shell-tr-ring: initial;/);
  assert.match(block(scope("float-glow"), PHONE), /--shell-halo: 0 0 20px; --shell-tr-ring: initial;/);
  // The halo's colour: T40's state colours, as the stage's own light; none at rest, offline or with nobody on the stage.
  const stage = read("features/call/call-view.css");
  assert.match(stage, /\.stage-tile, \.call-bar:not\(\.card-call-bar\) \{ --stage-halo: transparent;/);
  for (const mood of ["listening", "speaking", "working"]) {
    assert.match(stage, new RegExp(`\\.stage-tile\\[data-mood="${mood}"\\] \\{ --stage-halo: var\\(--sv-state-${mood}\\); \\}`));
    assert.match(stage, new RegExp(`\\[data-sv-callbar="stage"\\] \\.call-column:has\\(> \\.call-stage \\.stage-tile\\[data-mood="${mood}"\\]\\) > \\.call-bar:not\\(\\.card-call-bar\\) \\{ --stage-halo: var\\(--sv-state-${mood}\\); \\}`), `${mood}: the foot`);
    assert.match(stage, new RegExp(`\\.stage-light > \\[data-light="${mood}"\\] \\{ --light: var\\(--sv-state-${mood}\\); \\}`), `${mood}: the same colour as the stage's light`);
  }
  // Nothing else colours it: transparent, or one of the three states (so none at rest, offline, or with nobody on the stage).
  const colours = new Set([...stage.matchAll(/--stage-halo: ([^;]+);/g)].map((m) => m[1]));
  assert.deepEqual([...colours].sort(), ["transparent", "var(--sv-state-listening)", "var(--sv-state-speaking)", "var(--sv-state-working)"]);
  // It fades with the tile's colours where the option says so, the foot with it; held still, at once (no wide blur repainted on a
  // machine without a GPU); the page's reduced-motion rule makes every transition at once anyway.
  assert.match(app, /\[data-sv-shell="float-glow"\] \{ --shell-tile-fade: var\(--sv-dur-base\); \}/);
  assert.match(app, /:root\[data-motion="still"\]\[data-sv-shell="float-glow"\], :root\[data-motion="still"\] \[data-sv-shell="float-glow"\] \{ --shell-tile-fade: 0s; \}/);
  assert.match(stage, /\.stage-tile \{[^}]*transition: border-color var\(--shell-tile-fade, var\(--sv-dur-base\)\) var\(--sv-ease\), box-shadow var\(--shell-tile-fade, var\(--sv-dur-base\)\) var\(--sv-ease\); \}/, "today's fade with no scope");
  assert.match(stage, /\[data-theme="dark"\] \*\)::before \{ box-shadow: var\(--shell-tile-shadow, var\(--sv-shadow-xs\)\), var\(--stage-halo-shadow\); \}/, "Grafito's foot too");
});

test("float-depth: the side columns sunk behind a hairline, the stage's corner larger and its gutter generous; a phone sinks its header", () => {
  const depth = block(scope("float-depth"));
  assert.match(depth, /--shell-side-bg: var\(--sv-bg-sunken\); --shell-side-edge: var\(--sv-hairline\);/);
  assert.match(depth, /--shell-tr-bg: var\(--sv-bg-sunken\); --shell-tr-edge: var\(--sv-hairline\); --shell-tr-edge-w: 0 0 0 1px;/, "the transcript's hairline on its inner edge");
  assert.match(depth, /--shell-tile-radius: calc\(var\(--sv-radius-2xl\) \+ var\(--sv-space-3\)\);/, "36px");
  assert.match(depth, /--shell-notices-inline: var\(--sv-space-5\);/);
  assert.match(depth, /--shell-stage-inline: var\(--sv-space-5\);/);
  assert.match(depth, /--shell-bar-inline: var\(--sv-space-5\); --shell-bar-bottom: var\(--sv-space-5\);/);
  const phone = block(scope("float-depth"), PHONE);
  assert.match(phone, /--shell-header-bg: var\(--sv-bg-sunken\); --shell-header-edge: var\(--sv-hairline\); --shell-side-edge: transparent; --shell-tile-radius: initial;/);
  assert.match(phone, /--shell-bar-inline: var\(--sv-space-3\); --shell-bar-bottom: var\(--sv-space-3\);/, "Float's call bar on a phone");
  // AA on the sunk plane, both themes: the columns' quiet text, and the transcript's time where it sits on its panel (an empty one).
  const tokens = fs.readFileSync(path.join(src, "ui/styles/tokens.css"), "utf8");
  const tr = fs.readFileSync(path.join(src, "features/conversation/transcript.css"), "utf8");
  const themes = {
    light: [tokens.slice(tokens.indexOf(':root, [data-theme="light"] {'), tokens.indexOf('[data-theme="dark"] {')), tr.slice(tr.indexOf(".transcript {"), tr.indexOf('[data-theme="dark"] .transcript'))],
    dark: [tokens.slice(tokens.indexOf('[data-theme="dark"] {')), tr.slice(tr.indexOf('[data-theme="dark"] .transcript'))],
  };
  const hex = (text, name) => text.match(new RegExp(`${name}: (#[0-9a-f]{6})`))[1].match(/[0-9a-f]{2}/g).map((v) => parseInt(v, 16));
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const [theme, [sheet, panel]] of Object.entries(themes)) {
    const sunk = hex(sheet, "--sv-bg-sunken");
    for (const [name, ink] of [["--sv-text-subtle", hex(sheet, "--sv-text-subtle")], ["--sv-text-muted", hex(sheet, "--sv-text-muted")], ["--tr-time", hex(panel, "--tr-time")]]) {
      const r = ratio(ink, sunk);
      assert.ok(r >= 4.5, `${theme}: ${name} on the sunk plane ${r.toFixed(2)}:1`);
    }
  }
  // Float's phone rules (every Float's) hand the stage's inset and the notices back to a phone's, its transcript the surface again.
  assert.match(block('[data-sv-shell^="float"], [data-sv-shell^="float"] [data-theme] {', PHONE), /--shell-notices-inline: initial;[^}]*--shell-stage-pad: initial; --shell-stage-inline: initial; --shell-tr-bg: var\(--sv-surface\);/);
});
