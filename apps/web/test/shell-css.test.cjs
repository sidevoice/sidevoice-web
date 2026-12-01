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
  assert.match(stage, /\.stage-tile \{ --stage-ring: 0 0 0 0 transparent; --stage-lift: var\(--shell-tile-shadow, var\(--sv-shadow-sm\)\); box-shadow: var\(--stage-ring\), var\(--stage-lift\); \}/);
  assert.match(stage, /\[data-theme="dark"\] \.stage-tile \{ --stage-lift: var\(--shell-tile-shadow, var\(--sv-shadow-xs\)\); \}/);
  assert.match(stage, /--stage-ring: var\(--shell-speaking-ring, 0 0 0 3px color-mix\(in srgb, var\(--sv-state-speaking\) 20%, transparent\)\); \}/);
  assert.match(stage, /\.stage-tile\[data-mood="speaking"\]::after \{ outline: var\(--shell-speaking-inner\); outline-offset: var\(--shell-speaking-inset\); \}/, "unset, no outline (both declarations drop to their initial values)");
  assert.match(stage, /padding: var\(--sv-space-3\) var\(--shell-bar-inline, var\(--sv-space-4\)\) calc\(var\(--shell-bar-bottom, var\(--sv-space-4\)\) \+ var\(--sv-inset-bottom\)\); background: var\(--shell-bar-bg, var\(--sv-bg\)\);/);
  // The transcript, closed on a desktop: its right margin gone, faded and 24px aside, in .28s; its words never fade alone.
  assert.match(transcript, /--tr-move: var\(--shell-move, \.28s\);/);
  assert.match(transcript, /margin: var\(--shell-tr-margin-closed, 12px 0 12px 0\); border-width: 0; opacity: var\(--shell-tr-closed-opacity, 0\); transform: var\(--shell-tr-closed-shift, translateX\(24px\)\);/);
  assert.match(transcript, /> \* \{ opacity: var\(--shell-tr-content-closed, 1\); transition: opacity var\(--shell-fade, 0s\)/);
  assert.match(transcript, /background: var\(--shell-tr-bg, var\(--tr-panel\)\); color: var\(--tr-ink\); box-shadow: var\(--shell-tr-shadow, var\(--tr-panel-shadow\)\);/);
  assert.match(transcript, /padding: var\(--shell-tr-head-pad, 10px 10px 9px 16px\);/);
  assert.match(transcript, /transition: transform var\(--shell-move, \.25s\) var\(--shell-ease, ease\), visibility 0s linear var\(--shell-move, \.25s\);/);
});

test("held still, an option's panels jump; the options' overlays stay raised and opaque", () => {
  assert.match(app, /:root\[data-motion="still"\]:is\(\[data-sv-shell="canvas"\], \[data-sv-shell="panes"\], \[data-sv-shell="float"\]\), :root\[data-motion="still"\] :is\(\[data-sv-shell="canvas"\], \[data-sv-shell="panes"\], \[data-sv-shell="float"\]\) \{ --shell-move: 0s; --shell-fade: 0s; \}/);
  const compact = app.slice(app.indexOf("@media (min-width: 560px) and (max-width: 899px) and (pointer: fine) { [data-sv-shell"));
  const block = compact.slice(0, compact.indexOf("@media", 1));
  for (const shell of ["canvas", "panes", "float"]) {
    const rule = block.slice(block.indexOf(`[data-sv-shell="${shell}"],`), block.indexOf("}", block.indexOf(`[data-sv-shell="${shell}"],`)));
    assert.match(rule, /--shell-tr-shadow: var\(--sv-shadow-lg\);/, `${shell}: the compact window's transcript is raised`);
    assert.match(rule, /--shell-tr-head-pad: initial;/, `${shell}: the overlay's head is its own`);
  }
  // Float's docked transcript stands on its canvas; over the compact window's scrim it is a card of the surface.
  assert.match(block, /\[data-sv-shell="float"\][^}]*--shell-tr-bg: var\(--sv-surface\);/);
});
