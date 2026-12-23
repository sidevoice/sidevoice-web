const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

// The transcript's stylesheet and its bubble's, one space per run of whitespace, so a rule reads the same however it is wrapped.
const read = (file) => fs.readFileSync(__dirname + "/../src/features/conversation/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const css = read("transcript.css"), bubbleCss = read("bubble.css");
const rule = (selector, text = css) => {
  const at = ` ${text}`.search(new RegExp(`[ ,}]${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\{`));
  assert.notEqual(at, -1, `${selector} has a rule`);
  return text.slice(at, text.indexOf("}", at));
};

test("the messages keep the panel's width: one column that can shrink, no sideways scroll, long words break", () => {
  // One column, its newest at the foot (the first block takes the slack: the creature redesign's transcript, T31).
  assert.match(rule("#messages"), /flex-direction: column/);
  assert.match(rule("#messages"), /overflow-x: hidden/);
  assert.match(rule(".messages-content"), /min-width: 0; margin-top: auto/);
  assert.match(rule(".message-group"), /grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(rule(".chat-message-row"), /min-width: 0/);
  const bubble = rule(".chat-bubble", bubbleCss);
  assert.match(bubble, /min-width: 0/);
  assert.match(bubble, /overflow-wrap: anywhere/);
  assert.match(rule('.message-group[data-role="user"] .chat-bubble'), /max-width: 82%/);
  assert.match(rule('.message-group[data-role="assistant"] .chat-bubble'), /max-width: 92%/);
  assert.match(rule(".karaoke-text"), /overflow-wrap: anywhere/);
});

test("the text box is never resized by hand, and there is no keyboard button to open it", () => {
  assert.doesNotMatch(css, /resize: (?!none)/);
  assert.doesNotMatch(css, /compose-toggle/);
});

test("on a phone the transcript is a sheet over a scrim; on a desktop a docked plane that is gone while closed", () => {
  // The premium redesign's panel: the room's whole height on the side plane, a hairline on its inner edge, no card; 320px,
  // 360px from 1200px up (its one surface: transcript-surface-css.test.cjs).
  assert.match(rule(".call-layout > .transcript"), /width: 320px; min-width: 0; min-height: 0; margin: 0;/);
  assert.match(rule(".call-layout > .transcript"), /border-width: 0 0 0 1px; border-color: var\(--sv-hairline\); background: var\(--sv-bg-sunken\); color: var\(--sv-text\);/);
  assert.match(css, /@media \(min-width: 1200px\) \{ \.call-layout > \.transcript \{ width: 360px; \}/);
  assert.match(css, /\.call-layout > \.transcript:not\(\[data-open\]\) \{ display: none; \}/);
  const phone = css.slice(css.indexOf("@media (max-width: 559px), (max-width: 899px) and (pointer: coarse)"));
  // The scrim is the Scrim primitive (ui/styles/components.css .ui-scrim: its fade, and its presses while open); a phone shows it.
  assert.match(phone, /\.transcript-scrim \{ display: block; z-index: 30; \}/);
  assert.match(phone, /\.call-layout > \.transcript, \.call-layout > \.transcript:not\(\[data-open\]\) \{ display: flex; position: fixed;/);
  assert.match(phone, /\.transcript-grab \{ display: block;/);
  assert.match(phone, /height: 76dvh; margin: 0; border-width: 1px 0 0; border-radius: var\(--sv-radius-2xl\) var\(--sv-radius-2xl\) 0 0;/);
});

test("the head is the 64px band", () => {
  assert.match(rule(".transcript-head"), /min-height: var\(--sv-header-height\)/);
});

test("the transcript paints with the theme's tokens alone: no colour of its own but its faces' drop shadow", () => {
  assert.doesNotMatch(css, /--tr-(?!move)/);
  assert.doesNotMatch(css.replace(/drop-shadow\([^)]*\([^)]*\)\)/g, ""), /#[0-9a-f]{3,8}\b|rgba?\(/i);
});

test("a message's time sits at its bubble's foot (T47): one line of the words high, floated to the end, its marks at that line's foot and lowered into the padding", () => {
  // The words' line and the time's line are one value.
  const bubble = rule(".chat-bubble", bubbleCss);
  assert.match(bubble, /--bubble-line: calc\(21px \* var\(--sv-line-k, 1\)\)/);
  // A message's words are the body size, a size declared on the bubble itself (the open turn's pill sets its own: turn-pill-css.test.cjs).
  assert.match(bubble, /--bubble-fs: var\(--sv-font-md\);/);
  assert.match(bubble, /font: 400 var\(--bubble-fs\) \/ var\(--bubble-line\)/);
  const meta = rule(".chat-meta", bubbleCss);
  assert.match(meta, /float: right; position: relative; top: 3px;/);
  assert.match(meta, /align-items: center; align-content: end;/);
  assert.match(meta, /height: var\(--bubble-line, calc\(21px \* var\(--sv-line-k, 1\)\)\); margin: 0 -5px 0 12px;/);
  // The replay counts by its drawing: both bubbles are as tall, and both marks end at the same distance from the edge.
  assert.match(rule(".chat-meta .listen-again"), /margin-block: -5px/);
  assert.match(rule(".chat-meta:has(.listen-again)"), /margin-right: -8px/);
  // After "See more" (5px taller, its margin) it comes down as much.
  assert.match(rule(".see-more + .chat-meta"), /margin-top: 5px/);
  // A note under the time clears what of it hangs into the padding.
  assert.match(rule(".chat-meta + .chat-audio-note"), /padding-top: 9px/);
  // The agent's sits where the person's does: no rule of its own. "See more" is level with both.
  assert.ok(!(css + bubbleCss).includes('[data-role="assistant"] .chat-meta'));
  assert.match(rule(".see-more"), /align-items: flex-end;.*top: 3px; min-height: var\(--bubble-line[^;]*;.*text-align: start;/);
  // An opened reply that never played keeps its own foot line.
  assert.match(rule(".unheard[data-open] .chat-meta"), /float: none; position: static; display: flex; justify-content: flex-end; height: auto;/);
  assert.match(rule(".unheard[data-open] .chat-meta .listen-again"), /margin-block: 0/);
});

test("the transcript's inks hold AA on its panel and on a never-played reply's tint, light and Grafito", () => {
  const tokens = fs.readFileSync(__dirname + "/../src/ui/styles/tokens.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const themes = { light: tokens.slice(tokens.indexOf(':root, [data-theme="light"] {'), tokens.indexOf('[data-theme="dark"] {')), dark: tokens.slice(tokens.indexOf('[data-theme="dark"] {')) };
  const value = (text, name) => { const found = text.match(new RegExp(`${name}: (#[0-9a-f]{6}|rgb\\([^)]*\\))`)); assert.ok(found, `${name} is a colour`); return found[1]; };
  const rgb = (text) => text[0] === "#" ? text.slice(1).match(/../g).map((v) => parseInt(v, 16)) : null;
  // A translucent tint (--sv-hover) over its ground.
  const over = (tint, ground) => { const [r, g, b, a] = tint.match(/[\d.]+/g).map(Number); return [r, g, b].map((v, i) => v * a / 100 + ground[i] * (1 - a / 100)); };
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  assert.match(rule(".working-label"), /color: var\(--sv-text-muted\);/);
  // The words still to be said, and an interrupted reply's rest, are a grey that reads (never a faded ink).
  assert.match(rule(".cut-rest"), /color: var\(--sv-text-subtle\);/);
  assert.doesNotMatch(css, /opacity: \.\d/);
  for (const [theme, text] of Object.entries(themes)) {
    const panel = rgb(value(text, "--sv-bg-sunken"));
    const tint = over(value(text, "--sv-hover"), panel);
    for (const [ink, ground] of [["--sv-text", panel], ["--sv-text-muted", panel], ["--sv-text-subtle", panel], ["--sv-accent-text", panel], ["--sv-text-muted", tint]]) {
      const r = ratio(rgb(value(text, ink)), ground);
      assert.ok(r >= 4.5, `${theme}: ${ink} ${r.toFixed(2)}:1`);
    }
  }
});

test("in forced colours the words not said yet, or never heard, still keep apart, and the pill's lines are drawn", () => {
  assert.match(css, /@media \(forced-colors: active\) \{ \.karaoke-text, \.cut-text \{ --sv-text-subtle: GrayText; --sv-text-muted: GrayText; \} \}/);
  assert.match(fs.readFileSync(__dirname + "/../src/features/conversation/voice-bars.css", "utf8"), /@media \(forced-colors: active\) \{ \.turn-line > span \{ forced-color-adjust: none; background: CanvasText; \} \}/);
});

test("See more's press area ends above the replay's when the time stands under it (its line's margin, 5px, and the replay's own reach)", () => {
  const [up, side, down] = /inset: -(\d+)px -(\d+)px -(\d+)px;/.exec(rule(".see-more::after")).slice(1).map(Number);
  assert.ok(up + down + 21 >= 36 && side >= 8, "easy to press");
  assert.ok(down <= 3, "and no lower than that");
});
