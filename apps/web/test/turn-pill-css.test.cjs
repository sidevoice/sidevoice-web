const fs = require("node:fs"), test = require("node:test"), assert = require("node:assert/strict");

/* The person's open turn (TurnPill): the person's bubble (conversation/bubble.css; painted there alone: chat-colors-css.test.cjs) at the
 * pill's type and as tall as the message it becomes, on every place that shows it, with its drawing in the accent's text ink. */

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

test("one rule gives the pill its type and its drawing's ink, on every place: nobody else sets them but the size the place's type asks for", () => {
  assert.match(rule(pill, ".turn-pill[data-size]"), /--pill-fs: calc\(13px \* var\(--sv-text-scale, 1\)\); --pill-pad: 8px 14px; --turn-bars: var\(--sv-accent-text\);/);
  assert.match(rule(pill, ".turn-pill.chat-bubble[data-size]"), /--bubble-fs: var\(--pill-fs\); --bubble-line: 1;/);
  assert.match(rule(pill, '.turn-pill[data-size="stage"]'), /--pill-fs: calc\(var\(--fs, 16px\) \* \.8\);/);
  const setters = ["features/conversation/transcript.css", "features/call/stage-voice.css", "features/call/call-view.css", "call-controls/call-card.css"]
    .flatMap((file) => [...read(file).matchAll(/([^{}]+)\{([^{}]*)\}/g)]).filter(([, , body]) => /--(pill-(fs|pad)|turn-bars):/.test(body)).map(([, head]) => head.trim());
  assert.deepEqual(setters, [".stage-captions > .vcap.pill"]);
  assert.match(rule(read("features/conversation/voice-bars.css"), ".turn-mark"), /color: var\(--turn-bars, var\(--sv-accent\)\);/);
  for (const theme of Object.keys(THEMES)) {
    assert.ok(contrast(token(theme, "--sv-accent-text"), token(theme, "--sv-accent-soft")) >= 4.5, `the lines on the bubble, ${theme}`);
    assert.ok(contrast(token(theme, "--sv-accent-text"), token(theme, "--sv-bg")) >= 4.5, `the lines on the page, ${theme}`);
  }
});

test("the pill is as tall as the message it becomes, a line of the bubble's words and its padding, and what it holds never makes it taller", () => {
  const [over, under, line] = [/padding: (\d+)px 14px (\d+)px;/, /--bubble-line: calc\((\d+)px/].flatMap((found) => found.exec(rule(read("features/conversation/bubble.css"), ".chat-bubble")).slice(1).map(Number));
  // (the bubble's own hairline, 1px, above and below)
  assert.match(rule(pill, ".turn-pill.chat-bubble[data-size]"), new RegExp(`min-height: calc\\(${line}px \\* var\\(--sv-line-k, 1\\) \\+ ${over + under + 2}px\\);`));
  const [top, , bottom] = /--pill-pad: (\d+)px (\d+)px (\d+)px/.exec(rule(pill, ".turn-pill[data-action]")).slice(1).map(Number);
  const cancel = Number(/height: ([\d.]+)em;/.exec(rule(read("ui/styles/components.css"), ".ui-button.ui-icon-button--inline"))[1]) * 13;
  assert.ok(cancel + top + bottom <= line + over + under, `the × and its padding, ${cancel + top + bottom}px`);
  // Where it cannot be pressed its room is kept: the same size.
  assert.match(rule(pill, ".turn-cancel-space"), /width: calc\(1\.7 \* var\(--sv-font-sm\)\); height: calc\(1\.7 \* var\(--sv-font-sm\)\);/);
});

test("the Pill primitive is gone: no module class for it anywhere", () => {
  assert.ok(!fs.existsSync(__dirname + "/../src/ui/primitives/Pill.tsx"));
  assert.doesNotMatch(read("ui/styles/components.css"), /\.ui-pill/);
  assert.doesNotMatch(fs.readFileSync(__dirname + "/../src/ui/primitives/index.ts", "utf8"), /Pill/);
});
