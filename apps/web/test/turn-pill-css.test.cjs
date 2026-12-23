const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The person's open turn (TurnPill, T8b): its look is the pill's own (--turn-*, conversation/turn-pill.css), the person's bubble it
 * becomes, and the places that hold it draw it from those (the transcript's bubble, the floating card's), so the pill's stylesheet
 * paints nothing (test/ui-css-boundary: it is out of the baseline). Its inks read on the fill. */

const read = (file) => fs.readFileSync(__dirname + "/../src/" + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const rule = (text, selector) => {
  const found = [...text.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, head]) => head.trim() === selector);
  assert.ok(found.length, selector);
  return found.map((match) => match[2]).join(" ");
};
const pill = read("features/conversation/turn-pill.css");
const tokens = read("ui/styles/tokens.css");
const THEMES = { light: rule(tokens, ":root, [data-theme=\"light\"]"), dark: rule(tokens, "[data-theme=\"dark\"]") };
const hex = (value) => { const h = value.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
const token = (theme, name) => hex(new RegExp(`${name}: (#[0-9a-f]{6});`).exec(THEMES[theme])[1]);
const luminance = (rgb) => { const [r, g, b] = rgb.map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("the pill is the person's bubble wherever it stands in a box, in both phases: one rule says it, and its glyph and bars read on it in both themes; the change fades", () => {
  const base = rule(pill, ".turn-pill[data-size]");
  assert.match(base, /--turn-fill: var\(--sv-person-bubble-bg\); --turn-edge: var\(--sv-bubble-edge\); --turn-ink: var\(--sv-accent-text\); --turn-bars: var\(--sv-accent-text\);/);
  assert.match(base, /transition: border-color var\(--sv-dur-swap\) var\(--sv-ease\), color var\(--sv-dur-swap\) var\(--sv-ease\);/);
  // Nobody repaints it but the room's captions, which write on the page and take its fill away.
  const painters = ["features/conversation/turn-pill.css", "features/conversation/transcript.css", "features/call/stage-voice.css", "features/call/call-view.css", "call-controls/call-card.css"]
    .flatMap((file) => [...read(file).matchAll(/([^{}]+)\{([^{}]*)\}/g)]).filter(([, , body]) => /--turn-(fill|edge|ink|bars):/.test(body)).map(([, head]) => head.trim());
  assert.deepEqual(painters, [".turn-pill[data-size]", ".stage-captions > .vcap.card.pill"]);
  assert.match(rule(read("features/conversation/voice-bars.css"), ".turn-bars"), /color: var\(--turn-bars, var\(--sv-accent\)\);/);
  for (const theme of Object.keys(THEMES)) assert.ok(contrast(token(theme, "--sv-accent-text"), token(theme, "--sv-accent-soft")) >= 4.5, `the glyph and the bars on the fill, ${theme}`);
});

test("both places draw it from the pill's properties, at its type", () => {
  const transcript = rule(read("features/conversation/transcript.css"), ".chat-bubble.turn-pill");
  assert.match(transcript, /--chat-bubble-fs: var\(--pill-fs\); --bubble-line: 1; --bubble-fill: var\(--turn-fill\); --bubble-ink: var\(--turn-ink\); --bubble-edge: var\(--turn-edge\);/);
  // The bubble's type reads --chat-bubble-fs, declared on the bubble itself (nothing the stage declares, inherited, reaches it).
  assert.match(rule(read("features/conversation/transcript.css"), ".chat-bubble"), /--chat-bubble-fs: var\(--sv-font-md\);.*font: 400 var\(--chat-bubble-fs\) \/ var\(--bubble-line\)/);
  const stage = rule(read("features/call/stage-voice.css"), ".vcap.card.pill");
  assert.match(stage, /font-size: var\(--pill-fs\); line-height: 1;/);
  assert.match(stage, /--vcap-fill: var\(--turn-fill\); --vcap-ink: var\(--turn-ink\); --vcap-edge: var\(--turn-edge\);/);
});

test("with its × the pill is as tall as the message it becomes: the × (24px) and its padding make the line (21px) and the message's", () => {
  const transcript = read("features/conversation/transcript.css");
  const [top, , bottom] = /--pill-pad: (\d+)px (\d+)px (\d+)px/.exec(rule(pill, ".turn-pill[data-action]")).slice(1).map(Number);
  const [over, under] = /padding: (\d+)px 14px (\d+)px;/.exec(rule(transcript, ".chat-bubble")).slice(1).map(Number);
  assert.equal(24 + top + bottom, 21 + over + under);
});

test("the Pill primitive is gone: no module class for it anywhere", () => {
  assert.ok(!fs.existsSync(__dirname + "/../src/ui/primitives/Pill.tsx"));
  assert.doesNotMatch(read("ui/styles/components.css"), /\.ui-pill/);
  assert.doesNotMatch(fs.readFileSync(__dirname + "/../src/ui/primitives/index.ts", "utf8"), /Pill/);
});
