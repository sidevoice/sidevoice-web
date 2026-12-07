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
  // The creature redesign's panel (T40): 320px, 12px off the call's edges, a 22px corner and its own edge, on its own warm
  // ground (the room's composition keeps it its own window: styles/app.css; its one surface: transcript-surface-css.test.cjs).
  assert.match(rule(".call-layout > .transcript"), /width: 320px; min-width: 0; min-height: 0; margin: 12px 12px 12px 0;/);
  assert.match(rule(".call-layout > .transcript"), /border: 1px solid var\(--tr-edge\); border-radius: 22px; background: var\(--tr-panel\); color: var\(--tr-ink\); box-shadow: var\(--tr-panel-shadow\);/);
  assert.match(css, /\.call-layout > \.transcript:not\(\[data-open\]\) \{ display: none; \}/);
  const phone = css.slice(css.indexOf("@media (max-width: 559px), (max-width: 899px) and (pointer: coarse)"));
  // The scrim is the Scrim primitive (ui/styles/components.css .ui-scrim: its fade, and its presses while open); a phone shows it.
  assert.match(phone, /\.transcript-scrim \{ display: block; z-index: 30; \}/);
  assert.match(phone, /\.call-layout > \.transcript, \.call-layout > \.transcript:not\(\[data-open\]\) \{ display: flex; position: fixed;/);
  assert.match(phone, /\.transcript-grab \{ display: block;/);
  assert.match(phone, /height: 76dvh; margin: 0; border-width: 1px 0 0; border-radius: 26px 26px 0 0;/);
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

test("the transcript's inks hold AA on its panel, the one ground it is drawn on, light and Grafito (\"Working…\": T8c)", () => {
  // "Working…" was the tag's ink, 3.55:1 on the panel.
  assert.match(rule(".working-label"), /color: var\(--tr-working-ink\);/);
  const tr = fs.readFileSync(__dirname + "/../src/features/conversation/transcript.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const themes = {
    light: tr.slice(tr.indexOf(".transcript {"), tr.indexOf('[data-theme="dark"] .transcript')),
    // Grafito says only what differs: the light block underneath, its own after it.
    dark: tr.slice(tr.indexOf(".transcript {"), tr.indexOf('[data-theme="dark"] .transcript')) + tr.slice(tr.indexOf('[data-theme="dark"] .transcript'), tr.indexOf("}", tr.indexOf('[data-theme="dark"] .transcript'))),
  };
  const hex = (text, name) => {
    const found = [...text.matchAll(new RegExp(`${name}: (#[0-9a-f]{6})\\b`, "g"))].at(-1);
    assert.ok(found, `${name} is a colour`);
    return found[1].match(/[0-9a-f]{2}/g).map((v) => parseInt(v, 16));
  };
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const [theme, text] of Object.entries(themes)) {
    const panel = hex(text, "--tr-panel");
    // Its words, a message's time and marks where they sit on the panel (an empty transcript's words), and "Working…".
    for (const ink of ["--tr-ink", "--tr-time", "--tr-working-ink"]) {
      const r = ratio(hex(text, ink), panel);
      assert.ok(r >= 4.5, `${theme}: ${ink} on the panel ${r.toFixed(2)}:1`);
    }
  }
});
