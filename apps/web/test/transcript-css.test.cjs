const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

// The transcript's stylesheet, one space per run of whitespace, so a rule reads the same however it is wrapped.
const css = fs.readFileSync(__dirname + "/../src/features/conversation/transcript.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const rule = (selector) => {
  const at = css.indexOf(selector + " {");
  assert.notEqual(at, -1, `${selector} has a rule`);
  return css.slice(at, css.indexOf("}", at));
};

test("the messages keep the panel's width: one column that can shrink, no sideways scroll, long words break", () => {
  // One column, its newest at the foot (the first block takes the slack: the creature redesign's transcript, T31).
  assert.match(rule("#messages"), /flex-direction: column/);
  assert.match(rule("#messages"), /overflow-x: hidden/);
  assert.match(rule(".messages-content"), /min-width: 0; margin-top: auto/);
  assert.match(rule(".message-group"), /grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(rule(".chat-message-row"), /min-width: 0/);
  const bubble = rule(".chat-bubble");
  assert.match(bubble, /min-width: 0/);
  assert.match(bubble, /max-width: 82%/);
  assert.match(bubble, /overflow-wrap: anywhere/);
  assert.match(rule(".karaoke-text"), /overflow-wrap: anywhere/);
});

test("the text box is never resized by hand, and there is no keyboard button to open it", () => {
  assert.doesNotMatch(css, /resize: (?!none)/);
  assert.doesNotMatch(css, /compose-toggle/);
});

test("on a phone the transcript is a sheet over a scrim; on a desktop a docked card that is gone while closed", () => {
  // The creature redesign's panel (T40): 320px, 12px off the call's edges, a 22px corner and its own edge — today's, the
  // fallbacks of the room's composition tokens (V3, styles/app.css), which only an option sets.
  assert.match(rule(".call-layout > .transcript"), /width: 320px; min-width: 0; min-height: 0; margin: var\(--shell-tr-margin, 12px 12px 12px 0\);/);
  assert.match(rule(".call-layout > .transcript"), /border: 1px solid var\(--shell-tr-edge, var\(--tr-edge\)\); border-width: var\(--shell-tr-edge-w, 1px\); border-radius: var\(--shell-tr-radius, 22px\);/);
  assert.match(css, /\.call-layout > \.transcript:not\(\[data-open\]\) \{ display: none; \}/);
  const phone = css.slice(css.indexOf("@media (max-width: 559px), (max-width: 899px) and (pointer: coarse)"));
  assert.match(phone, /\.transcript-scrim\[data-open\] \{ opacity: 1; pointer-events: auto; \}/);
  assert.match(phone, /\.call-layout > \.transcript, \.call-layout > \.transcript:not\(\[data-open\]\) \{ display: flex; position: fixed;/);
  assert.match(phone, /\.transcript-grab \{ display: block;/);
  assert.match(phone, /height: 76dvh; margin: 0; border-width: 1px 0 0; border-radius: var\(--shell-sheet-radius, 26px\) var\(--shell-sheet-radius, 26px\) 0 0;/);
});

test("a message's time sits at its bubble's foot (T47): one line of the words high, floated to the end, its marks at that line's foot and lowered into the padding", () => {
  // The words' line and the time's line are one value.
  assert.match(rule(".chat-bubble"), /--bubble-line: calc\(22px \* var\(--sv-line-k, 1\)\)/);
  // A message's words are 15.5px, a size declared on the bubble itself (the open turn's pill sets its own: turn-pill-css.test.cjs).
  assert.match(rule(".chat-bubble"), /--chat-bubble-fs: calc\(15\.5px \* var\(--sv-text-scale, 1\)\);/);
  assert.match(rule(".chat-bubble"), /font: 450 var\(--chat-bubble-fs\) \/ var\(--bubble-line\)/);
  const meta = rule(".chat-meta");
  assert.match(meta, /float: right; position: relative; top: 5px;/);
  assert.match(meta, /align-items: center; align-content: end;/);
  assert.match(meta, /height: var\(--bubble-line, calc\(22px \* var\(--sv-line-k, 1\)\)\); margin: 0 -5px 0 12px;/);
  // The replay counts by its drawing, and its bubble keeps room under its face.
  assert.match(rule(".chat-meta .listen-again"), /margin-block: -5px/);
  assert.match(rule(".chat-meta:has(.listen-again)"), /margin-bottom: 5px/);
  // After "See more" (5px taller, its margin) it comes down as much.
  assert.match(rule(".see-more + .chat-meta"), /margin-top: 5px/);
  // A note under the time clears what of it hangs into the padding.
  assert.match(rule(".chat-meta + .chat-audio-note"), /padding-top: 9px/);
  // An opened reply that never played keeps its own foot line.
  assert.match(rule(".unheard[data-open] .chat-meta"), /float: none; position: static; display: flex; justify-content: flex-end; height: auto;/);
  assert.match(rule(".unheard[data-open] .chat-meta .listen-again"), /margin-block: 0/);
});

test("\"Working…\" holds AA on every ground the transcript is drawn on: its panel, and each shell option's (V3), light and Grafito (T8c)", () => {
  // It was the tag's ink, 3.55:1 on the panel and 3.2–3.4 on the options' grounds.
  assert.match(rule(".working-label"), /color: var\(--tr-working-ink\);/);
  const raw = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const tokens = raw("ui/styles/tokens.css"), tr = raw("features/conversation/transcript.css"), app = raw("styles/app.css");
  const themes = {
    light: [tokens.slice(tokens.indexOf(':root, [data-theme="light"] {'), tokens.indexOf('[data-theme="dark"] {')), tr.slice(tr.indexOf(".transcript {"), tr.indexOf('[data-theme="dark"] .transcript'))],
    dark: [tokens.slice(tokens.indexOf('[data-theme="dark"] {')), tr.slice(tr.indexOf('[data-theme="dark"] .transcript'), tr.indexOf("}", tr.indexOf('[data-theme="dark"] .transcript')))],
  };
  const hex = (text, name) => {
    const found = text.match(new RegExp(`${name}: (#[0-9a-f]{6})\\b`));
    assert.ok(found, `${name} is a colour`);
    return found[1].match(/[0-9a-f]{2}/g).map((v) => parseInt(v, 16));
  };
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const over = (ground, ink, share) => ground.map((v, i) => v * (1 - share) + ink[i] * share);
  // Every ground an option gives the transcript (a token, or transparent: the canvas, --sv-bg-subtle under Float's), and
  // Float's tinted wash at both its stops over that canvas.
  const named = new Set([...app.matchAll(/--shell-tr-bg: var\(--(sv-[\w-]+)\)/g)].map((m) => "--" + m[1]));
  assert.deepEqual([...named].sort(), ["--sv-bg-subtle", "--sv-bg-sunken", "--sv-surface"], "a new ground is checked here too");
  assert.match(app, /--shell-tr-bg: transparent;/);
  // (The wash's top a property of its own, Float + tinted's the strongest: Float + depth + tinted canvas's lighter, and its
  // transcript unwashed.)
  const top = Math.max(...[...app.matchAll(/--float-wash-top: (\d+)%;/g)].map((m) => Number(m[1])));
  const [, foot] = app.match(/--float-wash: linear-gradient\(180deg, color-mix\(in srgb, var\(--sv-accent\) var\(--float-wash-top\), transparent\)[^;]*color-mix\(in srgb, var\(--sv-voice\) (\d+)%, transparent\)\);/);
  for (const [theme, [sheet, panel]] of Object.entries(themes)) {
    const ink = hex(panel, "--tr-working-ink");
    const grounds = [["--tr-panel", hex(panel, "--tr-panel")], ...[...named].map((name) => [name, hex(sheet, name)]),
      ["the wash's top", over(hex(sheet, "--sv-bg-subtle"), hex(sheet, "--sv-accent"), top / 100)],
      ["the wash's foot", over(hex(sheet, "--sv-bg-subtle"), hex(sheet, "--sv-voice"), foot / 100)]];
    for (const [name, ground] of grounds) {
      const r = ratio(ink, ground);
      assert.ok(r >= 4.5, `${theme}: "Working…" on ${name} ${r.toFixed(2)}:1`);
    }
  }
});
