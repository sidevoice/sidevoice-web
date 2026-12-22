const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The person's open turn (TurnPill, T8b): its look in each phase is the pill's own (--turn-*, conversation/turn-pill.css),
 * and the places that hold it draw it from those (the transcript's bubble, the stage's card), so the pill's stylesheet paints
 * nothing (test/ui-css-boundary: it is out of the baseline). Its inks read on the fill. */

const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const rule = (text, selector) => {
  const found = [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, head]) => head.trim() === selector);
  assert.ok(found.length, selector);
  return found.map((match) => match[2]).join(" ");
};
const pill = read("features/conversation/turn-pill.css");
const tokens = read("ui/styles/tokens.css");
const light = rule(tokens, ":root, [data-theme=\"light\"]");
const hex = (value) => { const h = value.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
const token = (name) => hex(new RegExp(`${name}: (#[0-9a-f]{6});`).exec(light)[1]);
const luminance = (rgb) => { const [r, g, b] = rgb.map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("the pill wears the stage's dark box on the card, and the person's bubble in the transcript: white glyph listening, 75% transcribing, lila bars; the change fades", () => {
  const base = rule(pill, ".turn-pill[data-size]");
  assert.match(base, /--turn-fill: rgb\(22 16 32 \/ 84%\); --turn-inner: inset 0 1px 0 rgb\(255 255 255 \/ 8%\); --turn-edge: rgb\(255 255 255 \/ 12%\); --turn-ink: rgb\(255 255 255 \/ 75%\); --turn-bars: #cdbbf0;/);
  assert.match(base, /transition: border-color var\(--sv-dur-swap\) var\(--sv-ease\), color var\(--sv-dur-swap\) var\(--sv-ease\);/);
  assert.match(rule(pill, '.turn-pill[data-phase="listening"]'), /--turn-ink: #fff;/);
  assert.match(rule(read("features/conversation/transcript.css"), ".transcript .chat-bubble.turn-pill[data-size]"), /--turn-fill: var\(--sv-person-bubble-bg\);.*--turn-bars: var\(--sv-accent-text\);/);
  assert.match(rule(read("features/conversation/voice-bars.css"), ".turn-bars"), /color: var\(--turn-bars, var\(--sv-accent\)\);/);
  // The box (84% of rgb(22 16 32)) over white, its lightest ground: the inks and the bars read on it.
  const box = [22, 16, 32].map((v) => v * .84 + 255 * .16);
  assert.ok(contrast([255, 255, 255], box) >= 4.5, "the microphone's ink on the box");
  assert.ok(contrast([255, 255, 255].map((v, i) => v * .75 + box[i] * .25), box) >= 4.5, "the lines' ink on the box");
  assert.ok(contrast(hex("#cdbbf0"), box) >= 3, "the bars on the box");
});

test("both places draw it from the pill's properties, at its type", () => {
  const transcript = rule(read("features/conversation/transcript.css"), ".chat-bubble.turn-pill");
  assert.match(transcript, /--chat-bubble-fs: var\(--pill-fs\); --bubble-line: 1; --bubble-fill: var\(--turn-fill\); --bubble-ink: var\(--turn-ink\); --bubble-edge: var\(--turn-edge\); --bubble-inner: var\(--turn-inner\);/);
  // The bubble's type reads --chat-bubble-fs, declared on the bubble itself (nothing the stage declares, inherited, reaches it).
  assert.match(rule(read("features/conversation/transcript.css"), ".chat-bubble"), /--chat-bubble-fs: var\(--sv-font-md\);.*font: 400 var\(--chat-bubble-fs\) \/ var\(--bubble-line\)/);
  const stage = rule(read("features/call/stage-voice.css"), ".vcap.card.pill");
  assert.match(stage, /font-size: var\(--pill-fs\); line-height: 1;/);
  assert.match(stage, /--vcap-fill: var\(--turn-fill\); --vcap-ink: var\(--turn-ink\); --vcap-edge: var\(--turn-edge\); --vcap-inner: var\(--turn-inner\);/);
  assert.match(read("features/call/stage-voice.css"), /\.stage-voice\[data-look="lower-third"\] > \.vcap\.card:not\(\.pill\) \{ --vcap-fill: rgb\(22 16 32 \/ 84%\); --vcap-ink: #fff;/);
});

test("with its × the pill is as tall as the message it becomes: the × (24px) and its padding make the line (21px) and the message's", () => {
  const transcript = read("features/conversation/transcript.css");
  const [top, , bottom] = /--pill-pad: (\d+)px (\d+)px (\d+)px/.exec(rule(transcript, ".transcript .chat-bubble.turn-pill[data-action]")).slice(1).map(Number);
  const [over, under] = /padding: (\d+)px 14px (\d+)px;/.exec(rule(transcript, ".chat-bubble")).slice(1).map(Number);
  assert.equal(24 + top + bottom, 21 + over + under);
});

test("the Pill primitive is gone: no module class for it anywhere", () => {
  assert.ok(!fs.existsSync(__dirname + "/../src/ui/primitives/Pill.tsx"));
  assert.doesNotMatch(read("ui/styles/components.css"), /\.ui-pill/);
  assert.doesNotMatch(fs.readFileSync(__dirname + "/../src/ui/primitives/index.ts", "utf8"), /Pill/);
});
